#!/bin/bash
# Runs at session start. Never fails the session: what it prints is read by Claude.
# To update Codex, change this version (https://www.npmjs.com/package/@openai/codex).
VERSION=0.178.0

cd "${CLAUDE_PROJECT_DIR:-$(dirname "$0")/..}" || exit 0

# 1. Commit guard: refuse login files and tokens (see .githooks/pre-commit).
if git rev-parse --git-dir >/dev/null 2>&1; then
  current=$(git config --get core.hooksPath)
  if [ -z "$current" ] || [ "$current" = ".githooks" ]; then
    git config core.hooksPath .githooks
    [ -x .githooks/pre-commit ] || chmod +x .githooks/pre-commit
  else
    echo "Warning: core.hooksPath is already set to $current, so the commit guard in .githooks is NOT active."
  fi
fi

# 2. Codex: only in Claude Code cloud sessions. On your own computer, install it yourself.
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
codex="$HOME/.local/bin/codex"
if [ "$("$codex" --version 2>/dev/null)" != "codex-cli $VERSION" ]; then
  if ! npm install -g --prefix "$HOME/.local" --no-audit --no-fund --loglevel=error "@openai/codex@$VERSION" >&2; then
    echo "Codex could not be installed. Check that the environment's network access allows package managers, then run: bash scripts/install-codex.sh"
    exit 0
  fi
fi
echo "Codex $VERSION is ready. Before using ChatGPT, call the chatgpt tool 'status' to check the user's sign-in."
exit 0
