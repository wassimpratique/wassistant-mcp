<p align="center">
  <img src="assets/banner.svg" width="100%" alt="Wassistant MCP: your own ChatGPT, inside Claude Code">
</p>

# Wassistant MCP

**Ask for an image or a second opinion in your Claude Code chat, and your own ChatGPT answers. On your computer, or from your phone with nothing left running at home.**

It is a small MCP server that runs [Codex CLI](https://github.com/openai/codex), OpenAI's official command-line tool, signed in with your ChatGPT plan. No API key and no server to host.

[On your computer](#a-on-your-computer) · [Online or on your phone](#b-online-or-on-your-phone) · [Existing repository](#add-it-to-an-existing-repository) · [Limits](#limits) · [Version française](LISEZMOI.md)

> Unofficial and experimental. Not affiliated with, sponsored or endorsed by OpenAI or Anthropic. Not related to WhatsApp, despite the similar name.

## A real example

This image was requested in a Claude Code cloud session and created by ChatGPT.

> Connect ChatGPT, then ask it to create an image of a red and white lighthouse at night, old poster style.

<p align="center">
  <img src="assets/lighthouse.jpg" width="300" alt="Vintage poster of a red and white lighthouse at night, created by ChatGPT">
</p>

Other things you can write:

> Ask ChatGPT what it thinks of this plan, then compare with your own opinion.

> Show ChatGPT the picture in `images/` and ask for three title ideas.

## How it works

<p align="center">
  <img src="assets/how-it-works.svg" width="100%" alt="You write to Claude Code. Claude Code uses this repository to run Codex. Codex talks to ChatGPT. The answer comes back the same way.">
</p>

- **Your password stays with you.** You sign in on OpenAI's own page.
- **Images are saved as files,** in your Pictures folder on a computer or in `images/` online.
- **You can read all of it.** Two Node.js files with no npm dependencies, one install script, one commit guard.

## You need

- **Claude Code.** For the online way, a Claude plan that includes cloud sessions (Pro, Max, Ultra or Team) and a GitHub account.
- **Your own paid ChatGPT plan:** Plus, Pro or Business. The Free plan [does not include image generation in Codex](https://learn.chatgpt.com/docs/pricing).

Then follow **one** of the two tutorials.

## A. On your computer

Claude Code runs on your Mac or PC. Images go to the `ChatGPT` folder inside your Pictures folder.

<details>
<summary><b>Mac, step by step</b></summary>

<br>

Paste each command in the Terminal app.

**1. Check Node.js.**

```sh
node --version
```

You should see `v18` or a higher number. If not, install it from [nodejs.org](https://nodejs.org), then open a new Terminal window.

**2. Install Codex.**

```sh
curl -fsSL https://chatgpt.com/codex/install.sh | sh
```

Close the Terminal and open it again. `codex --version` should show a version number.

**3. Sign in to ChatGPT.**

```sh
codex login
```

Your browser opens. Choose **Sign in with ChatGPT** and use your own account. The Terminal then says you are logged in.

**4. Download this project.** On this GitHub page, select **Code**, then **Download ZIP**.

You should see `wassistant-mcp-main.zip` in your Downloads folder.

**5. Put it in your home folder.**

```sh
unzip -o ~/Downloads/wassistant-mcp-main.zip -d ~
```

If the zip is not found, Safari has already unzipped it. Run this instead:

```sh
mv ~/Downloads/wassistant-mcp-main ~/
```

**6. Run the free check.** It asks ChatGPT nothing.

```sh
node ~/wassistant-mcp-main/mcp/serveur.mjs --controle
```

You should see `[OK]` on every line, then `Everything is ready`. If a line says `[MISSING]`, the fix is written under it.

**7. Add it to Claude Code.**

```sh
claude mcp add -s user chatgpt -- node ~/wassistant-mcp-main/mcp/serveur.mjs
```

You should see `Added stdio MCP server chatgpt`.

**8. Check in Claude Code.** Close it, open it again, and type:

```text
/mcp
```

`chatgpt` should be listed as connected.

**9. Create an image.** Write to Claude:

```text
Ask ChatGPT to create an image of a red and white lighthouse at night.
```

Claude may ask for permission to use the tool: accept. It often takes more than a minute. Claude then gives you the path of the image.

</details>

<details>
<summary><b>Windows, step by step (not tried on a real Windows yet)</b></summary>

<br>

Paste each command in PowerShell. The Windows logic is covered by simulated tests, so please report what does not work.

**1. Check Node.js.**

```powershell
node --version
```

You should see `v18` or a higher number. If not, run this, then open a new PowerShell window:

```powershell
winget install OpenJS.NodeJS.LTS
```

**2. Install Codex.**

```powershell
powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"
```

Close PowerShell and open it again. `codex --version` should show a version number.

**3. Sign in to ChatGPT.**

```powershell
codex login
```

Your browser opens. Choose **Sign in with ChatGPT** and use your own account. If PowerShell says that running scripts is disabled, type `codex.cmd login`.

**4. Download this project.** On this GitHub page, select **Code**, then **Download ZIP**.

You should see `wassistant-mcp-main.zip` in your Downloads folder.

**5. Put it in your user folder.**

```powershell
Expand-Archive "$HOME\Downloads\wassistant-mcp-main.zip" "$HOME" -Force
```

You should see a `wassistant-mcp-main` folder in your user folder.

**6. Run the free check.** It asks ChatGPT nothing.

```powershell
node "$HOME\wassistant-mcp-main\mcp\serveur.mjs" --controle
```

You should see `[OK]` on every line, then `Everything is ready`. If a line says `[MISSING]`, the fix is written under it.

**7. Add it to Claude Code.**

```powershell
claude mcp add -s user chatgpt -- node "$HOME\wassistant-mcp-main\mcp\serveur.mjs"
```

You should see `Added stdio MCP server chatgpt`.

**8. Check in Claude Code.** Close it, open it again, and type:

```text
/mcp
```

`chatgpt` should be listed as connected.

**9. Create an image.** Write to Claude:

```text
Ask ChatGPT to create an image of a red and white lighthouse at night.
```

Claude may ask for permission to use the tool: accept. It often takes more than a minute. Claude then gives you the path of the image.

</details>

To remove it, run `claude mcp remove -s user chatgpt`, then delete the folder.

## B. Online or on your phone

Claude Code runs on a temporary cloud machine. Images go to `images/` in your repository.

<details>
<summary><b>Online, step by step</b></summary>

<br>

**1. Allow sign-in by code in ChatGPT.** In ChatGPT, open **Settings**, then **Security**, and turn on device code login.

The switch should be on. On a work account, an admin has to allow it.

**2. Make your own copy.** On this GitHub page, select **Use this template**, then **Create a new repository**, and choose **Private**.

You should see a new repository under your own name. To use a repository you already have, follow [this section](#add-it-to-an-existing-repository) instead.

**3. Open Claude Code online.** In your browser, open [claude.ai/code](https://claude.ai/code) and select that repository, alone.

You should see its name near the message box. If it is not in the list, choose **Manage GitHub access** in that menu and allow it.

**4. Allow the two addresses.** Open the environment selector under the message box, then add or edit an environment. Under **Network access**, choose **Limited**, keep **Allow package managers** checked, and paste this in **Allowed domains**:

```text
auth.openai.com
chatgpt.com
```

Save. That environment should now be the selected one.

**5. Start a session.** Write:

```text
Connect ChatGPT, then ask it to create an image of a red and white lighthouse at night.
```

Claude should answer with a link and a code.

**6. Approve the code within 2 minutes.** Copy the code, open the link, sign in to your own ChatGPT account and paste the code.

OpenAI's page should confirm the sign-in. Never enter a code that your own session has not just shown you.

**7. Go back to Claude and write:**

```text
done
```

Claude creates the image and gives you its path in `images/`. It often takes more than a minute.

**8. See it on GitHub.** Write:

```text
Commit and push the image.
```

You can then open it from GitHub on your phone.

</details>

## Add it to an existing repository

1. Download the zip of this project: **Code**, then **Download ZIP**.
2. Open a Claude Code session on your repository, attach the zip and paste this:

   ```text
   Unzip the attached file and copy its contents to the root of this repository, hidden files included (.claude, .githooks, .gitignore, .mcp.json). Keep the execute permissions.
   Never overwrite an existing file. If CLAUDE.md, .mcp.json, .gitignore or .claude/settings.json already exist, merge the new content into them and keep everything that was there.
   Leave out README.md, LISEZMOI.md, assets/ and test/. Save LICENSE as mcp/LICENSE.
   If another file already exists, or if this repository already uses git hooks, stop and ask me.
   Show me the changes, then commit and push them.
   ```

3. Merge the change into your main branch if Claude worked on another one.
4. Follow steps 1, 3 and 4 of [Online, step by step](#b-online-or-on-your-phone), then start a **new** session. The tools load when a session starts.

## If it fails

| What you see | What to do |
| - | - |
| Codex not found | Install Codex again, then close and reopen the terminal **and** Claude Code |
| Not signed in, or API key | On a computer: `codex logout`, then `codex login`. Online: ask Claude for a new code |
| ChatGPT cannot be reached | Online: check the two allowed domains, then start a new session |
| The code fails or expires | Check that device code login is on, then ask Claude for a new code |
| Codex is not installed (online) | Keep **Allow package managers** checked, then ask Claude to run `bash scripts/install-codex.sh` |
| No `chatgpt` tools (online) | Start a new session with that repository alone |
| No image | Check that your ChatGPT plan is paid and that its limit is not reached |

## Limits

**Tested for real, in December 2026:**

- In a Claude Code cloud session: Codex installed, signed in by code, one image created.
- On a Mac: one question and one image.
- A second user added the files to their own repository from a zip and confirmed that it works.

**Not tried yet:**

- The **Use this template** button.
- A real Windows computer.
- This exact version with the real ChatGPT. The messages and tool names were translated to English after the tests above. Since then, it has been checked with automated tests and a fake Codex.

**Good to know:**

- **The code must be approved quickly.** Cloud machines pause after a few idle minutes. A pending code does not survive that, even if OpenAI accepted it.
- **Online, you will sign in again.** The login stays on the temporary machine. When that machine is recycled, you approve a new code.
- **Images use up your plan faster.** OpenAI says an image takes on average 3 to 5 times the allowance of a similar turn without one. The tool makes one image per request.
- **It can break.** It depends on Codex CLI options, on the ChatGPT device code login (beta) and on Claude's cloud environment. Any of them can change.

## Security and privacy

- Codex stores its login in `~/.codex/auth.json`, outside the repository. Treat that file like a password.
- The project settings block Claude's file tools from reading or editing it, and `CLAUDE.md` forbids touching it. That is a guardrail, not a sandbox: shell commands in the session run on the same machine.
- `.gitignore` and a pre-commit hook block login files and common token formats. Keep your copy private anyway.
- Your questions and reference images are sent to OpenAI, under your own account and its terms.
- Use your own account. Never share a login, a code or an account, and do not use this to get around usage limits. For scripts and CI, OpenAI [recommends an API key](https://learn.chatgpt.com/docs/auth).

## Run the tests

```sh
node test/test.mjs
```

Free, about a minute, on Mac or Linux. A fake Codex answers: ChatGPT is never called.

## Similar projects

- [Agent-Bridge](https://github.com/Dasannn/Agent-Bridge) also signs in to Codex, and to other agents, from a Claude Code cloud session. Choose it to delegate coding work to several agents. This project does less: questions and images.
- [codex-bridge](https://github.com/mokouliszt/codex-bridge-skill) is a skill for the Claude.ai chat apps, with a phone-based sign-in.
- If you just want images on your own computer, also look at [codex-image-in-cc](https://github.com/KingGyuSuh/codex-image-in-cc), [claude-skill-codex-imagegen](https://github.com/JunSeo99/claude-skill-codex-imagegen), [codex-imagegen-mcp](https://github.com/ShalomObongo/codex-imagegen-mcp) and [gptimage](https://github.com/Connected-Mate/gptimage).

## License

[MIT](LICENSE). ChatGPT, Codex and OpenAI are trademarks of OpenAI. Claude and Claude Code are trademarks of Anthropic. WhatsApp is a trademark of its owner.
