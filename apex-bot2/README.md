# TEOKY AI

Always-on personal AI assistant with Telegram as its primary interface.

> This branch is the clean rebuild track for TEOKY AI. The legacy Telegram auto-poster remains on `main`; no existing deployment or data is changed by this branch.

## Goals

- Telegram-first assistant interface.
- Persistent, inspectable long-term memory.
- Scheduled jobs and proactive check-ins.
- Tool-based work across GitHub and approved services.
- Cloud deployment with persistent storage mounted at `/data`.
- Secure-by-default access: allowlisted Telegram user IDs, no public admin UI, secrets only in environment variables.
- No paid model provider enabled by default.

## Architecture (initial)

1. **Gateway** — Telegram updates, identity checks, command routing.
2. **Agent runtime** — model adapter and bounded tool execution.
3. **Memory** — structured user/project memory stored under `/data`.
4. **Scheduler** — durable scheduled jobs and event-driven checks.
5. **Integrations** — explicit, permission-scoped adapters (GitHub first).
6. **Operations** — health checks, structured logs, backup/restore.

## Configuration

Copy `.env.example` to a local environment file or configure variables in the cloud host. Never commit real tokens or API keys.

Required for Telegram:
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_ALLOWED_USER_IDS`

Model configuration is intentionally left unset until a no-cost option is verified and approved.

## Development status

This branch is the foundation and design track. Deployment is not configured. Do not deploy the legacy `main` branch as TEOKY AI.

## Security principles

- Reject messages from users not on the allowlist.
- Never expose the control plane or setup wizard publicly.
- Require confirmation for destructive or external side-effect actions.
- Redact secrets from logs.
- Keep persistent state in `/data`, not in the container filesystem.
- Treat inbound messages and fetched content as untrusted input.
