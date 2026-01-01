# Notus

A Telegram bot that manages a persistent note file using an AI agent. Send text or voice messages to query or update your notes.

## How It Works

1. Receive text or voice message from authorized Telegram user
2. Voice messages are converted to text via Cartesia STT
3. AI agent (opencode) decides whether to query or update the note
4. If intent is unclear, agent asks a clarifying question
5. Backups are created before any modifications

## Requirements

- [Bun](https://bun.sh)
- [ffmpeg](https://ffmpeg.org) (for voice message conversion)
- [opencode](https://github.com/sst/opencode) (AI agent)

## Environment Variables

### Required

| Variable | Description |
|----------|-------------|
| `TELEGRAM_BOT_TOKEN` | Telegram bot token from [@BotFather](https://t.me/botfather) |
| `OWNER_TELEGRAM_ID` | Your Telegram user ID (only this user can interact) |
| `CARTESIA_API_KEY` | API key from [Cartesia](https://cartesia.ai) for speech-to-text |

### Optional

| Variable | Default | Description |
|----------|---------|-------------|
| `NOTE_PATH` | `/data/note.md` | Path to the note file |
| `BACKUP_DIR` | `/data/backups` | Directory for note backups |
| `JOB_DIR` | `/data/jobs` | Directory for job artifacts (voice files, agent runs) |
| `STATE_FILE` | `/data/state.json` | File for persisting clarification state |
| `OPENCODE_BIN` | `opencode` | Path to opencode binary |
| `OPENCODE_MODEL` | `kimi-k2` | Model to use with opencode |
| `OPENCODE_TIMEOUT` | `120000` | Timeout for agent runs (ms) |
| `FFMPEG_BIN` | `ffmpeg` | Path to ffmpeg binary |
| `FFMPEG_TIMEOUT` | `30000` | Timeout for voice conversion (ms) |
| `CARTESIA_STT_MODEL` | `ink-whisper` | Cartesia STT model |

## Usage

```bash
# Install dependencies
bun install

# Run the bot
bun run src/index.ts
```

## Data Directory Structure

```
/data/
├── note.md          # Your persistent note file
├── state.json       # Clarification state persistence
├── backups/         # Timestamped note backups
└── jobs/            # Voice files and agent artifacts
```
