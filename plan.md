# Notus v1 — Build Plan (TypeScript + Bun + opencode headless)

## Goals
- Telegram bot that works 1:1 (single-user in v1; clean path to multi-user later).
- Accepts **text** and **voice memos** as input.
- Voice memos are transcribed using **Cartesia STT** and then processed like text.
- Bot decides **read vs write** automatically (no explicit commands in v1).
- Writes are **auto-applied** to a single Markdown note file on disk: `/data/note.md`.
- If truly uncertain, ask **exactly one** clarifying question, then proceed.
- Default behavior is **additive** (append). Deletion only when user explicitly requests and the target is unambiguous.
- Query responses are **answer-only** (no excerpts in Telegram message).

## Non-goals (v1)
- No TTS replies.
- No payments/subscriptions yet.
- No web UI.
- No group chats.

## Key Decisions
- Runtime: **Bun** (TypeScript).
- Lint/format: **Biome**.
- Schema validation: **Zod** (for config + internal state; we are not requiring the agent to emit JSON).
- Telegram library: `grammy`.
- Agent: **opencode headless with tool access**, allowed to edit `/data/note.md`.
- Default model in opencode: **Kimi K2**.
- Deployment: single Docker container on a VPS, **long polling**.
- STT: **Cartesia STT** (docs: https://docs.cartesia.ai/build-with-cartesia/stt-models)

## Architecture Overview
Single Bun service inside one container:

- `Telegram Adapter`
  - Receives message updates via long polling.
  - Downloads voice notes (OGG/OPUS) to a temp/job dir.
- `Audio Pipeline`
  - Converts Telegram voice to Cartesia-supported format via `ffmpeg`.
- `STT Adapter`
  - Calls Cartesia STT, returns transcript text.
- `State Manager (lightweight)`
  - Tracks whether we are awaiting the answer to the single clarification question.
  - v1: in-memory with optional persistence to `/data/state.json`.
- `Note Store`
  - Single file: `/data/note.md`.
  - Backup before modifications: `/data/backups/note.md.<timestamp>.bak`.
- `Agent Runner`
  - Prepares a job context for opencode.
  - Runs opencode headless; opencode edits `/data/note.md` directly.
  - Reads a reply file for what to send back to Telegram.

## File-based Protocol Between Bot and opencode (no JSON)
Each run uses a job directory, e.g. `/data/jobs/<timestamp>-<updateId>/` containing:

- `input.md` — the user’s latest message/transcript and any clarification context
- `instructions.md` — hard rules for behavior
- `reply.txt` — opencode must write the Telegram reply here

**Contract:**
- opencode may read/write inside the job dir and may modify `/data/note.md`.
- opencode must always write `reply.txt` with one of:
  - `ANSWER: <text>`
  - `QUESTION: <text>` (ask exactly one clarification question)

The bot parses the prefix:
- If `QUESTION:` → send the question, set `awaitingClarification=true`, store `originalInput`.
- If `ANSWER:` → send answer, clear pending clarification state.

## Agent Instructions (`instructions.md` template)
Hard constraints (keep these strict; they protect the note):

- Decide whether the user intends to **query** the note or **update** the note.
- If uncertain, write exactly one question to `reply.txt` prefixed with `QUESTION:` and stop.
- If updating:
  - Default to **append-only** changes to `/data/note.md`.
  - Do not rewrite the whole note for “cleanup”.
  - Do not reorganize large sections unless explicitly asked.
  - Deletion is allowed only if the user explicitly requested deletion/removal and the target is unambiguous.
  - Prefer small localized edits over large reorganizations.
- If querying:
  - Do not modify `/data/note.md`.
  - Answer succinctly based only on `/data/note.md`.
- Always write the final response to `reply.txt` prefixed with `ANSWER:`.

## Note Format Strategy (dynamic one-file, but safer edits)
You want “one dynamic file” (no fixed sections). To keep partial edits safe without forcing a rigid outline, use a **lightweight entry structure**:

- Append new entries with a timestamp heading, e.g.:
  - `### 2026-01-01 12:34`
  - `- …`

This gives stable anchors for future edits (“edit the entry from today about X”) while staying fully dynamic.

## Telegram Behavior (no commands)
- Text message:
  - If `awaitingClarification` → treat as the answer, rerun opencode once with (originalInput + clarificationAnswer).
  - Else → run opencode normally.
- Voice message:
  - Download voice → `ffmpeg` convert → Cartesia STT transcript.
  - Then same flow as text.
- Access control:
  - v1: allowlist a single `OWNER_TELEGRAM_ID` via env var; ignore others.

## Paths
- `/data/note.md` (persistent, mounted Docker volume)
- `/data/backups/` (persistent)
- `/data/jobs/` (persistent or ephemeral; can rotate/cleanup)
- Optional: `/data/state.json` (pending clarification persistence)
- Temp audio conversion files inside job dir

## Configuration (env vars)
- `TELEGRAM_BOT_TOKEN=...`
- `OWNER_TELEGRAM_ID=...`
- `NOTE_PATH=/data/note.md`
- `BACKUP_DIR=/data/backups`
- `JOB_DIR=/data/jobs`
- `OPENCODE_BIN=opencode` (path in container)
- `OPENCODE_MODEL=kimi-k2` (exact string depends on opencode)
- `FFMPEG_BIN=ffmpeg`

Cartesia STT:
- `CARTESIA_API_KEY=...`
- `CARTESIA_STT_MODEL=...` (choose from Cartesia STT docs)

## Dependencies
Runtime:
- `grammy`
- `zod`

Optional:
- `pino` (logging)

Tooling:
- `@biomejs/biome`

## Project Structure (suggested)
- `src/`
  - `index.ts` — main entry
  - `config.ts` — env parsing via Zod
  - `logger.ts`
  - `telegram/`
    - `bot.ts` — grammy setup, handlers
  - `audio/`
    - `convert.ts` — ffmpeg wrapper
  - `stt/`
    - `cartesia.ts` — Cartesia STT client
  - `agent/`
    - `runner.ts` — create job dir, write input/instructions, run opencode, read reply
    - `instructions.ts` — `instructions.md` template builder
  - `note/`
    - `backup.ts` — backup helper
    - `ensure.ts` — ensure note file exists
  - `state/`
    - `clarify.ts` — pending clarification state (memory + optional file)

## Docker Plan
- Base: a Bun-compatible image.
- Install `ffmpeg`.
- Install/copy `opencode` binary.
- Mount a Docker volume to `/data`.
- Run the bot with long polling (no inbound HTTP required).

## Implementation Steps (Claude Code checklist)
1) Bootstrap Bun project + Biome
   - Initialize Bun project
   - Add Biome config + scripts: `lint`, `format`, `check`
