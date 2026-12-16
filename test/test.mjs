// Free tests: a fake Codex answers, ChatGPT is never called. Mac and Linux, Node 18.18 or later, about a minute.
//   node test/test.mjs                       everything
//   node test/test.mjs local|repo|windows    one group; "windows" simulates the Windows logic, it does not replace a real Windows
// Everything happens in a temporary folder, which also stands in for the home folder: your files and your Codex login are not touched.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, "..");
const SECRET = "sk-" + "FAKESECRET1234567890abcdef", sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "Été à Nîmes "));                // spaces and accents everywhere
process.on("exit", () => fs.rmSync(base, { recursive: true, force: true }));
for (const k of Object.keys(process.env)) if (/^(CODEX_|CHATGPT_MCP_|CLAUDE_|GIT_|XDG_)/.test(k)) delete process.env[k];
for (const [k, d] of [["HOME", "home"], ["TMPDIR", "tmp"]]) { process.env[k] = path.join(base, d); fs.mkdirSync(process.env[k]); }
const out = path.join(os.homedir(), "images é"); fs.mkdirSync(out);
const root = process.getuid?.() === 0;                                                                // root ignores folder permissions
let SRC = path.join(ROOT, "mcp"), total = 0;

const ok = (name, pass, detail = "") => { if (!pass) { console.log("FAILED:", name, typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 1500)); process.exit(1); } total++; console.log("ok ", name); };
const text = (r) => r.content[0].text, refused = (r, word = "") => r.isError === true && text(r).startsWith("Error: ") && text(r).includes(word);
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const fakeCodex = () => { const f = path.join(base, "codex"); fs.copyFileSync(path.join(HERE, "fake-codex.cjs"), f); fs.chmodSync(f, 0o755); return f; };

class Client {
  constructor(env = {}, [cmd, args, cwd] = [process.execPath, [path.join(SRC, "serveur.mjs")]]) {
    this.p = spawn(cmd, args, { cwd, env: { ...process.env, ...env } });
    this.n = 0; this.received = new Map(); this.err = ""; let r = "";
    this.p.stdout.setEncoding("utf8").on("data", (d) => { r += d; const l = r.split("\n"); r = l.pop(); for (const x of l) { const m = JSON.parse(x); this.received.set(m.id, m); } });
    this.p.stderr.on("data", (d) => { this.err += d; }); this.end = new Promise((f) => this.p.on("exit", f));
  }
  raw(o) { this.p.stdin.write(Buffer.concat([Buffer.from(o), Buffer.from("\n")])); }
  send(method, params = {}) { this.raw(JSON.stringify({ jsonrpc: "2.0", id: ++this.n, method, params })); return this.n; }
  async wait(i, s = 90) { const f = Date.now() + s * 1000; while (!this.received.has(i)) { if (Date.now() > f) ok("expected an answer to " + i, false, this.err); await sleep(10); } const m = this.received.get(i); this.received.delete(i); return m; }
  request(m, p) { return this.wait(this.send(m, p)); }
  async tool(name, args = {}) { return (await this.request("tools/call", { name, arguments: args })).result; }
  async finish(r) { while (text(r).startsWith("In progress")) r = await this.tool("get_result", { number: text(r).match(/number=(\w+)/)[1] }); return r; }
  async close() { this.p.stdin.end(); await this.end; }
}

