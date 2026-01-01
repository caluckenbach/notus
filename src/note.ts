import { copyFile, mkdir, stat, writeFile } from "node:fs/promises"
import { basename, dirname, join } from "node:path"
import { logger } from "./logger"

export async function ensureNoteExists(notePath: string): Promise<void> {
	try {
		await stat(notePath)
	} catch {
		logger.info({ notePath }, "Creating new note file")
		await mkdir(dirname(notePath), { recursive: true })
		await writeFile(notePath, "# Notes\n\n", "utf-8")
	}
}

export async function createBackup(notePath: string, backupDir: string): Promise<string> {
	await mkdir(backupDir, { recursive: true })

	const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
	const backupName = `${basename(notePath)}.${timestamp}.bak`
	const backupPath = join(backupDir, backupName)

	await copyFile(notePath, backupPath)
	logger.info({ backupPath }, "Created backup")

	return backupPath
}
