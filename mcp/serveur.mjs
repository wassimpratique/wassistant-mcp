#!/usr/bin/env node
// "chatgpt" MCP server: talks to the user's ChatGPT through Codex, OpenAI's official tool. Windows, Mac and Linux, nothing to install besides Node and Codex.
// No password here: Codex keeps the sign-in. No open port: everything goes through standard input and output.
//   node mcp/serveur.mjs             starts the server on your own computer (Claude Code does it)
//   node mcp/serveur.mjs --controle  checks the installation, for free, without asking ChatGPT anything
//   node mcp/serveur.mjs --depot     starts the server for a git repository opened in a Claude Code cloud session: images in images/, sign-in by code
import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PREFIXE, envCodex, gardien, nomSur, refusChemin, trouverCodex, variable, veilleur } from "./systeme.mjs";

const VERSION = "1.0.0";
const PROTOCOLES = ["2025-11-25", "2025-06-18", "2024-11-05"];       // 2025-03-26 is left out: it requires JSON batches, not handled here
const MAISON = fs.realpathSync.native(os.homedir());
const DEPOT = process.argv[2] === "--depot" ? fs.realpathSync.native(fileURLToPath(new URL("..", import.meta.url))) : "";
const ZONE = DEPOT || MAISON;                                         // the one folder where images may be read and written
const DOMAINES = "auth.openai.com and chatgpt.com";
const ATTENTE = Number(process.env.CHATGPT_MCP_ATTENTE || 45) * 1000;  // before answering "In progress"
const LIMITE = Number(process.env.CHATGPT_MCP_LIMITE || 600) * 1000;   // longest time for one request
const GARDES = 20;                                                    // finished requests kept in memory
const APERCU_MAX = 3.5 * 1024 * 1024;                                 // above this, the image path is returned without a preview
// Codex needs no terminal, no browser and no write access to answer or create an image.
const COUPES = ["apps", "browser_use", "computer_use", "shell_tool", "unified_exec", "plugins"];
const OPTIONS = ["--json", "--skip-git-repo-check", "--ephemeral", "-s", "read-only"];
const TRAVAUX = new Map(), ANNULES = new Set();
let ferme = false;

const dodo = (ms) => new Promise((r) => setTimeout(r, ms));
const estDossier = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const txt = (text) => ({ type: "text", text });

/** Pictures folder. On Windows, OneDrive often moves it. */
function dossierImages() {
  if (DEPOT) return path.join(DEPOT, "images");
  const od = process.platform === "win32" && variable(process.env, "OneDrive");
  const choix = [path.join(MAISON, "Pictures"), ...(od ? [path.join(od, "Pictures"), path.join(od, "Images")] : [])];
  return path.join(choix.find((d) => estDossier(d) && !refusChemin(d, MAISON)) || choix[0], "ChatGPT");
}
const DEFAUT = dossierImages();

// --- request checks ------------------------------------------------------------
/** Follows links to the real folder, even if the end of the path does not exist yet. */
function vraiChemin(p) {
  try { return fs.realpathSync.native(p); } catch (e) {
    const haut = path.dirname(p);
    if (e.code !== "ENOENT" || haut === p) throw new Error(`path not accessible: ${p}`);
    return path.join(vraiChemin(haut), path.basename(p));
  }
}
function chemin(p) {
  if (/^~(?=$|[\\/])/.test(p)) p = path.join(MAISON, p.slice(1));
  if (DEPOT) p = path.resolve(DEPOT, p);
  if (!path.isAbsolute(p)) throw new Error("give a full path");
  const q = vraiChemin(path.resolve(p)), refus = refusChemin(q, ZONE);
  if (refus) throw new Error(refus);
  return q;
}
const imagesDe = (a) => (a.images || []).map((p) => {
  const q = chemin(p);
  if (!/\.(png|jpe?g|webp)$/i.test(q) || !fs.existsSync(q) || !fs.statSync(q).isFile()) throw new Error(`image not found or format refused: ${q}`);
  return q;
});
function verifier(a, champs, requis) {
  if (!a || typeof a !== "object" || Array.isArray(a)) throw new Error("arguments must be an object");
  for (const [k, v] of Object.entries(a)) {
    if (!Object.hasOwn(champs, k)) throw new Error(`unknown argument: ${k}`);
    if (champs[k].type === "array") { if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) throw new Error(`${k} must be a list of strings`); }
    else if (typeof v !== "string") throw new Error(`${k} must be a string`);
  }
  for (const k of requis) if (!a[k]?.trim()) throw new Error(`missing or empty argument: ${k}`);
}

