#!/usr/bin/env node
// Stands in for Codex in the tests: same commands, no network, no ChatGPT account.
// Files in CODEX_HOME and words in the question choose what it does.
const fs = require("fs"), path = require("path"), cp = require("child_process");
const a = process.argv.slice(2), home = process.env.CODEX_HOME;
const setting = (n, other = "") => (fs.existsSync(home + "/" + n) ? fs.readFileSync(home + "/" + n, "utf8") : other);
const die = (message) => { console.error(message); process.exit(1); };

function deviceLogin() {
  const mode = setting("mode");
  if (mode === "blocked") die("Error logging in: error sending request for url (https://auth.openai.com/api/accounts/deviceauth/usercode)");
  if (mode === "disabled") die("Error logging in: device code login is not enabled for this server");
  fs.writeFileSync(home + "/logins", String(Number(setting("logins", "0")) + 1)); fs.writeFileSync(home + "/login-pid", String(process.pid));
  console.log("\nWelcome to Codex [v\x1b[90m0.178.0\x1b[0m]\n\nFollow these steps to sign in with ChatGPT using device code authorization:\n\n1. Open this link in your browser and sign in to your account\n   \x1b[94mhttps://auth.openai.com/codex/device\x1b[0m\n\n2. Enter this one-time code \x1b[90m(expires in 15 minutes)\x1b[0m\n   \x1b[94mABCD-12345\x1b[0m\n");
  if (mode === "expires") setTimeout(() => die("Error logging in: device auth timed out after 15 minutes"), 400);
  else setInterval(() => { if (fs.existsSync(home + "/approved")) { fs.writeFileSync(home + "/auth.json", "{}"); fs.writeFileSync(home + "/login", "ok"); console.error("Successfully logged in"); process.exit(); } }, 50);
}
function loginStatus() {
  const s = setting("login", "ok");
  if (s === "no") die("Not logged in");
  console.error(s === "key" ? "Logged in using an API key - sk-proj-***" : "Logged in using ChatGPT"); process.exit();
}
function exec() {
  const q = fs.readFileSync(0, "utf8"), thread = "thread-" + process.pid;
  fs.writeFileSync(home + "/call.json", JSON.stringify({ args: a, env: process.env, prompt: q, cwd: process.cwd() }));
  console.log(JSON.stringify({ type: "thread.started", thread_id: thread }));
  const note = (e) => fs.writeFileSync(home + "/pids", process.pid + " " + e.pid);
  const image = () => {
    const d = path.join(home, "generated_images", thread); fs.mkdirSync(d, { recursive: true });
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    fs.writeFileSync(path.join(d, "exec-1.png"), q.includes("HUGE") ? Buffer.concat([png, Buffer.alloc(5e6)]) : q.includes("JPEG") ? Buffer.from([255, 216, 255, 224, 0, 0, 0, 0, 0, 0, 0, 0, 0]) : png);
  };
  const finish = () => {
    if (q.includes("OFFLINE")) { setInterval(() => console.log(JSON.stringify({ type: "error", message: "Reconnecting... waiting for network (Connection failed: error sending request)" })), 100); return; }
    if (q.includes("CRASH")) die(`Error: token ${process.env.FAKE_TOKEN || "sk-" + "FAKESECRET1234567890abcdef"} refused`);
    if (q.includes("QUOTA")) { console.log(JSON.stringify({ type: "turn.failed", error: { message: "You've hit your usage limit." } })); process.exit(1); }
    if (q.includes("SIGNEDOUT")) die("Error: Not logged in. Run codex login or set CODEX_API_KEY.");
    if (q.includes("$imagegen") && !q.includes("NOIMAGE")) image();
    fs.writeFileSync(a[a.indexOf("-o") + 1], "réponse é 🦆 " + (q.includes("NOIMAGE") ? "no picture" : "ok")); process.exit(q.includes("BADEND") ? 1 : 0);
  };
  if (q.includes("LEFTOVER")) note(cp.spawn("/bin/sleep", ["30"], { stdio: "inherit" }));
  const slow = q.match(/SLOW([\d.]+)/);
  if (slow) { const e = cp.spawn("/bin/sleep", ["30"]); note(e); setTimeout(() => { e.kill(); finish(); }, slow[1] * 1000); } else finish();
}

if (a[0] === "--version") console.log("codex-cli 9.9.9");
else if (a[0] === "login" && a[1] === "--device-auth") deviceLogin();
else if (a[0] === "login") loginStatus();
else if (a[0] === "features") for (const f of ["apps", "browser_use", "computer_use", "shell_tool", "unified_exec", fs.existsSync(home + "/outdated") ? "x" : "plugins"]) console.log(f + "   stable  true");
else if (!a.includes("--help")) exec();
