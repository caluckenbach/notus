import { readFile, writeFile } from "node:fs/promises"
import { logger } from "../logger"

export interface PendingClarification {
	originalInput: string
	question: string
	timestamp: number
}

export class ClarificationState {
	private pending: PendingClarification | null = null
	private stateFile: string

	constructor(stateFile: string) {
		this.stateFile = stateFile
	}

	async load(): Promise<void> {
		try {
			const data = await readFile(this.stateFile, "utf-8")
			const parsed = JSON.parse(data)
			if (parsed.pending) {
				this.pending = parsed.pending
				logger.info("Loaded pending clarification from disk")
			}
		} catch {
			// No state file or invalid, start fresh
		}
	}

	async save(): Promise<void> {
		const data = JSON.stringify({ pending: this.pending }, null, 2)
		await writeFile(this.stateFile, data, "utf-8")
	}

	isPending(): boolean {
		return this.pending !== null
	}

	getPending(): PendingClarification | null {
		return this.pending
	}

	async setPending(originalInput: string, question: string): Promise<void> {
		this.pending = {
			originalInput,
			question,
			timestamp: Date.now(),
		}
		await this.save()
		logger.info({ question }, "Set pending clarification")
	}

	async clear(): Promise<void> {
		this.pending = null
		await this.save()
		logger.info("Cleared pending clarification")
	}
}