const PAS_CONNECTE = "Codex is not signed in to ChatGPT: " + (DEPOT ? "call the sign_in tool" : "run 'codex login' in a terminal");
const RESEAU = "Codex cannot reach ChatGPT. " + (DEPOT ? `In the Claude Code environment (Network access > Limited > Allowed domains), allow ${DOMAINES}, then start a new session.` : `Check the internet connection, and that nothing blocks ${DOMAINES}.`);

// --- answers from Codex --------------------------------------------------------
const sansSecret = (s) => s.replace(/eyJ[\w.-]{20,}|\bsk-[\w-]{8,}|bearer\s+\S+|[\w.+-]+@[\w-]+\.[\w.-]+|[\w-]{40,}/gi, "[hidden]");
const lireTexte = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };
const evenements = (sortie) => sortie.split("\n").flatMap((l) => { try { const e = JSON.parse(l); return e && typeof e === "object" ? [e] : []; } catch { return []; } });

function panne(evts, erreurs) {
  const json = evts.map((e) => (e.type === "error" ? e.message : e.type === "turn.failed" ? e.error?.message : null)).filter((m) => typeof m === "string");
  const lignes = erreurs.split("\n").map((l) => l.trim()).filter(Boolean), err = lignes.filter((l) => /^(\S+ )?error\b/i.test(l));
  const e = [...new Set([...err.slice(-3), ...json.slice(-2)])].join("\n") || lignes.slice(-3).join("\n");
  if (/usage limit|rate limit|quota/i.test(e)) return "usage limit of the ChatGPT plan reached. " + sansSecret(e).slice(-400);
  if (/not logged in|\b401\b|unauthorized|log ?in again/i.test(e)) return PAS_CONNECTE;
  return sansSecret(e).slice(-600) || "Codex stopped without an explanation";
}

/** Without a network, Codex retries forever: recognise this case instead of waiting for the time limit. */
const sansReseau = (evts) => evts.length >= 3 && evts.slice(-3).every((e) => e.type === "error" && /waiting for network/i.test(e.message));

function formatImage(f) {
  const b = Buffer.alloc(12), d = fs.openSync(f, "r");
  try { fs.readSync(d, b, 0, 12, 0); } finally { fs.closeSync(d); }
  if (b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return { ext: ".png", mime: "image/png" };
  if (b[0] === 0xff && b[1] === 0xd8) return { ext: ".jpg", mime: "image/jpeg" };
  if (b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP") return { ext: ".webp", mime: "image/webp" };
  if (b.toString("latin1", 0, 4) === "GIF8") return { ext: ".gif", mime: "image/gif" };
  return null;
}

/** Codex puts each image in generated_images/<conversation id>. Taking it from there means Codex needs no write access. */
function imageRecue(evts) {
  const n = evts.find((e) => e.type === "thread.started")?.thread_id;
  if (typeof n !== "string" || !/^[\w-]+$/.test(n)) return null;
  const d = path.join(process.env.CODEX_HOME || path.join(os.homedir(), ".codex"), "generated_images", n);
  if (!estDossier(d)) return null;
  return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(d, e.name)).filter((f) => formatImage(f))
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] || null;
}

/** Copies without ever overwriting; if the folder has become off limits, falls back to the default folder so the image is not lost. */
function ranger(source, dossier, nom) {
  const octets = fs.readFileSync(source), { ext } = formatImage(source);
  for (let i = 1; i < 100; i++) {
    const f = path.join(dossier, nom + (i === 1 ? "" : `-${i}`) + ext);
    let d;
    try {
      d = fs.openSync(f, "wx");
      fs.writeFileSync(d, octets); fs.closeSync(d);
      return f;
    } catch (e) {
      if (d !== undefined) { try { fs.closeSync(d); } catch { /* already closed */ } fs.rmSync(f, { force: true }); }
      else if (e.code === "EEXIST") continue;
      if (dossier === DEFAUT) throw new Error(`cannot save in ${dossier} (${e.code}). The image is still here: ${source}`);
      fs.mkdirSync(DEFAUT, { recursive: true });
      return ranger(source, DEFAUT, nom);
    }
  }
  throw new Error("too many images have this name");
}

