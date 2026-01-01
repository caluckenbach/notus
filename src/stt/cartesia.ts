import { readFile } from "node:fs/promises"
import { logger } from "../logger"

export interface CartesiaConfig {
	apiKey: string
	model: string
}

export async function transcribeAudio(wavPath: string, config: CartesiaConfig): Promise<string> {
	const audioBuffer = await readFile(wavPath)

	const wsUrl = new URL("wss://api.cartesia.ai/stt/websocket")
	wsUrl.searchParams.set("api_key", config.apiKey)
	wsUrl.searchParams.set("model", config.model)
	wsUrl.searchParams.set("language", "en")
	wsUrl.searchParams.set("encoding", "pcm_s16le")
	wsUrl.searchParams.set("sample_rate", "16000")

	logger.info({ model: config.model }, "Starting STT transcription")

	return new Promise((resolve, reject) => {
		const ws = new WebSocket(wsUrl.toString())
		let transcript = ""
		let resolved = false

		const cleanup = () => {
			if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
				ws.close()
			}
		}

		const timeout = setTimeout(() => {
			if (!resolved) {
				resolved = true
				cleanup()
				reject(new Error("STT transcription timed out"))
			}
		}, 60_000)

		ws.onopen = () => {
			// Skip WAV header (44 bytes) and send raw PCM
			const pcmData = audioBuffer.subarray(44)

			// Send in chunks of ~100ms at 16kHz mono 16-bit = 3200 bytes
			const chunkSize = 3200
			for (let i = 0; i < pcmData.length; i += chunkSize) {
				const chunk = pcmData.subarray(i, Math.min(i + chunkSize, pcmData.length))
				ws.send(chunk)
			}

			// Signal end of audio
			ws.send("finalize")
		}

		ws.onmessage = (event) => {
			try {
				const data = JSON.parse(event.data as string)

				if (data.type === "transcript" && data.is_final) {
					transcript += (transcript ? " " : "") + data.text
				} else if (data.type === "flush_done") {
					ws.send("done")
				} else if (data.type === "done") {
					if (!resolved) {
						resolved = true
						clearTimeout(timeout)
						cleanup()
						logger.info({ transcriptLength: transcript.length }, "STT transcription complete")
						resolve(transcript.trim())
					}
				} else if (data.type === "error") {
					if (!resolved) {
						resolved = true
						clearTimeout(timeout)
						cleanup()
						reject(new Error(`STT error: ${data.error}`))
					}
				}
			} catch {
				// Ignore non-JSON messages
			}
		}

		ws.onerror = (err) => {
			if (!resolved) {
				resolved = true
				clearTimeout(timeout)
				cleanup()
				reject(new Error(`WebSocket error: ${err}`))
			}
		}

		ws.onclose = () => {
			if (!resolved) {
				resolved = true
				clearTimeout(timeout)
				// If we have a transcript, return it; otherwise error
				if (transcript) {
					resolve(transcript.trim())
				} else {
					reject(new Error("WebSocket closed without transcript"))
				}
			}
		}
	})
}
