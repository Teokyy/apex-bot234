# TEOKY AI

Cloud-first personal AI assistant. Telegram is the primary interface.

This is a clean rebuild on branch `teoky-ai`. The legacy project remains untouched on `main`.

## Current scope
- Telegram bot protected by a numeric user allowlist.
- Persistent long-term memory and per-chat conversation history under `/data`.
- One-time reminders with persistent scheduling and Telegram delivery; failed deliveries are marked and are not retried indefinitely.
- OpenAI-compatible chat-completions adapter with function calling.
- Built-in tools for saving/searching memory, creating/listing/cancelling reminders, and tracking ongoing projects with goals, statuses, priorities, and next actions.
- Health endpoint for cloud hosting.
- No model provider or paid API is enabled by default.

## Requirements
- Node.js 22+
- Telegram bot token
- Telegram numeric user ID allowlist
- Optional OpenAI-compatible model endpoint and key

## Environment
See `.env.example`. Never commit real secrets.

## Run
```bash
npm install
npm run dev
```

Production:
```bash
npm run build
npm start
```

Persistent data is stored in `DATA_DIR` (default `/data`). Mount a persistent volume at this path before deployment.

## Commands
- `/start` — assistant entry point
- `/help` — commands and capabilities
- `/remember <text>` — save a memory
- `/memories` — list saved memories
- `/search <words>` — search saved memories
- `/status` — show assistant health and configuration
- `/work` — list ongoing projects and next actions
- `/browser` — list cloud browser jobs
- `/inspect <https-url>` — queue a read-only public webpage inspection; requires `/approve <id>`
- `/computer` — list computer-use requests
- `/approve <id>` / `/deny <id>` — approve or reject a computer-use request
- `/forget <id>` — delete one memory
- `/remind <minutes> <text>` — create a reminder
- `/tasks` — list pending reminders in this chat
- `/cancel <id>` — cancel a reminder
- `/reset` — clear this chat's short-term conversation history (does not delete long-term memory)

## Security
- Only IDs in `TELEGRAM_ALLOWED_USER_IDS` can use the bot.
- The bot only responds in private chats; group chats are ignored.
- The HTTP server exposes only `/health`.
- Computer-use requests are queued and require explicit approval; a graphical desktop executor is not connected yet.
- Approved browser jobs run in an isolated headless Chromium instance and only inspect public pages (no form submissions or clicks). Private-network destinations are blocked. This is a read-only browser, not a general computer-use executor.
- Model tools are an explicit allowlist; there is no shell, arbitrary URL fetch, or filesystem tool.
- Memory and conversation data are stored on the persistent volume.
- Do not expose the Telegram token or model key in GitHub or chat.

## Model setup
Set `MODEL_BASE_URL`, `MODEL_API_KEY`, and `MODEL_NAME` only after choosing a provider that supports OpenAI-compatible chat completions and function calling. The bot boots without a model, but natural-language conversation and tool use require one. No paid provider is configured by default.
