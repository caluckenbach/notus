import { Bot } from "grammy"
import type { Config } from "../config"
import { logger } from "../logger"

export type MessageHandler = (userId: number, text: string, updateId: number) => Promise<string>
export type VoiceHandler = (userId: number, fileId: string, updateId: number) => Promise<string>

export function createBot(
	config: Config,
	handlers: {
		onText: MessageHandler
		onVoice: VoiceHandler
	},
): Bot {
	const bot = new Bot(config.telegramBotToken)
	const ownerId = config.ownerTelegramId

	bot.on("message:text", async (ctx) => {
		const userId = ctx.from?.id
		if (userId !== ownerId) {
			logger.warn({ userId }, "Ignoring message from non-owner")
			return
		}

		const text = ctx.message.text
		const updateId = ctx.update.update_id

		logger.info({ updateId, textLength: text.length }, "Received text message")

		try {
			const reply = await handlers.onText(userId, text, updateId)
			await ctx.reply(reply)
		} catch (err) {
			logger.error({ err, updateId }, "Error handling text message")
			await ctx.reply("Something went wrong processing your message.")
		}
	})

	bot.on("message:voice", async (ctx) => {
		const userId = ctx.from?.id
		if (userId !== ownerId) {
			logger.warn({ userId }, "Ignoring voice from non-owner")
			return
		}

		const fileId = ctx.message.voice.file_id
		const updateId = ctx.update.update_id

		logger.info({ updateId }, "Received voice message")

		try {
			const reply = await handlers.onVoice(userId, fileId, updateId)
			await ctx.reply(reply)
		} catch (err) {
			logger.error({ err, updateId }, "Error handling voice message")
			await ctx.reply("Something went wrong processing your voice message.")
		}
	})

	bot.catch((err) => {
		logger.error({ err: err.error }, "Unhandled bot error")
	})

	return bot
}

export async function downloadVoiceFile(bot: Bot, fileId: string): Promise<Buffer> {
	const file = await bot.api.getFile(fileId)
	const filePath = file.file_path
	if (!filePath) {
		throw new Error("No file path returned from Telegram")
	}

	const url = `https://api.telegram.org/file/bot${bot.token}/${filePath}`
	const response = await fetch(url)
	if (!response.ok) {
		throw new Error(`Failed to download voice file: ${response.status}`)
	}

	return Buffer.from(await response.arrayBuffer())
}
