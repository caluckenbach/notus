import { type AgentResult, runAgent } from "./agent/runner"
import { convertVoiceToWav } from "./audio/convert"
import { loadConfig } from "./config"
import { logger } from "./logger"
import { createBackup, ensureNoteExists } from "./note"
import {
	clearPendingClarification,
	getPendingClarification,
	initClarifyState,
	setPendingClarification,
} from "./state/clarify"
import { transcribeAudio } from "./stt/cartesia"
import { createBot, downloadVoiceFile } from "./telegram/bot"

async function main() {
	logger.info("Starting Notus bot")

	const config = loadConfig()
	logger.info({ model: config.opencodeModel }, "Configuration loaded")

	// Ensure note file exists
	await ensureNoteExists(config.notePath)

	// Initialize clarification state
	await initClarifyState(config.stateFile)

	// Process a message through the agent
	async function processMessage(text: string, updateId: number): Promise<string> {
		const input = text
		let clarificationContext: string | undefined

		// Check if we're awaiting clarification
		const pending = getPendingClarification()
		if (pending) {
			clarificationContext = pending.originalInput
			await clearPendingClarification()
		}

		// Create backup before running agent (it might modify the note)
		await createBackup(config.notePath, config.backupDir)

		// Run the agent
		const result: AgentResult = await runAgent({
			input,
			clarificationContext,
			updateId,
			config,
		})

		if (result.type === "question") {
			await setPendingClarification(clarificationContext ?? text, result.text)
			return result.text
		}

		return result.text
	}

	// Create bot with handlers
	const bot = createBot(config, {
		onText: async (_userId, text, updateId) => {
			return processMessage(text, updateId)
		},

		onVoice: async (_userId, fileId, updateId) => {
			// Download voice file
			const voiceBuffer = await downloadVoiceFile(bot, fileId)

			// Convert to WAV
			const wavPath = await convertVoiceToWav(voiceBuffer, updateId, {
				ffmpegBin: config.ffmpegBin,
				jobDir: config.jobDir,
				timeout: config.ffmpegTimeout,
			})

			// Transcribe
			const transcript = await transcribeAudio(wavPath, {
				apiKey: config.cartesiaApiKey,
				model: config.cartesiaSttModel,
			})

			if (!transcript) {
				return "I couldn't transcribe your voice message. Please try again or send a text message."
			}

			logger.info({ transcript }, "Voice transcribed")

			// Process as text
			return processMessage(transcript, updateId)
		},
	})

	// Start bot with long polling
	logger.info("Starting long polling")
	await bot.start({
		onStart: (info) => {
			logger.info({ username: info.username }, "Bot started")
		},
	})
}

main().catch((err) => {
	logger.fatal({ err }, "Fatal error")
	process.exit(1)
})
