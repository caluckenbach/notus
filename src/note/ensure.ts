import { mkdir, stat, writeFile } from "node:fs/promises"
import { dirname } from "node:path"
import { logger } from "../logger"

export async function ensureNoteExists(notePath: string): Promise<void> {
	try {
		await stat(notePath)
	} catch {
		logger.info({ notePath }, "Creating new note file")
		await mkdir(dirname(notePath), { recursive: true })
		await writeFile(notePath, "# Notes\n\n", "utf-8")
	}
}