/** Adds the image to the answer if it is small enough. Never makes the request fail. */
function apercu(f) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), PREFIXE));
  try {
    const petit = path.join(d, "apercu.jpg");
    if (fs.existsSync("/usr/bin/sips")) spawnSync("/usr/bin/sips", ["-s", "format", "jpeg", "-s", "formatOptions", "70", "-Z", "1024", f, "--out", petit], { stdio: "ignore", timeout: 30000 });
    const choisi = fs.existsSync(petit) ? petit : f;
    if (fs.statSync(choisi).size > APERCU_MAX) return [];
    return [{ type: "image", mimeType: formatImage(choisi).mime, data: fs.readFileSync(choisi).toString("base64") }];
  } catch { return []; } finally { effacer(d); }
}
/** Erases temporary folders left by a crash more than an hour ago: they contain the question asked. */
function effacerAnciens() {
  try {
    for (const n of fs.readdirSync(os.tmpdir())) {
      const d = path.join(os.tmpdir(), n);
      if (n.startsWith(PREFIXE) && Date.now() - fs.lstatSync(d).mtimeMs > 3600000) effacer(d);
    }
  } catch { /* harmless */ }
}
function effacer(d) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* the system will clean up */ } }

// --- running Codex -------------------------------------------------------------
const codex = () => {
  const c = trouverCodex({ maison: MAISON });
  if (!c) throw new Error(DEPOT ? "Codex is not installed: run 'bash scripts/install-codex.sh', then try again" : "Codex not found: install it, then close and reopen Claude Code (see README.md)");
  return c;
};

async function lancer(t, consigne, images, image) {
  let d;
  const ouverts = [];
  try {
    const c = codex();
    d = fs.mkdtempSync(path.join(os.tmpdir(), PREFIXE));
    const travail = path.join(d, "travail"), [entree, rep, sortie, erreurs] = ["consigne.txt", "reponse.txt", "sortie.jsonl", "erreurs.txt"].map((n) => path.join(d, n));
    fs.mkdirSync(travail); fs.writeFileSync(entree, consigne, "utf8");
    const args = ["exec"];
    images.forEach((p, i) => {                                         // copied: Codex splits file names at commas
      const copie = path.join(d, `reference-${i + 1}${path.extname(p).toLowerCase()}`);
      fs.copyFileSync(p, copie); args.push("-i", copie);
    });
    for (const f of COUPES) args.push("--disable", f);
    args.push(...OPTIONS, "-o", rep, "-");
    // Files, not pipes: UTF-8 is guaranteed, and a program left behind by Codex does not block the answer.
    for (const [f, m] of [[entree, "r"], [sortie, "w"], [erreurs, "w"]]) ouverts.push(fs.openSync(f, m));
    const p = t.proc = spawn(process.execPath, [fileURLToPath(import.meta.url), "--gardien", c.cmd, ...c.avant, ...args],
      { cwd: travail, env: envCodex(process.env), stdio: [...ouverts, "ipc"], detached: true, windowsHide: true });
    let trop = false;
    const minuteur = setTimeout(() => { trop = true; arreter(t); }, LIMITE);
    const veille = setInterval(() => { if (sansReseau(evenements(lireTexte(sortie)))) { t.reseau = true; arreter(t); } }, 2000);
    const code = await new Promise((ok, non) => { p.on("exit", ok); p.on("error", non); }).finally(() => { clearTimeout(minuteur); clearInterval(veille); });
    if (t.annule) throw new Error("request cancelled");
    const evts = evenements(lireTexte(sortie));
    t.texte = lireTexte(rep).trim();
    const recue = image && imageRecue(evts);                          // image already paid for: keep it even if Codex ends badly
    if (recue) { t.fichier = ranger(recue, image.dossier, image.nom); return; }
    if (t.reseau) throw new Error(RESEAU);
    if (trop) throw new Error(`no answer after ${Math.round(LIMITE / 60000)} minutes`);
    if (code) throw new Error(panne(evts, lireTexte(erreurs)));
    if (image) throw new Error("no image received (the free ChatGPT plan does not create images through Codex). Answer: " + sansSecret(t.texte).slice(0, 400));
  } catch (e) { t.erreur = e.message; } finally {
    for (const f of ouverts) { try { fs.closeSync(f); } catch { /* already closed */ } }
    if (d) effacer(d);
    t.fini = true; t.finir();
  }
}
/** Cutting the link is enough: the guardian stops Codex and its children. */
function arreter(t) { if (t.proc?.connected) t.proc.disconnect(); }