// --- server on its own: protocol, refusals, questions, images, clean stop -------
async function local() {
  const ch = path.join(base, "codex home é"); fs.mkdirSync(ch);
  const env = { CODEX_BIN: fakeCodex(), CODEX_HOME: ch, CHATGPT_MCP_ATTENTE: "1", CHATGPT_MCP_LIMITE: "6", OPENAI_API_KEY: SECRET, CODEX_API_KEY: SECRET, ANTHROPIC_API_KEY: SECRET };
  const call = () => JSON.parse(fs.readFileSync(path.join(ch, "call.json"), "utf8"));
  const pids = async () => { for (;;) { const t = fs.existsSync(ch + "/pids") ? fs.readFileSync(ch + "/pids", "utf8").split(" ").map(Number) : []; if (t.length === 2 && t[1]) return t; await sleep(20); } };
  const old = path.join(os.tmpdir(), "mcp-chatgpt-old"); fs.mkdirSync(old); fs.utimesSync(old, 1, 1);
  const leftovers = () => fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith("mcp-chatgpt-")).length;
  const c = new Client(env), init = async (v) => (await c.request("initialize", { protocolVersion: v })).result.protocolVersion;
  ok("known protocol version accepted", await init("2025-06-18") === "2025-06-18"); ok("unknown version: ours", await init("2099-01-01") === "2025-11-25");
  ok("unknown method", (await c.request("server/discover")).error.code === -32601);
  c.raw('{"jsonrpc":"2.0","method":"notifications/initialized"}');
  ok("three tools", (await c.request("tools/list")).result.tools.map((o) => o.name).join() === "ask,create_image,get_result");
  for (const [name, o, code] of [["invalid JSON", "{oops", -32700], ["invalid UTF-8", Buffer.from([0x22, 0xff, 0x22]), -32700], ["not an object", "[1]", -32600], ["JSON nested too deep", "[".repeat(200000), -32700]]) { c.raw(o); ok(name, (await c.wait(null)).error.code === code); }
  c.raw('{"jsonrpc":"2.0","id":"p","method":"tools/call","params":[1]}'); ok("invalid params", (await c.wait("p")).error.code === -32602);
  for (const n of ["rm", "constructor"]) ok("unknown tool " + n, (await c.request("tools/call", { name: n, arguments: {} })).error.code === -32602);
  fs.symlinkSync("/etc", path.join(out, "link"));
  for (const [name, o, a, word] of [["missing question", "ask", {}, "missing or empty"], ["empty question", "ask", { question: "  " }, "missing or empty"], ["question is not a string", "ask", { question: 3 }, "must be a string"], ["arguments as a list", "ask", [1], "must be an object"], ["images is not a list", "ask", { question: "x", images: "a.png" }, "list of strings"],
    ["unknown argument", "ask", { question: "x", model: "y" }, "unknown argument"], ["unknown number", "get_result", { number: "zz" }, "unknown number"], ["image not found", "ask", { question: "x", images: ["~/missing.png"] }, "not found"], ["outside the home folder", "create_image", { description: "x", folder: "/etc" }, "must be inside"],
    ["climbing with ..", "create_image", { description: "x", folder: "~/../../etc" }, "must be inside"], ["hidden folder", "create_image", { description: "x", folder: "~/.ssh" }, "hidden folder"], ["relative path", "create_image", { description: "x", folder: "sub" }, "full path"], ["link to the outside", "create_image", { description: "x", folder: path.join(out, "link", "new") }, "must be inside"]])
    { const r = await c.tool(o, a); ok("refused: " + name, refused(r, word), r); }
  let r = await c.tool("ask", { question: "Bonjour é 🦆" }); ok("simple question, accents and emoji", text(r) === "réponse é 🦆 ok" && call().prompt.includes("Bonjour é 🦆"), r);
  let k = call(); ok("API keys absent from Codex's environment", !JSON.stringify(k.env).includes(SECRET)); ok("read-only, no terminal", k.args.includes("read-only") && k.args.includes("shell_tool"));
  r = await c.tool("ask", { question: "CRASH" }); ok("error shown without the secret", refused(r, "refused") && text(r).includes("[hidden]") && !text(r).includes(SECRET), r);
  ok("usage limit explained", refused(await c.tool("ask", { question: "QUOTA" }), "limit of the ChatGPT plan")); ok("signed out explained", refused(await c.tool("ask", { question: "SIGNEDOUT" }), "codex login"));
  ok("old temporary folder erased at start", !fs.existsSync(old));
  let t = Date.now(); r = await c.finish(await c.tool("ask", { question: "OFFLINE" })); ok("network cut: quick stop and clear message", refused(r, "cannot reach ChatGPT") && Date.now() - t < 5000, r);

  const img = { description: "a duck", name: "duck/../é x", folder: out }, f = path.join(out, "duck-é-x.png");
  r = await c.finish(await c.tool("create_image", img)); ok("image saved and shown", text(r) === "Image saved: " + f && fs.existsSync(f) && r.content.map((x) => x.type).join() === "text,image", r);
  ok("image request is read-only too", call().args.includes("read-only") && !call().cwd.includes(out));
  const before = fs.readFileSync(f); ok("never overwrites", refused(await c.tool("create_image", img), "already exists") && fs.readFileSync(f).equals(before));
  ok("no image received", refused(await c.finish(await c.tool("create_image", { description: "NOIMAGE", name: "none", folder: out })), "no image"));
  for (const [name, word, file] of [["huge image: never a failure", "HUGE", "huge.png"], ["other format: right extension", "JPEG", "photo.jpg"], ["Codex ends badly after the image: image kept", "BADEND", "badend.png"]]) { r = await c.finish(await c.tool("create_image", { description: word, name: file.split(".")[0], folder: out })); ok(name, !r.isError && fs.existsSync(path.join(out, file)), text(r)); }
  const ref = path.join(out, "a,b é.png"); fs.copyFileSync(f, ref);
  r = await c.tool("ask", { question: "describe", images: [ref] }); k = call(); let i = k.args.indexOf("-i"); ok("attached image, comma in its name", !r.isError && !k.args[i + 1].includes(",") && k.args[i + 2].startsWith("--"), k.args);
  const l = ["a", "b"].map((x) => c.send("tools/call", { name: "create_image", arguments: { description: "SLOW1.5 " + x, name: "double", folder: out } })); await sleep(500);
  ok("third request refused", refused(await c.tool("ask", { question: "x" }), "two requests")); ok("ping while working", JSON.stringify((await c.request("ping")).result) === "{}");
  for (const x of l) await c.finish((await c.wait(x)).result); ok("two images with the same name: none lost", ["double.png", "double-2.png"].every((x) => fs.existsSync(path.join(out, x))));
  r = await c.tool("ask", { question: "SLOW2.5 x" }); ok("long request announced", text(r).startsWith("In progress") && text(r).includes("get_result")); ok("then fetched", text(await c.finish(r)).endsWith("ok"));
  fs.rmSync(ch + "/pids", { force: true }); t = Date.now(); r = await c.tool("ask", { question: "LEFTOVER" }); let pp = await pids(); await sleep(200);
  ok("program left behind by Codex: answer kept, program stopped", text(r).endsWith("ok") && Date.now() - t < 4000 && !pp.some(alive), r);
  fs.rmSync(ch + "/pids"); i = c.send("tools/call", { name: "ask", arguments: { question: "SLOW25 x" } }); pp = await pids();
  c.raw(JSON.stringify({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: i } })); await sleep(1500); await c.request("ping"); ok("cancelled request: Codex stopped, no answer", !pp.some(alive) && !c.received.has(i));
  if (!root) {
    const closed = path.join(out, "closed"); i = c.send("tools/call", { name: "create_image", arguments: { description: "SLOW0.8 x", name: "rescued", folder: closed } }); await sleep(500); fs.chmodSync(closed, 0o500);
    r = await c.finish((await c.wait(i)).result); fs.chmodSync(closed, 0o700); ok("folder became read-only: image saved elsewhere", !r.isError && fs.existsSync(path.join(os.homedir(), "Pictures/ChatGPT/rescued.png")), r);
  }
  fs.rmSync(ch + "/pids"); r = await c.finish(await c.tool("ask", { question: "SLOW25 x" })); pp = await pids(); ok("time limit: nothing left running", refused(r, "no answer after") && !pp.some(alive), r);
  await c.close(); ok("no temporary folder forgotten", leftovers() === 0, String(leftovers()));
  for (const [name, stop] of [["input closed", (p) => p.stdin.end()], ["SIGTERM", (p) => p.kill("SIGTERM")], ["kill -9", (p) => p.kill("SIGKILL")]]) {
    const d = new Client(env); fs.rmSync(ch + "/pids", { force: true }); d.send("tools/call", { name: "ask", arguments: { question: "SLOW25 x" } }); pp = await pids(); stop(d.p); await d.end; await sleep(600);
    ok(`client gone (${name}): server and Codex stopped`, !pp.some(alive) && !d.err, d.err); ok("  and temporary folder erased", leftovers() === 0, String(leftovers()));
  }
  const d = new Client({ ...env, CODEX_BIN: "/missing/codex" }); ok("Codex missing: clear message", refused(await d.tool("ask", { question: "x" }), "Codex not found")); await d.close();

  const check = (e = {}) => { const x = spawnSync(process.execPath, [path.join(SRC, "serveur.mjs"), "--controle"], { env: { ...process.env, ...env, ...e }, encoding: "utf8" }); return [x.status, x.stdout + x.stderr]; };
  k = check(); ok("check: all ready", k[0] === 0 && k[1].includes("Everything is ready"), k); k = check({ CODEX_BIN: "/missing" }); ok("check: Codex not found", k[0] === 1 && k[1].includes("[MISSING] Codex not found"), k);
  fs.writeFileSync(ch + "/login", "no"); k = check(); ok("check: not signed in", k[0] === 1 && k[1].includes("not signed in"), k); fs.writeFileSync(ch + "/login", "key"); k = check(); ok("check: API key reported", k[0] === 1 && k[1].includes("API key"), k); fs.rmSync(ch + "/login");
  fs.writeFileSync(ch + "/outdated", ""); k = check(); ok("check: Codex too old", k[0] === 1 && k[1].includes("plugins") && k[1].includes("update Codex"), k); fs.rmSync(ch + "/outdated");
  if (!root) { const m = path.join(base, "home2"); fs.mkdirSync(path.join(m, "Pictures"), { recursive: true }); fs.chmodSync(path.join(m, "Pictures"), 0o500); k = check({ HOME: m }); fs.chmodSync(path.join(m, "Pictures"), 0o700); ok("check: Pictures folder not writable", k[0] === 1 && k[1].includes("Pictures folder not writable"), k); }
}

