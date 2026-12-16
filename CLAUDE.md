# ChatGPT through Codex

This repository gives you a `chatgpt` MCP server. It talks to the **user's own** ChatGPT account through Codex, OpenAI's official CLI. The tools answer in English; always reply in the user's language.

| Tool | Use |
| - | - |
| `status` | Free check: is Codex installed and signed in? Also waits for a pending sign-in |
| `sign_in` | Starts the sign-in and returns a link and a one-time code |
| `ask` | Asks ChatGPT a question |
| `create_image` | Creates one image, saved in `images/` |
| `get_result` | Fetches a request announced as "In progress" |

## If Codex is not signed in

1. Call `sign_in`.
2. **Write a message with the link and the code**, each on its own line, ask the user to approve it **right away, within 2 minutes**, then write "done", and **end your turn**. Call no other tool first: tool results are collapsed and a permission prompt can hide the code. The user is probably on a phone: they open the link, sign in to their own ChatGPT account and type the code.
3. When they answer, call `status`. If it still says "WAITING", show the link and code again and end your turn. If the code has expired or was lost, start over: the cloud machine restarts after a few idle minutes, and a pending code does not survive that, even if OpenAI accepted it.
4. Once it says "SIGNED IN", go on with the original request without being asked again.

If a tool says ChatGPT cannot be reached, tell the user to allow `auth.openai.com` and `chatgpt.com` in the cloud environment (see README), then start a new session. Do not look for another route.

## Rules

- Never read, print, copy, move or commit `~/.codex/auth.json` or any token, and never bypass the commit guard (`--no-verify`). The sign-in lives only in this machine. If the machine is recycled, a new code is needed: say so, and do not try to preserve the session.
- Only on request, one image at a time, never in a loop: everything counts against the user's ChatGPT allowance.
- To use a picture the user attached as a reference, copy it into `images/` first.
- After creating an image, give its path and offer to commit and push it, so the user can open it on GitHub from their phone.
