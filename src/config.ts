import { z } from "zod/v4"

const configSchema = z.object({
	telegramBotToken: z.string().min(1),
	ownerTelegramId: z.coerce.number().int().positive(),
	notePath: z.string().default("/data/note.md"),
	backupDir: z.string().default("/data/backups"),
	jobDir: z.string().default("/data/jobs"),
	stateFile: z.string().default("/data/state.json"),
	opencodeBin: z.string().default("opencode"),
	opencodeModel: z.string().default("kimi-k2"),
	ffmpegBin: z.string().default("ffmpeg"),
	cartesiaApiKey: z.string().min(1),
	cartesiaSttModel: z.string().default("ink-whisper"),
	opencodeTimeout: z.coerce.number().int().positive().default(120_000),
	ffmpegTimeout: z.coerce.number().int().positive().default(30_000),
})

export type Config = z.infer<typeof configSchema>

export function loadConfig(): Config {
	const result = configSchema.safeParse({
		telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
		ownerTelegramId: process.env.OWNER_TELEGRAM_ID,
		notePath: process.env.NOTE_PATH,
		backupDir: process.env.BACKUP_DIR,
		jobDir: process.env.JOB_DIR,
		stateFile: process.env.STATE_FILE,
		opencodeBin: process.env.OPENCODE_BIN,
		opencodeModel: process.env.OPENCODE_MODEL,
		ffmpegBin: process.env.FFMPEG_BIN,
		cartesiaApiKey: process.env.CARTESIA_API_KEY,
		cartesiaSttModel: process.env.CARTESIA_STT_MODEL,
		opencodeTimeout: process.env.OPENCODE_TIMEOUT,
		ffmpegTimeout: process.env.FFMPEG_TIMEOUT,
	})

	if (!result.success) {
		const issues = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")
		throw new Error(`Invalid configuration:\n${issues}`)
	}

	return result.data
}
