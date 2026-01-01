import { copyFile, mkdir } from "node:fs/promises"
import { basename, join } from "node:path"
import { logger } from "../logger"

export async function createBackup(notePath: string, backupDir: string): Promise<string> {
	await mkdir(backupDir, { recursive: true })

	const timestamp = new Date().toISOString().replace(/[:.]/g, "-")
	const backupName = `${basename(notePath)}.${timestamp}.bak`
	const backupPath = join(backupDir, backupName)

	await copyFile(notePath, backupPath)
	logger.info({ backupPath }, "Created backup")

	return backupPath
}