function demarrer(requete, consigne, images, image) {
  if ([...TRAVAUX.values()].filter((t) => !t.fini).length >= 2) throw new Error("two requests are already in progress, wait for their result");
  for (const k of [...TRAVAUX].filter(([, t]) => t.fini).map(([k]) => k).slice(0, -GARDES)) TRAVAUX.delete(k);
  const n = randomUUID().slice(0, 8), t = { debut: Date.now(), requete, fini: false };
  t.fin = new Promise((r) => { t.finir = r; });
  TRAVAUX.set(n, t); lancer(t, consigne, images, image);
  return rendre(requete, n);
}

async function rendre(requete, n) {
  const t = TRAVAUX.get(n);
  if (!t) throw new Error("unknown number");
  let m;
  await Promise.race([t.fin, new Promise((r) => { m = setTimeout(r, ATTENTE); })]); clearTimeout(m);
  if (!t.fini) {
    if (!ANNULES.has(requete)) t.requete = null;                      // announced as "In progress": a late cancellation no longer applies to it
    return [txt(`In progress for ${Math.round((Date.now() - t.debut) / 1000)} s. Call the get_result tool with number=${n}.`)];
  }
  if (t.erreur) throw new Error(t.erreur);
  if (!t.fichier) return [txt(t.texte || "ChatGPT answered without text.")];
  return [txt("Image saved: " + t.fichier), ...apercu(t.fichier)];
}

// --- tools ---------------------------------------------------------------------
const S = { type: "string" }, L = { type: "array", items: S, description: "Full paths of images to show ChatGPT (model, reference)" };
const OUTILS = {
  ask: {
    description: "Asks ChatGPT a question (user's account) and returns its answer. Each question stands alone: give the useful context again.",
    champs: { question: S, images: L }, requis: ["question"],
    faire: (a, i) => demarrer(i, "Answer the question directly, in the language of the question, without reading or changing any file and without running any command.\n\n" + a.question, imagesDe(a)),
  },
  create_image: {
    description: "Has ChatGPT create an image (user's account), saves it and shows it. Counts against the user's plan limit: one at a time, never in a loop. Often takes more than 45 seconds: then call get_result.",
    champs: { description: S, name: { ...S, description: "File name, without extension" }, folder: { ...S, description: "Full output folder; by default " + (DEPOT ? "images/ in the repository" : "ChatGPT in the Pictures folder") }, images: L }, requis: ["description"],
    faire: (a, i) => {
      const dossier = a.folder ? chemin(a.folder) : DEFAUT, nom = nomSur(a.name || `image-${new Date().toISOString().slice(0, 19)}`);
      const deja = [".png", ".jpg", ".webp", ".gif"].map((e) => path.join(dossier, nom + e)).find((f) => fs.existsSync(f));
      if (deja) throw new Error(`already exists, choose another name: ${deja}`);
      const images = imagesDe(a);
      essaiEcriture(dossier);
      return demarrer(i, `$imagegen Generate exactly ONE image with the built-in image creation tool:\n${a.description}\n\nDo not copy or move the file: it will be collected automatically. Do nothing else.`, images, { dossier, nom });
    },
  },
  get_result: { description: "Fetches a request announced as 'In progress'.", champs: { number: S }, requis: ["number"], faire: (a, i) => rendre(i, a.number) },
};
if (DEPOT) Object.assign(OUTILS, {
  status: { description: "Tells whether Codex is installed and signed in to ChatGPT, for free. If a sign-in by code is pending, waits up to 45 seconds for the user to approve it.", champs: {}, requis: [], faire: etat },
  sign_in: { description: "Starts the user's sign-in to THEIR OWN ChatGPT account and returns at once a link and a code to show them. Write this link and this code in a message and end your turn; call status when they say it is done.", champs: {}, requis: [], faire: connexion },
});
/** Writes then erases a small file: on Windows, the announced permissions are not enough to know. */
function essaiEcriture(d) {
  const f = path.join(d, `test-${randomUUID()}.tmp`);
  try { fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(f, "x", { flag: "wx" }); } catch (e) { throw new Error(`cannot write in ${d} (${e.code})`); }
  fs.rmSync(f, { force: true });
}

