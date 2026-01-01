import { readFile, writeFile } from "node:fs/promises"
import { logger } from "../logger"

export interface PendingClarification {
	originalInput: string
	question: string
	timestamp: number
}

let pending: PendingClarification | null = null
let stateFile: string

export async function initClarifyState(file: string): Promise<void> {
	stateFile = file
	try {
		const data = await readFile(stateFile, "utf-8")
		const parsed = JSON.parse(data)
		if (parsed.pending) {
			pending = parsed.pending
			logger.info("Loaded pending clarification from disk")
		}
	} catch {
		// No state file or invalid, start fresh
	}
}

export function getPendingClarification(): PendingClarification | null {
	return pending
}

export async function setPendingClarification(originalInput: string, question: string): Promise<void> {
	pending = { originalInput, question, timestamp: Date.now() }
	await writeFile(stateFile, JSON.stringify({ pending }, null, 2), "utf-8")
	logger.info({ question }, "Set pending clarification")
}

export async function clearPendingClarification(): Promise<void> {
	pending = null
	await writeFile(stateFile, JSON.stringify({ pending: null }, null, 2), "utf-8")
	logger.info("Cleared pending clarification")
}
