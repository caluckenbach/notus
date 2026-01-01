import { spawn } from "node:child_process"
import { mkdir, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { logger } from "../logger"

export interface ConvertOptions {
	ffmpegBin: string
	jobDir: string
	timeout: number
}

export async function convertVoiceToWav(
	voiceBuffer: Buffer,
	updateId: number,
	options: ConvertOptions,
): Promise<string> {
	const jobPath = join(options.jobDir, `${Date.now()}-${updateId}`)
	await mkdir(jobPath, { recursive: true })

	const inputPath = join(jobPath, "voice.ogg")
	const outputPath = join(jobPath, "voice.wav")

	await writeFile(inputPath, voiceBuffer)

	logger.info({ jobPath }, "Converting voice to WAV")

	await new Promise<void>((resolve, reject) => {
		const proc = spawn(
			options.ffmpegBin,
			["-i", inputPath, "-ar", "16000", "-ac", "1", "-f", "wav", outputPath],
			{ timeout: options.timeout },
		)

		let stderr = ""
		proc.stderr.on("data", (chunk) => {
			stderr += chunk.toString()
		})

		proc.on("close", (code) => {
			if (code === 0) {
				resolve()
			} else {
				reject(new Error(`ffmpeg exited with code ${code}: ${stderr}`))
			}
		})

		proc.on("error", (err) => {
			reject(err)
		})
	})

	logger.info({ outputPath }, "Voice converted to WAV")
	return outputPath
}

export function getJobDirFromWavPath(wavPath: string): string {
	return join(wavPath, "..")
}