// --- sign-in by code (cloud sessions) ------------------------------------------
// The pending sign-in lives in a separate process (the "keeper"): it survives a restart of this server.
// It does NOT survive the cloud session itself, which restarts the whole machine after a few minutes without a message (seen in December 2026). Hence the instruction to approve right away.
// The keeper writes nothing but the link, the code and Codex's errors, in a private folder; erasing that folder stops it.
const DUREE_CODE = Number(process.env.CHATGPT_MCP_CODE || 900) * 1000;  // 15 minutes, as announced by Codex
const maisonCodex = () => path.resolve(process.env.CODEX_HOME || path.join(os.homedir(), ".codex"));
const dossierCx = () => path.join(maisonCodex(), "mcp-chatgpt-connexion");
const existe = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
/** Pending sign-in: { debut, sortie, fini, code, vivante }, or null. */
function lireCx() {
  try {
    const f = path.join(dossierCx(), "etat.json"), c = JSON.parse(fs.readFileSync(f, "utf8"));
    return { ...c, sortie: lireTexte(path.join(dossierCx(), "sortie.txt")), vivante: !c.fini && existe(c.pid) && Date.now() - fs.statSync(f).mtimeMs < 5000 };
  } catch { return null; }
}
/** Like lireCx, but gives the keeper time to show up if the machine is waking from a pause. */
async function attenteCx() {
  let c = lireCx();
  for (let i = 0; i < 10 && c && !c.fini && !c.vivante; i++) { await dodo(200); c = lireCx(); }
  return c;
}
const oublierCx = () => fs.rmSync(dossierCx(), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
function statut() {
  const c = codex(), r = spawnSync(c.cmd, [...c.avant, "login", "status"], { env: envCodex(process.env), encoding: "utf8", timeout: 30000, windowsHide: true });
  return { connecte: r.status === 0, cle: /api key/i.test(`${r.stdout}${r.stderr}`) };
}
const CONNECTE = "SIGNED IN: Codex uses the user's ChatGPT account. This sign-in stays on this machine; if the machine is recycled, a new code must be approved.";
const lienEtCode = (s) => {
  const net = s.replace(/\x1b\[[0-9;]*m/g, "");
  return { lien: net.match(/https:\/\/auth\.openai\.com\/[\w./-]+/)?.[0], code: net.match(/^\s*([A-Z0-9]{4,5}-[A-Z0-9]{4,6})\s*$/m)?.[1] };
};
function consigneCode(cx) {
  const { lien, code } = lienEtCode(cx.sortie), reste = Math.max(0, Math.ceil((cx.debut + DUREE_CODE - Date.now()) / 60000));
  return `WAITING for approval (${reste} min left).\nLink: ${lien}\nCode: ${code}\nShow this link and this code to the user NOW, in a message, in their language, and ask them to approve it RIGHT NOW, in less than 2 minutes, then to write 'done': after a few minutes without a message, the cloud machine restarts and the code is lost. Then END your turn without calling another tool: otherwise they do not see the code. They open the link, sign in to THEIR OWN ChatGPT account and type the code. When they answer, call status.`;
}
function echecConnexion(cx) {
  const s = sansSecret(cx.sortie.replace(/\x1b\[[0-9;]*m/g, "")).trim().split("\n").filter((l) => /error|timed out|not enabled/i.test(l)).slice(-2).join("\n");
  if (/error sending request|403|tunnel|proxy/i.test(s)) return RESEAU;
  if (/timed out|expired/i.test(s)) return "The code has expired: call sign_in to get a new one.";
  return `The sign-in failed. Check that device code login is turned on in ChatGPT's security settings, then call sign_in again. ${s.slice(-300)}`;
}
let enCours = null;                                                   // two calls together share the same sign-in
function connexion() { return (enCours ??= connecter().finally(() => { enCours = null; })); }
async function connecter() {
  if (!path.relative(DEPOT, maisonCodex()).startsWith("..")) throw new Error("CODEX_HOME is inside the repository: refused, the sign-in could be published");
  const s = statut();
  if (s.connecte && !s.cle) return [txt(CONNECTE)];
  let cx = await attenteCx();
  if (cx?.vivante && lienEtCode(cx.sortie).code && cx.debut + DUREE_CODE - Date.now() > DUREE_CODE / 15) return [txt(consigneCode(cx))];
  oublierCx();
  const c = codex(), d = dossierCx();
  fs.mkdirSync(maisonCodex(), { recursive: true, mode: 0o700 }); fs.mkdirSync(d, { mode: 0o700 });
  spawn(process.execPath, [fileURLToPath(import.meta.url), "--veilleur", d, String(DUREE_CODE), c.cmd, ...c.avant, "login", "--device-auth"],
    { cwd: os.tmpdir(), env: envCodex(process.env), stdio: "ignore", detached: true, windowsHide: true }).on("error", () => {}).unref();
  for (let i = 0; i < 300; i++) {
    await dodo(100); cx = lireCx();
    if (cx?.fini || (cx && lienEtCode(cx.sortie).lien && lienEtCode(cx.sortie).code)) break;
  }
  if (cx?.fini) { oublierCx(); throw new Error(echecConnexion(cx)); }
  if (!cx || !lienEtCode(cx.sortie).code) { oublierCx(); throw new Error(RESEAU); }
  return [txt(consigneCode(cx))];
}
async function etat() {
  let cx = await attenteCx();
  for (const fin = Date.now() + ATTENTE; cx?.vivante && Date.now() < fin; cx = await attenteCx()) await dodo(200);
  if (cx?.vivante) return [txt(consigneCode(cx))];
  const s = statut();
  if (cx) oublierCx();
  if (s.connecte) return [txt(s.cle ? "Codex is signed in with an API key, billed separately, not with the ChatGPT plan." : CONNECTE)];
  if (cx && !cx.fini) return [txt("NOT SIGNED IN. The pending sign-in was lost: the cloud machine restarted because no message came. The old code is useless now, even if it was accepted. Call sign_in, show the new code and ask the user to approve it in less than 2 minutes.")];
  if (cx?.code) return [txt("NOT SIGNED IN. " + echecConnexion(cx))];
  return [txt("NOT SIGNED IN. Call sign_in, then show the link and the code to the user.")];
}

// --- protocol ------------------------------------------------------------------
class Invalide extends Error { constructor(code, message) { super(message); this.code = code; } }
const envoyer = (o) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...o }) + "\n");

