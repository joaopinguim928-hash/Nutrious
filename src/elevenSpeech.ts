import { useEffect, useRef, useState } from 'react'
import { listSpeechVoices, synthesizeSpeech } from './api'
import type { ElevenVoice } from './api'

const VOICE_KEY = 'nutripomar-eleven-voice-id'

export function useElevenVoices() {
  const [voices, setVoices] = useState<ElevenVoice[]>([])
  const [voiceId, setVoiceId] = useState(() => { try { return localStorage.getItem(VOICE_KEY) || '' } catch { return '' } })
  const voiceIdRef = useRef(voiceId)
  useEffect(() => {
    let active = true
    listSpeechVoices().then(result => {
      if (!active) return
      setVoices(result.voices)
      const selected = result.voices.some(voice => voice.id === voiceIdRef.current) ? voiceIdRef.current : result.defaultVoiceId
      voiceIdRef.current = selected
      setVoiceId(selected)
    }).catch(() => { /* O erro de configuração aparece ao solicitar o áudio. */ })
    return () => { active = false }
  }, [])
  const selectVoice = (next: string) => {
    voiceIdRef.current = next
    setVoiceId(next)
    try { localStorage.setItem(VOICE_KEY, next) } catch { /* Armazenamento indisponível. */ }
  }
  return { voices, voiceId, voiceIdRef, selectVoice }
}

export async function playElevenSpeech(context: AudioContext, text: string, voiceId: string, signal: AbortSignal, onStart: () => void): Promise<void> {
  const bytes = await synthesizeSpeech(text, voiceId, signal)
  if (signal.aborted) throw new DOMException('Áudio cancelado', 'AbortError')
  const buffer = await context.decodeAudioData(bytes)
  if (signal.aborted) throw new DOMException('Áudio cancelado', 'AbortError')
  await context.resume()
  if (signal.aborted) throw new DOMException('Áudio cancelado', 'AbortError')
  if (context.state !== 'running') throw new Error('O navegador bloqueou o áudio. Toque em “Ouvir novamente”.')
  await new Promise<void>((resolve, reject) => {
    const source = context.createBufferSource()
    source.buffer = buffer
    source.connect(context.destination)
    let finished = false
    const finish = (error?: Error) => {
      if (finished) return
      finished = true
      signal.removeEventListener('abort', abort)
      source.disconnect()
      if (error) reject(error)
      else resolve()
    }
    const abort = () => { try { source.stop() } catch { /* Já terminou. */ }; finish(new DOMException('Áudio cancelado', 'AbortError')) }
    signal.addEventListener('abort', abort, { once: true })
    source.onended = () => finish()
    try { source.start(); onStart() } catch (error) { finish(error instanceof Error ? error : new Error('Não foi possível reproduzir o áudio.')) }
  })
}
