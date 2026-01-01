import { spawn } from "node:child_process"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import type { Config } from "../config"
import { logger } from "../logger"
import { buildInstructions } from "./instructions"

export interface AgentResult {
	type: "answer" | "question"
	text: string
}

export interface RunAgentOptions {
	input: string
	clarificationContext?: string
	updateId: number
	config: Config
}

export async function runAgent(options: RunAgentOptions): Promise<AgentResult> {
	const { input, clarificationContext, updateId, config } = options

	// Create job directory
	const jobPath = join(config.jobDir, `${Date.now()}-${updateId}`)
	await mkdir(jobPath, { recursive: true })

	// Build input content
	let inputContent = `# User Message\n\n${input}`
	if (clarificationContext) {
		inputContent = `# Original Request\n\n${clarificationContext}\n\n# User's Clarification\n\n${input}`
	}

	// Write job files
	const inputPath = join(jobPath, "input.md")
	const instructionsPath = join(jobPath, "instructions.md")
	const replyPath = join(jobPath, "reply.txt")

	await writeFile(inputPath, inputContent, "utf-8")
	await writeFile(instructionsPath, buildInstructions(config.notePath), "utf-8")

	logger.info({ jobPath, updateId }, "Running opencode agent")

	// Build the prompt for opencode
	const prompt = `Read the instructions in instructions.md and the user's input in input.md.
Follow the instructions to either query or update the note at ${config.notePath}.
Write your response to reply.txt following the exact format specified in the instructions.`

	// Run opencode headless
	await new Promise<void>((resolve, reject) => {
		const proc = spawn(
			config.opencodeBin,
			["--headless", "--model", config.opencodeModel, prompt],
			{
				cwd: jobPath,
				timeout: config.opencodeTimeout,
				env: { ...process.env },
			},
		)

		let stderr = ""
		proc.stderr.on("data", (chunk) => {
			stderr += chunk.toString()
		})

		proc.stdout.on("data", (chunk) => {
			logger.debug({ output: chunk.toString() }, "opencode stdout")
		})

		proc.on("close", (code) => {
			if (code === 0) {
				resolve()
			} else {
				reject(new Error(`opencode exited with code ${code}: ${stderr}`))
			}
		})

		proc.on("error", (err) => {
			reject(err)
		})
	})

	// Read and parse reply
	let replyContent: string
	try {
		replyContent = await readFile(replyPath, "utf-8")
	} catch {
		throw new Error("Agent did not produce reply.txt")
	}

	const trimmed = replyContent.trim()

	if (trimmed.startsWith("QUESTION:")) {
		return {
			type: "question",
			text: trimmed.slice("QUESTION:".length).trim(),
		}
	}

	if (trimmed.startsWith("ANSWER:")) {
		return {
			type: "answer",
			text: trimmed.slice("ANSWER:".length).trim(),
		}
	}

	// Fallback: treat as answer if no prefix
	logger.warn({ reply: trimmed }, "Reply missing QUESTION:/ANSWER: prefix, treating as answer")
	return {
		type: "answer",
		text: trimmed,
	}
}
