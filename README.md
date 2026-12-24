# TEOKY AI

Cloud-first personal AI assistant. Telegram is the primary interface.

This is a clean rebuild on branch `teoky-ai`. The legacy project remains untouched on `main`.

## Current scope
- Telegram bot with strict user allowlist.
- Persistent JSON memory and scheduled reminders under `/data`.
- Provider-agnostic OpenAI-compatible model adapter; no provider or paid API is enabled by default.
- Health endpoint for cloud hosting.
- Safe tool execution: tools are explicit and side effects require confirmation.

## Requirements
- Node.js 22+
- Telegram bot token
- Telegram numeric user ID allowlist
- Optional OpenAI-compatible model endpoint and key (not required to boot)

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

Persistent data is stored in `DATA_DIR` (default `/data`).

## Commands
- `/start` — assistant entry point
- `/help` — commands and capabilities
- `/remember <text>` — save a memory
- `/memories` — list saved memories
- `/forget <id>` — delete one memory
- `/remind <minutes> <text>` — create a reminder
- `/tasks` — list pending reminders
- `/cancel <id>` — cancel a reminder

## Security
- Only IDs in `TELEGRAM_ALLOWED_USER_IDS` can use the bot.
- The HTTP server exposes only `/health`.
- Model tools are not automatically granted shell or filesystem access.
- Reminder and memory content is treated as untrusted data.
- The app never logs tokens or model keys.

## Model setup
Set `MODEL_BASE_URL`, `MODEL_API_KEY`, and `MODEL_NAME` only after choosing a provider. The bot remains useful for memory and reminders without a model configured.