2) Implement config loader with Zod (`src/config.ts`)
3) Implement Telegram bot skeleton (`src/telegram/bot.ts`)
   - Long polling
   - Allowlist `OWNER_TELEGRAM_ID`
   - Handle text messages; reply basic placeholder
4) Implement note store + backup (`src/note/*.ts`)
   - Ensure `/data/note.md` exists
   - Before any agent run that may write, create timestamped backup
5) Implement voice download + ffmpeg conversion (`src/audio/convert.ts`)
   - Download Telegram voice file
   - Convert to Cartesia STT supported format per docs
6) Implement Cartesia STT (`src/stt/cartesia.ts`)
   - Call Cartesia STT model endpoint
   - Return transcript text
7) Implement clarification state (`src/state/clarify.ts`)
   - Store `pendingOriginalInput`, `pendingQuestion`
   - Optional persistence to `/data/state.json`
8) Implement opencode agent runner (`src/agent/runner.ts`)
   - Create job dir
   - Write `input.md`
   - Write `instructions.md`
   - Run opencode headless with CWD = job dir
   - Read `reply.txt` and parse `QUESTION:` / `ANSWER:`
9) Wire end-to-end pipeline
   - text → runner → Telegram reply
   - voice → STT → runner → Telegram reply
10) Hardening
   - Timeouts for ffmpeg and opencode
   - If `reply.txt` missing/invalid, send safe error to Telegram
   - Optional cleanup/rotation for old `/data/jobs`

## Acceptance Criteria (v1)
- Sending a Telegram text update results in:
  - opencode either answering (read) or editing `/data/note.md` (write)
  - and a Telegram reply produced from `reply.txt`.
- Sending a Telegram voice memo results in:
  - successful transcription via Cartesia STT
  - then the same behavior as text.
- When ambiguous, bot asks exactly one question and proceeds on the next message.
- Bot ignores non-owner users.
- Backups exist for any write action.

## Later: Multi-user + Subscriptions (do not build in v1)
- Add SQLite tables:
  - `users(telegram_id, note_path, model_preference, plan_status, created_at)`
  - `pending(telegram_id, original_input, asked_question, created_at)`
- Add onboarding (auto-create note per user).
- Add Stripe billing and enforce quotas (STT minutes/day, agent calls/month).
- Add Telegram command to set model (later feature).