// --- the repository in a cloud session: sign-in by code, images/, commit guard, install script ---
async function repo() {
  const d = path.join(base, "dépôt é"), git = (...a) => spawnSync("git", ["-C", d, "-c", "user.name=x", "-c", "user.email=x@example.invalid", "-c", "commit.gpgsign=false", ...a], { encoding: "utf8" });
  fs.mkdirSync(d); for (const n of [".claude", ".githooks", ".gitignore", ".mcp.json", "CLAUDE.md", "images", "mcp", "scripts", "test"]) fs.cpSync(path.join(ROOT, n), path.join(d, n), { recursive: true });
  SRC = path.join(d, "mcp");
  const ch = path.join(base, "cx"); fs.mkdirSync(ch); const put = (n, v = "") => fs.writeFileSync(path.join(ch, n), v), drop = (n) => fs.rmSync(path.join(ch, n), { force: true }); put("login", "no");
  const env = { CODEX_BIN: fakeCodex(), CODEX_HOME: ch, CHATGPT_MCP_ATTENTE: "1", CHATGPT_MCP_LIMITE: "6", OPENAI_API_KEY: SECRET };
  const mcp = JSON.parse(fs.readFileSync(path.join(d, ".mcp.json"), "utf8")).mcpServers.chatgpt, start = (e = {}) => new Client({ ...env, ...e }, [mcp.command, mcp.args.map((x) => x.replace("${CLAUDE_PROJECT_DIR:-.}", ".")), d]);
  let c = start(); const tools = (await c.request("tools/list")).result.tools; let r = tools.map((o) => o.name).join(); ok("five tools", r === "ask,create_image,get_result,status,sign_in", r);
  const guide = fs.readFileSync(path.join(d, "CLAUDE.md"), "utf8"); ok("CLAUDE.md names every tool", tools.every((o) => guide.includes("`" + o.name + "`")));
  const deny = JSON.parse(fs.readFileSync(path.join(d, ".claude/settings.json"), "utf8")).permissions.deny; ok("login file off limits", ["Read", "Edit"].every((x) => deny.includes(x + "(~/.codex/auth.json)")) && /Never read, print, copy, move or commit `~\/\.codex\/auth\.json`/.test(guide));
  r = await c.tool("status"); ok("status: not signed in", text(r).startsWith("NOT SIGNED IN"), r);
  const t = Date.now(); r = await c.tool("sign_in"); ok("sign_in: link and code returned at once", Date.now() - t < 3000 && text(r).includes("Link: https://auth.openai.com/codex/device\n") && text(r).includes("Code: ABCD-12345\n"), r);
  ok("sign_in: Claude must write the code, then end its turn", /in a message/.test(text(r)) && /END your turn without calling another tool/.test(text(r)) && /less than 2 minutes/.test(text(r)));
  ok("called again: same code, no second sign-in", text(await c.tool("sign_in")).includes("ABCD-12345") && fs.readFileSync(ch + "/logins", "utf8") === "1");
  r = await c.tool("status"); ok("status: waiting, gives the code again", text(r).startsWith("WAITING") && text(r).includes("ABCD-12345"), r); ok("ping while waiting", !!(await c.request("ping")).result);
  const i = c.send("tools/call", { name: "status", arguments: {} }); await sleep(300); put("approved"); r = (await c.wait(i)).result; ok("approved: status answers SIGNED IN", text(r).startsWith("SIGNED IN"), r);
  ok("sign_in called again: nothing to do", text(await c.tool("sign_in")).startsWith("SIGNED IN") && fs.readFileSync(ch + "/logins", "utf8") === "1");
  ok("then a question", text(await c.tool("ask", { question: "x" })).endsWith("ok")); r = await c.finish(await c.tool("create_image", { description: "x", name: "lighthouse" })); ok("image in the repository's images/", fs.existsSync(path.join(d, "images/lighthouse.png")) && r.content[1].type === "image", r);
  r = await c.tool("ask", { question: "x", images: ["images/lighthouse.png"] }); ok("path relative to the repository accepted", !r.isError, r);
  for (const x of ["~/Pictures", "/tmp/x", "../outside", ".git/x", ".claude"]) ok("refused: " + x, refused(await c.tool("create_image", { description: "x", folder: x })));
  ok("login stays outside the repository", !fs.readdirSync(d, { recursive: true }).some((f) => /auth\.json$/.test(f)) && fs.existsSync(ch + "/auth.json"));
  put("login", "no"); ok("signed out along the way: points to sign_in", refused(await c.tool("ask", { question: "SIGNEDOUT" }), "sign_in"));

  const logins = () => Number(fs.readFileSync(ch + "/logins", "utf8")), loginPid = () => Number(fs.readFileSync(ch + "/login-pid", "utf8")), pending = path.join(ch, "mcp-chatgpt-connexion"), restart = async (e) => { c = start(e); await c.request("ping"); };
  for (const [name, stop] of [["closed", () => c.p.stdin.end()], ["killed", () => c.p.kill("SIGKILL")]]) {   // a cloud session restarts the server between two messages
    drop("approved"); put("login", "no"); await c.tool("sign_in"); const n = logins(), pid = loginPid();
    stop(); await c.end; await sleep(600); await restart(); r = await c.tool("status"); ok(`server ${name} then restarted: code still pending`, text(r).startsWith("WAITING") && text(r).includes("ABCD-12345") && alive(pid), r);
    ok(`server ${name}: one sign-in process`, text(await c.tool("sign_in")).includes("ABCD-12345") && logins() === n);
    ok(`server ${name}: pending folder private, without token`, (fs.statSync(pending).mode & 0o777) === 0o700 && !fs.readdirSync(pending).some((f) => /token|eyJ|sk-/.test(fs.readFileSync(path.join(pending, f), "utf8"))));
    await c.close(); put("approved"); await sleep(900); await restart(); r = await c.tool("status"); ok(`server ${name}: code approved meanwhile, SIGNED IN`, text(r).startsWith("SIGNED IN") && !alive(pid) && !fs.existsSync(pending), r);
  }
  drop("approved"); put("login", "no"); await c.close(); await restart({ CHATGPT_MCP_CODE: "2" }); await c.tool("sign_in"); let pid = loginPid(); c.p.kill("SIGKILL"); await c.end; await sleep(3500); ok("deadline: the process stops by itself", !alive(pid));
  await restart(); r = await c.tool("status"); ok("deadline: clear message", text(r).includes("has expired"), r);
  await c.tool("sign_in"); pid = loginPid(); fs.rmSync(pending, { recursive: true }); await sleep(1200); ok("pending folder erased: process stopped", !alive(pid));
  await c.tool("sign_in"); pid = loginPid(); const keeper = Number(JSON.parse(fs.readFileSync(path.join(pending, "etat.json"), "utf8")).pid); process.kill(-keeper, "SIGKILL"); try { process.kill(pid, "SIGKILL"); } catch { /* already dead */ } await sleep(300); r = await c.tool("status"); ok("machine restarted: says the code is lost", text(r).startsWith("NOT SIGNED IN") && text(r).includes("was lost") && !fs.existsSync(pending), r);
  const two = await Promise.all([c.tool("sign_in"), c.tool("sign_in")]); ok("two calls together: both get the code", two.every((x) => text(x).includes("ABCD-12345")) && alive(loginPid())); fs.rmSync(pending, { recursive: true }); await sleep(900); await c.close();
  for (const [mode, word] of [["blocked", "Allowed domains"], ["expires", "has expired"], ["disabled", "security settings"]]) { put("mode", mode); c = start(); r = await c.tool("sign_in"); if (!r.isError) r = await c.tool("status"); ok(`sign-in ${mode}: clear message`, text(r).includes(word), r); await c.close(); } drop("mode");
  c = start({ CODEX_HOME: path.join(d, ".codex") }); ok("CODEX_HOME inside the repository: refused", refused(await c.tool("sign_in"), "refused")); await c.close();
  c = start({ CODEX_BIN: "/missing" }); ok("Codex not installed: says what to run", refused(await c.tool("status"), "install-codex.sh")); await c.close();

  // commit guard
  git("init", "-q"); const hook = (e = {}) => spawnSync("bash", [path.join(d, "scripts/install-codex.sh")], { cwd: d, encoding: "utf8", env: { ...process.env, CLAUDE_PROJECT_DIR: d, ...e } });
  const h = hook(); ok("session hook on a computer: sets up the commit guard, nothing else", h.status === 0 && !h.stdout && git("config", "core.hooksPath").stdout.trim() === ".githooks", h.stdout + h.stderr);
  git("add", "-A"); r = git("commit", "-qm", "template"); ok("the template itself can be committed", r.status === 0, r.stderr); ok("login files ignored by git", git("check-ignore", "auth.json", "x/auth.json", ".codex/auth.json").stdout.trim().split("\n").length === 3);
  const token = "eyJ" + "a".repeat(30) + ".eyJ" + "b".repeat(30) + ".c";
  for (const [f, x] of [["auth.json", "{}"], [".codex/auth.json", "{}"], ["notes.txt", `"refresh_token": "${"r".repeat(40)}"`], ["é t.md", "token " + token], ["key.txt", "sk-proj-" + "k".repeat(30)]]) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), x); git("add", "-f", f); r = git("commit", "-qm", "x"); ok("commit blocked: " + f, r.status !== 0 && r.stderr.includes("BLOCKED") && !r.stderr.includes("eyJ"), r.stderr); git("rm", "-qf", "--cached", f); fs.rmSync(path.join(d, f)); }
  fs.writeFileSync(path.join(d, "ok.md"), "Talking about auth.json, refresh_token and eyJ is allowed."); git("add", "ok.md"); ok("normal commit accepted", git("commit", "-qm", "ok").status === 0);
  git("config", "core.hooksPath", "other"); r = hook(); ok("other hooks already set up: kept, with a warning", r.stdout.includes("NOT active") && git("config", "core.hooksPath").stdout.trim() === "other", r.stdout);

  // install script, with a fake npm
  const bin = path.join(base, "fake-npm"), hm = path.join(base, "hm"), log = path.join(base, "npm.log"), version = fs.readFileSync(path.join(d, "scripts/install-codex.sh"), "utf8").match(/VERSION=([\d.]+)/)[1]; fs.mkdirSync(bin); fs.mkdirSync(hm);
  fs.writeFileSync(bin + "/npm", `#!/bin/sh\necho "$@" >> "${log}"\nmkdir -p "$HOME/.local/bin"; printf '#!/bin/sh\\necho codex-cli ${version}\\n' > "$HOME/.local/bin/codex"; chmod +x "$HOME/.local/bin/codex"\n`, { mode: 0o755 });
  const cloud = { CLAUDE_CODE_REMOTE: "true", HOME: hm, PATH: bin + ":/usr/bin:/bin" }; r = hook(cloud); ok("cloud: installs Codex and names the status tool", r.status === 0 && r.stdout.includes("ready") && r.stdout.includes("'status'") && fs.readFileSync(log, "utf8").includes("@openai/codex@" + version), r.stdout + r.stderr);
  hook(cloud); ok("already installed: not done again", fs.readFileSync(log, "utf8").trim().split("\n").length === 1); fs.writeFileSync(bin + "/npm", "#!/bin/sh\nexit 1\n"); fs.rmSync(hm + "/.local", { recursive: true }); r = hook(cloud); ok("npm fails: the session still starts, clear message", r.status === 0 && r.stdout.includes("could not"), r.stdout);
}