async function repondre(id, methode, p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) throw new Invalide(-32602, "params must be an object");
  if (methode === "initialize") return { protocolVersion: PROTOCOLES.includes(p.protocolVersion) ? p.protocolVersion : PROTOCOLES[0], capabilities: { tools: {} }, serverInfo: { name: "chatgpt", version: VERSION } };
  if (methode === "ping") return {};
  if (methode === "tools/list") return { tools: Object.entries(OUTILS).map(([name, o]) => ({ name, description: o.description, inputSchema: { type: "object", properties: o.champs, required: o.requis, additionalProperties: false } })) };
  if (methode !== "tools/call") throw new Invalide(-32601, "unknown method");
  const o = typeof p.name === "string" && Object.hasOwn(OUTILS, p.name) ? OUTILS[p.name] : null;
  if (!o) throw new Invalide(-32602, "unknown tool");
  try {
    const a = p.arguments ?? {}; verifier(a, o.champs, o.requis);
    return { content: await o.faire(a, id), isError: false };
  } catch (e) { return { content: [txt(`Error: ${e.message}`)], isError: true }; }
}

async function traiter(id, methode, params) {
  let r;
  try { r = { result: await repondre(id, methode, params) }; } catch (e) { r = { error: { code: e.code || -32603, message: e.message } }; }
  if (!ANNULES.delete(id)) envoyer({ id, ...r });
}
function annuler(id) {
  const vises = [...TRAVAUX.values()].filter((t) => t.requete === id && !t.fini);
  if (vises.length) ANNULES.add(id);
  for (const t of vises) { t.annule = true; arreter(t); }
}
function recevoir(octets) {
  let m;
  try { m = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(octets)); } catch { return envoyer({ id: null, error: { code: -32700, message: "invalid JSON" } }); }
  const objet = m && typeof m === "object" && !Array.isArray(m);
  if (objet && !("method" in m) && ("result" in m || "error" in m)) return;
  if (!objet || typeof m.method !== "string" || !["string", "number", "undefined"].includes(m.id === null ? "undefined" : typeof m.id)) return envoyer({ id: null, error: { code: -32600, message: "invalid request" } });
  if (m.id === undefined || m.id === null) { if (m.method === "notifications/cancelled") annuler(m.params?.requestId); return; }
  traiter(m.id, m.method, m.params ?? {});
}

