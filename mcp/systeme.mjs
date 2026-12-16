// What depends on the system: finding Codex, preparing its environment, refusing dangerous paths, stopping a process and its children.
// "plateforme" is a parameter so that the Windows logic can be checked from another system.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const PREFIXE = "mcp-chatgpt-";                                  // temporary folders
const outilsDe = (plateforme) => (plateforme === "win32" ? path.win32 : path.posix);
const estFichier = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };

/** Reads an environment variable; on Windows, "Path" and "PATH" are the same. */
export function variable(env, nom, plateforme = process.platform) {
  if (plateforme !== "win32") return env[nom];
  const cle = Object.keys(env).find((k) => k.toUpperCase() === nom.toUpperCase());
  return cle && env[cle];
}

/** Returns { cmd, avant } to start Codex without going through a shell, or null.
 *  Windows has two kinds of installation: codex.exe (official installer) and codex.cmd (npm), which Node refuses to start directly (EINVAL error).
 *  "ecartes" receives the codex.cmd files found but unusable. */
export function trouverCodex({ plateforme = process.platform, env = process.env, maison, node = process.execPath, existe = estFichier,
  lire = (p) => fs.readFileSync(p, "utf8"), reel = (p) => fs.realpathSync(p), ecartes = [] }) {
  const P = outilsDe(plateforme), win = plateforme === "win32", v = (n) => variable(env, n, plateforme);
  const examiner = (f) => {
    if (!P.isAbsolute(f) || !existe(f)) return null;
    if (win && /\.(cmd|bat)$/i.test(f)) {                          // npm and pnpm create a codex.cmd: start the script it points to directly
      const m = lire(f).match(/%(?:~dp0|dp0%)[\\/]*([^"%\r\n]*codex\.js)"/i), js = m && P.join(P.dirname(f), m[1]);
      if (js && existe(js)) return { cmd: node, avant: [js], vu: f };
      ecartes.push(f); return null;
    }
    const r = win ? f : reel(f);
    return /\.[cm]?js$/i.test(r) ? { cmd: node, avant: [r], vu: f } : win && !/\.exe$/i.test(f) ? null : { cmd: f, avant: [], vu: f };
  };
  if (v("CODEX_BIN")) { try { return examiner(v("CODEX_BIN")); } catch { return null; } }
  const dossiers = (v("PATH") || "").split(win ? ";" : ":").map((d) => d.trim().replace(/^"|"$/g, "")).filter((d) => P.isAbsolute(d));
  // Usual places: useful when Claude was opened before Codex was installed, with an old PATH.
  if (win) {
    if (v("LOCALAPPDATA")) dossiers.push(P.join(v("LOCALAPPDATA"), "Programs", "OpenAI", "Codex", "bin"));
    if (v("APPDATA")) dossiers.push(P.join(v("APPDATA"), "npm"));
  } else dossiers.push(P.join(maison, ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin");
  dossiers.push(P.dirname(node));
  for (const d of dossiers) for (const nom of win ? ["codex.exe", "codex.cmd"] : ["codex"]) {
    let c = null;
    try { c = examiner(P.join(d, nom)); } catch { /* unreadable: next folder */ }
    if (c) return c;
  }
  return null;
}

const PERMISES = new Set(("PATH HOME USER LOGNAME TMPDIR LANG LC_ALL CODEX_HOME HTTP_PROXY HTTPS_PROXY ALL_PROXY NO_PROXY SSL_CERT_FILE SSL_CERT_DIR CODEX_CA_CERTIFICATE " +
  "SYSTEMROOT SYSTEMDRIVE WINDIR COMSPEC PATHEXT TEMP TMP USERPROFILE USERNAME USERDOMAIN HOMEDRIVE HOMEPATH APPDATA LOCALAPPDATA PROGRAMDATA ALLUSERSPROFILE " +
  "PROGRAMFILES PROGRAMFILES(X86) PROGRAMW6432 COMMONPROGRAMFILES COMMONPROGRAMFILES(X86) OS PROCESSOR_ARCHITECTURE NUMBER_OF_PROCESSORS").split(" "));
/** Environment given to Codex: the bare minimum, so no API key. */
export const envCodex = (env) => Object.fromEntries(Object.entries(env).filter(([k]) => PERMISES.has(k.toUpperCase())));

/** Reason to refuse an already resolved path, or "" if it is allowed. "zone": the one permitted folder. */
export function refusChemin(p, zone, plateforme = process.platform) {
  const P = outilsDe(plateforme), r = P.relative(zone, p), parts = r.split(P.sep);
  if (!r || parts[0] === ".." || P.isAbsolute(r)) return `the path must be inside ${zone}`;
  if (parts.some((x) => x.startsWith("."))) return "hidden folder refused";
  if (plateforme === "win32" && r.includes(":")) return "invalid path";
  if ({ win32: "appdata", darwin: "library" }[plateforme] === parts[0].toLowerCase().replace(/[. ]+$/, "")) return "hidden folder refused";
  return "";
}

/** File name accepted by every system. */
export function nomSur(nom) {
  const n = nom.normalize("NFC").replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "image";
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(n) ? `image-${n}` : n;
}

export const commandeArret = (pid, env) =>
  ({ cmd: path.win32.join(variable(env, "SystemRoot", "win32") || "C:\\Windows", "System32", "taskkill.exe"), args: ["/PID", String(pid), "/T", "/F"] });

const groupe = (pid, signal) => { try { process.kill(-pid, signal); return true; } catch (e) { return e.code === "EPERM"; } };

/** Stops Codex and everything it started. */
async function arreterArbre(enfant) {
  if (process.platform === "win32") {
    if (enfant.exitCode !== null) return;                          // already finished: its number may have been reused by another program
    const { cmd, args } = commandeArret(enfant.pid, process.env);
    const r = spawnSync(cmd, args, { windowsHide: true, stdio: "ignore", timeout: 10000 });
    if (r.error || r.status) enfant.kill();
    return;
  }
  groupe(enfant.pid, "SIGTERM");
  for (let i = 0; i < 30 && groupe(enfant.pid, 0); i++) await new Promise((r) => setTimeout(r, 50));
  groupe(enfant.pid, "SIGKILL");
}

/** Server killed abruptly: nobody else will erase the temporary folder, which contains the question asked. */
function effacerSiSeul(serveur) {
  try { process.kill(serveur, 0); return; } catch (e) { if (e.code !== "ESRCH") return; }
  try {
    const d = path.dirname(process.cwd());
    if (path.basename(process.cwd()) !== "travail" || !path.basename(d).startsWith(PREFIXE)) return;
    process.chdir(os.tmpdir()); fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  } catch { /* the next server start will clean up */ }
}

/** Small process placed between the server and Codex. If the server disappears, even abruptly, the link is cut and Codex is stopped:
 *  it is not left alone using up the plan. */
export function gardien([cmd, ...args]) {
  let fini = false;
  const serveur = process.ppid;
  // Pipes, not "inherit": on Windows, Node hides the black Codex window when nothing is inherited.
  const enfant = spawn(cmd, args, { stdio: "pipe", windowsHide: true, detached: process.platform !== "win32" });
  const copier = (flux, fd) => new Promise((r) => { flux.on("data", (d) => { try { fs.writeSync(fd, d); } catch { /* server gone */ } }); flux.on("close", r); });
  const copies = Promise.all([copier(enfant.stdout, 1), copier(enfant.stderr, 2)]);
  enfant.stdin.on("error", () => {});
  let entree = ""; try { entree = fs.readFileSync(0); } catch { /* no prompt */ }
  enfant.stdin.end(entree);
  const finir = async (code) => { if (fini) return; fini = true; if (enfant.pid) await arreterArbre(enfant); effacerSiSeul(serveur); process.exit(code); };
  for (const s of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(s, () => finir(1));
  process.on("disconnect", () => finir(1));
  if (!process.connected) finir(1);
  enfant.on("error", (e) => { console.error(`Error: could not start Codex (${e.code || e.message})`); finir(1); });
  enfant.on("exit", async (code) => { await Promise.race([copies, new Promise((r) => setTimeout(r, 500))]); finir(code ?? 1); });
}

/** Keeps "codex login --device-auth" waiting, even if the server restarts. Stops at the deadline, or as soon as its folder is erased or taken over.
 *  The time of etat.json, refreshed twice a second, proves that it is still alive. */
export function veilleur([dossier, duree, cmd, ...args]) {
  const debut = Date.now(), f = path.join(dossier, "etat.json"), sortie = path.join(dossier, "sortie.txt"), moi = { pid: process.pid, debut };
  let fini = false;
  const amoi = () => { try { const e = JSON.parse(fs.readFileSync(f, "utf8")); return e.pid === moi.pid && e.debut === debut; } catch { return false; } };
  const noter = (o) => { fs.writeFileSync(f + ".tmp", JSON.stringify(o), { mode: 0o600 }); fs.renameSync(f + ".tmp", f); };
  const fd = fs.openSync(sortie, "a", 0o600); noter(moi);
  const enfant = spawn(cmd, args, { stdio: ["ignore", fd, fd], windowsHide: true, detached: process.platform !== "win32" });
  const finir = async (code, mot = "") => {
    if (fini) return; fini = true; clearInterval(tic);
    if (enfant.pid) await arreterArbre(enfant);
    if (amoi()) { try { if (mot) fs.writeSync(fd, mot); noter({ ...moi, fini: true, code }); } catch { /* folder erased in the meantime */ } }
    process.exit(0);
  };
  const tic = setInterval(() => {
    if (!amoi()) return finir(1);
    if (Date.now() - debut > duree) return finir(1, "\nError: device auth timed out\n");
    const t = new Date(); try { fs.utimesSync(f, t, t); } catch { /* erased: noticed at the next tick */ }
  }, 500);
  for (const s of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(s, () => finir(1));
  enfant.on("error", (e) => finir(1, `\nError: could not start Codex (${e.code || e.message})\n`));
  enfant.on("exit", (code) => finir(code ?? 1));
}