// --- Windows logic, simulated on another system ----------------------------------
// codex.cmd exactly as npm writes it on Windows (made with npm's own cmd-shim library).
const SHIM = "@ECHO off\r\nGOTO start\r\n:find_dp0\r\nSET dp0=%~dp0\r\nEXIT /b\r\n:start\r\nSETLOCAL\r\nCALL :find_dp0\r\n\r\nIF EXIST \"%dp0%\\node.exe\" (\r\n  SET \"_prog=%dp0%\\node.exe\"\r\n) ELSE (\r\n  SET \"_prog=node\"\r\n  SET PATHEXT=%PATHEXT:;.JS;=;%\r\n)\r\n\r\nendLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & \"%_prog%\"  \"%dp0%\\node_modules\\@openai\\codex\\bin\\codex.js\" %*\r\n";
async function windows() {
  const { trouverCodex, envCodex, refusChemin, nomSur, commandeArret } = await import(pathToFileURL(path.join(SRC, "systeme.mjs")).href);
  const U = "C:\\Users\\Zoé Le Gall", NPM = U + "\\AppData\\Roaming\\npm", JS = NPM + "\\node_modules\\@openai\\codex\\bin\\codex.js", EXE = U + "\\AppData\\Local\\Programs\\OpenAI\\Codex\\bin\\codex.exe", node = "C:\\Program Files\\nodejs\\node.exe";
  const find = (files, env, ecartes) => trouverCodex({ plateforme: "win32", maison: U, node, env, existe: (p) => p in files, lire: (p) => files[p], ecartes });
  const E = { APPDATA: U + "\\AppData\\Roaming", LOCALAPPDATA: U + "\\AppData\\Local" };
  let r = find({ [NPM + "\\codex.cmd"]: SHIM, [JS]: "" }, { ...E, Path: `C:\\Windows;"${NPM}"` }); ok("npm: node + codex.js, never codex.cmd", r?.cmd === node && r.avant[0] === JS, r);
  r = find({ [EXE]: "" }, { ...E, Path: path.win32.dirname(EXE) }); ok("official installer: codex.exe from PATH", r?.cmd === EXE && !r.avant.length, r);
  r = find({ [EXE]: "" }, { ...E, Path: "C:\\Windows" }); ok("codex.exe found even with an old PATH", r?.cmd === EXE, r); r = find({ [NPM + "\\codex.cmd"]: SHIM, [JS]: "" }, E); ok("npm codex found even without PATH", r?.avant[0] === JS, r);
  r = find({ [EXE]: "", [NPM + "\\codex.cmd"]: SHIM, [JS]: "" }, { ...E, PATH: NPM + ";" + path.win32.dirname(EXE) }); ok("both installed: PATH order respected", r?.avant[0] === JS, r);
  const P = "D:\\pnpm"; r = find({ [P + "\\codex.cmd"]: '@"%~dp0\\global\\5\\node_modules\\@openai\\codex\\bin\\codex.js" %*', [P + "\\global\\5\\node_modules\\@openai\\codex\\bin\\codex.js"]: "" }, { Path: P }); ok("pnpm", r?.avant[0].startsWith(P + "\\global"), r);
  const skipped = []; r = find({ [NPM + "\\codex.cmd"]: SHIM }, { ...E, Path: NPM }, skipped); ok("codex.cmd without codex.js: reported, not started", r === null && skipped[0] === NPM + "\\codex.cmd", skipped); ok("codex.ps1 alone or relative folder: ignored", find({ [NPM + "\\codex.ps1"]: "", ".\\codex.exe": "" }, { Path: ".;" + NPM }) === null);
  r = find({ [EXE]: "" }, { CODEX_BIN: EXE }); ok("CODEX_BIN", r?.cmd === EXE);
  const e = envCodex({ Path: "x", SystemRoot: "C:\\Windows", USERPROFILE: U, TEMP: "t", "ProgramFiles(x86)": "p", OPENAI_API_KEY: SECRET, CODEX_API_KEY: SECRET, AWS_SECRET: "s" }); ok("Windows environment kept, keys removed", Object.keys(e).join() === "Path,SystemRoot,USERPROFILE,TEMP,ProgramFiles(x86)", e);
  const ref = (p) => refusChemin(p, U, "win32"); for (const p of [U + "\\Pictures\\ChatGPT", U.toUpperCase() + "\\Images é", U + "\\OneDrive\\Images"]) ok("allowed: " + p, ref(p) === "", ref(p));
  for (const p of [U, "C:\\Users\\Zoé Le Gallois", "C:\\Windows", "D:\\x", "\\\\server\\share", U + "\\.codex", U + "\\AppData\\Local", U + "\\appdata.\\x", U + "\\Pictures\\a:stream"]) ok("refused: " + p, ref(p) !== "");
  ok("Windows reserved names", nomSur("CON") === "image-CON" && nomSur("a:b*c?.") === "a-b-c" && nomSur("...") === "image");
  const k = commandeArret(42, { SystemRoot: "C:\\Windows" }); ok("taskkill: the whole tree", k.cmd === "C:\\Windows\\System32\\taskkill.exe" && k.args.join(" ") === "/PID 42 /T /F", k);
  // the real guardian process, made to believe it runs on Windows, with a fake taskkill
  const bin = path.join(base, "bin"); fs.mkdirSync(bin); fs.writeFileSync(path.join(base, "win.mjs"), 'Object.defineProperty(process,"platform",{value:"win32"});');
  fs.writeFileSync(path.join(bin, "C:\\Windows\\System32\\taskkill.exe"), `#!/bin/sh\necho "$@" > "${base}/killed"; kill -9 "$2"\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, "sleeper"), `#!/bin/sh\necho $$ > "${base}/sleeper"\nexec sleep 30\n`, { mode: 0o755 });
  const g = spawn(process.execPath, ["--import", pathToFileURL(path.join(base, "win.mjs")).href, path.join(SRC, "serveur.mjs"), "--gardien", path.join(bin, "sleeper")], { env: { PATH: bin + ":/bin:/usr/bin", SystemRoot: "C:\\Windows" }, stdio: ["ignore", "inherit", "inherit", "ipc"] });
  await sleep(900); const pid = Number(fs.readFileSync(path.join(base, "sleeper"), "utf8")); g.disconnect(); await new Promise((f) => g.on("exit", f));
  ok("link cut: the guardian calls taskkill on Codex", pid > 0 && fs.readFileSync(path.join(base, "killed"), "utf8").trim() === `/PID ${pid} /T /F` && !alive(pid));
}

const groups = { local, repo, windows }, wanted = process.argv.slice(2);
if (process.platform === "win32" || wanted.some((g) => !Object.hasOwn(groups, g))) { console.log("Usage, on Mac or Linux: node test/test.mjs [local] [repo] [windows]"); process.exit(2); }
for (const g of wanted.length ? wanted : Object.keys(groups)) { const n = total; console.log(`\n# ${g}`); await groups[g](); console.log(`${g}: ${total - n} checks passed`); }
console.log(`\nALL PASSED (${total} checks)`); process.exit(0);