/** Client gone: stop Codex, otherwise it would keep using the plan on its own. */
async function partir() {
  if (ferme) return;
  ferme = true;
  await dodo(100);                                                    // let quick answers leave
  const reste = [...TRAVAUX.values()].filter((t) => !t.fini);
  for (const t of reste) { t.annule = true; arreter(t); }
  await Promise.race([Promise.all(reste.map((t) => t.fin)), dodo(2500)]); // let temporary folders be erased
  process.exit(0);
}

function servir() {
  effacerAnciens();
  for (const s of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(s, partir);
  process.stdout.on("error", partir);
  let reste = Buffer.alloc(0);
  process.stdin.on("data", (bloc) => {
    reste = Buffer.concat([reste, bloc]);
    for (let i; (i = reste.indexOf(10)) >= 0; reste = reste.subarray(i + 1)) { const l = reste.subarray(0, i); if (l.toString("latin1").trim()) recevoir(l); }
  });
  process.stdin.on("end", partir); process.stdin.on("error", partir);
}

// --- free installation check ---------------------------------------------------
function controle() {
  let manque = 0;
  const win = process.platform === "win32", dire = (ok, quoi, aide) => { if (!ok) manque++; console.log(`${ok ? "[OK]     " : "[MISSING]"} ${quoi}${ok || !aide ? "" : `\n          -> ${aide}`}`); };
  console.log("Free check: nothing is asked to ChatGPT.\n");
  dire(Number(process.versions.node.split(".")[0]) >= 18, `Node.js ${process.versions.node}`, "install Node.js 18 or later: https://nodejs.org");
  const ecartes = [], c = trouverCodex({ maison: MAISON, ecartes });
  if (!c && ecartes.length) dire(false, `Codex installed by npm but incomplete: ${ecartes[0]} leads to no codex.js`, "reinstall it: npm.cmd install -g @openai/codex");
  else if (!c) dire(false, "Codex not found" + (win ? " (no codex.exe, no npm version)" : ""), "install Codex (see README.md), then close and reopen the terminal");
  else {
    const codexDit = (...a) => { const r = spawnSync(c.cmd, [...c.avant, ...a], { env: envCodex(process.env), encoding: "utf8", timeout: 30000, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }); return { ok: r.status === 0, texte: `${r.stdout || ""}${r.stderr || ""}`.trim(), erreur: r.error?.code }; };
    const v = codexDit("--version"), ligne = v.texte.split(/\r?\n/).find((l) => /codex/i.test(l));
    dire(v.ok, v.ok ? `Codex found: ${ligne || "unknown version"} (${c.vu})` : `Codex found but does not start (${v.erreur || sansSecret(v.texte).slice(-200)}): ${c.vu}`, "reinstall Codex (see README.md)");
    if (v.ok) {
      const aide = codexDit("exec", ...OPTIONS, "--help"), connues = new Set(codexDit("features", "list").texte.split(/\r?\n/).map((x) => x.split(/\s/)[0]));
      const absentes = COUPES.filter((x) => !connues.has(x));
      if (!aide.ok || absentes.length) dire(false, `This version of Codex does not accept the options used here (${absentes.join(", ") || sansSecret(aide.texte).split("\n")[0]})`, "update Codex: run the install command again (see README.md)");
      const l = codexDit("login", "status"), cle = /api key/i.test(l.texte);
      if (l.ok && cle) dire(false, "Codex is signed in with an API key, billed separately, not with the ChatGPT plan", "run: codex logout, then: codex login");
      else dire(l.ok, l.ok ? "Codex is signed in to ChatGPT" : "Codex is not signed in to ChatGPT", `run: codex login${win ? "   (if PowerShell refuses: codex.cmd login)" : ""}`);
    }
  }
  try { essaiEcriture(DEFAUT); dire(true, `Images folder: ${DEFAUT}`); } catch (e) {
    dire(false, `Pictures folder not writable: ${e.message}`, win ? "Windows Security > Virus & threat protection > Ransomware protection > Controlled folder access: allow node.exe" : "System Settings > Privacy & Security > Files and Folders: allow the terminal");
  }
  console.log(manque ? `\n${manque} item(s) to fix, then run this check again.` : "\nEverything is ready. (The type of plan cannot be checked here: images need a paid plan.)");
  process.exitCode = manque ? 1 : 0;
}

if (process.argv[2] === "--gardien") gardien(process.argv.slice(3));
else if (process.argv[2] === "--veilleur") veilleur(process.argv.slice(3));
else if (process.argv[2] === "--controle") controle();
else servir();
