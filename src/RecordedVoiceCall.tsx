import { useEffect, useRef, useState } from 'react'
import { askAssistantDetailed, transcribeAudio } from './api'
import type { AppData, Offer, Profile } from './data'
import CallScreen, { productQuestion, type ScannedProduct } from './CallScreen'

type VoiceMessage = { role: 'user' | 'assistant'; content: string }
type CallAudio = { streamPromise: Promise<MediaStream>; context: AudioContext }
const VOICE_KEY = 'nutripomar-voice-uri'

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
    reader.onerror = () => reject(new Error('Não foi possível ler o áudio.'))
    reader.readAsDataURL(blob)
  })
}

async function containsVoice(blob: Blob): Promise<boolean> {
  try {
    const decoder = new OfflineAudioContext(1, 44100, 44100)
    const decoded = await decoder.decodeAudioData(await blob.arrayBuffer())
    const samples = decoded.getChannelData(0)
    const windowSize = Math.max(1024, Math.floor(decoded.sampleRate / 12))
    for (let start = 0; start < samples.length; start += windowSize) {
      let energy = 0, count = 0
      for (let index = start; index < Math.min(start + windowSize, samples.length); index += 8) {
        energy += samples[index] * samples[index]
        count++
      }
      if (count && Math.sqrt(energy / count) > 0.009) return true
    }
    return false
  } catch {
    // Alguns formatos de gravação do Safari não podem ser decodificados localmente.
    return true
  }
}

export default function RecordedVoiceCall({ profile, data, audio, onClose }: { profile: Profile; data: AppData; audio: CallAudio; onClose: () => void }) {
  const [phase, setPhase] = useState<'connecting' | 'listening' | 'thinking' | 'preparing' | 'speaking' | 'error'>('connecting')
  const [error, setError] = useState('')
  const [hasAnswer, setHasAnswer] = useState(false)
  const [offers, setOffers] = useState<Offer[]>([])
  const [micConnected, setMicConnected] = useState(false)
  const [micMuted, setMicMuted] = useState(false)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [voiceUri, setVoiceUri] = useState(() => { try { return localStorage.getItem(VOICE_KEY) || '' } catch { return '' } })
  const voiceUriRef = useRef(voiceUri)
  const replayRef = useRef<() => void>(() => {})
  const retryRef = useRef<() => void>(() => {})
  const toggleMicRef = useRef<() => void>(() => {})
  const scannerRef = useRef<(open: boolean) => void>(() => {})
  const productRef = useRef<(product: ScannedProduct, barcode: string) => void>(() => {})
  const micMutedRef = useRef(false)
  const scannerOpenRef = useRef(false)

  useEffect(() => {
    const synthesis = window.speechSynthesis
    const refresh = () => setVoices(synthesis.getVoices().filter(voice => voice.lang.toLowerCase().startsWith('pt')))
    refresh()
    synthesis.addEventListener('voiceschanged', refresh)
    return () => synthesis.removeEventListener('voiceschanged', refresh)
  }, [])

  useEffect(() => {
    let active = true
    let listening = false
    let busy = false
    let productPending = false
    let discardRecording = false
    let recorder: MediaRecorder | null = null
    let stream: MediaStream | null = null
    let animation = 0
    let timer: ReturnType<typeof setTimeout> | null = null
    let speechWatch: ReturnType<typeof setInterval> | null = null
    let speechLimit: ReturnType<typeof setTimeout> | null = null
    let utterance: SpeechSynthesisUtterance | null = null
    let lastAnswer = ''
    let lastSpeech = 0
    let recordingSince = 0
    let nextCaptureAttempt = 0
    let captureFailures = 0
    let noiseFloor = 0.005
    let analyser: AnalyserNode | null = null
    let source: MediaStreamAudioSourceNode | null = null
    let silentOutput: GainNode | null = null
    let startCapture = (_now: number) => {}
    const history: VoiceMessage[] = []
    const context = audio.context

    const clearTimer = () => { if (timer) clearTimeout(timer); timer = null }
    const clearSpeechWatch = () => {
      if (speechWatch) clearInterval(speechWatch)
      if (speechLimit) clearTimeout(speechLimit)
      speechWatch = null
      speechLimit = null
    }
    const resumeListening = async () => {
      if (!active) return
      try {
        if (context.state !== 'running') void context.resume().catch(() => {})
        if (!stream?.getAudioTracks().some(track => track.readyState === 'live' && !track.muted)) {
          const replacement = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
          if (!active) { replacement.getTracks().forEach(track => track.stop()); return }
          source?.disconnect()
          stream?.getTracks().forEach(track => track.stop())
          stream = replacement
          source = context.createMediaStreamSource(replacement)
          source.connect(analyser!)
        }
        stream?.getAudioTracks().forEach(track => { track.enabled = !micMutedRef.current })
        listening = true
        busy = micMutedRef.current || scannerOpenRef.current
        setMicConnected(true)
        setPhase(micMutedRef.current ? 'connecting' : 'listening')
        setError('')
        if (!busy && !recorder) startCapture(performance.now())
      } catch {
        pause('O Safari interrompeu o microfone. Encerre e inicie outra chamada.')
      }
    }
    const pause = (message: string) => {
      if (!active) return
      listening = false
      busy = true
      setMicConnected(Boolean(stream?.getAudioTracks().some(track => track.readyState === 'live')))
      setPhase('error')
      setError(message)
    }
    const play = (answer: string) => {
      if (!active) return
      busy = true
      clearTimer()
      clearSpeechWatch()
      window.speechSynthesis.cancel()
      const spoken = new SpeechSynthesisUtterance(answer)
      spoken.lang = 'pt-BR'
      spoken.volume = 1
      spoken.rate = 0.98
      const selected = window.speechSynthesis.getVoices().find(voice => voice.voiceURI === voiceUriRef.current)
      if (voiceUriRef.current && selected) spoken.voice = selected
      utterance = spoken
      let started = false
      const finishSpeech = () => {
        if (!active || utterance !== spoken) return
        clearTimer()
        clearSpeechWatch()
        utterance = null
        if (window.speechSynthesis.speaking) window.speechSynthesis.cancel()
        setPhase('connecting')
        timer = setTimeout(() => { void resumeListening() }, 800)
      }
      spoken.onstart = () => {
        if (!active || utterance !== spoken) return
        started = true
        clearTimer()
        setPhase('speaking')
        let silentChecks = 0
        const startedAt = Date.now()
        speechWatch = setInterval(() => {
          if (!active || utterance !== spoken || Date.now() - startedAt < 1800) return
          silentChecks = window.speechSynthesis.speaking ? 0 : silentChecks + 1
          if (silentChecks >= 3) finishSpeech()
        }, 400)
        speechLimit = setTimeout(finishSpeech, Math.min(180000, Math.max(15000, answer.length * 110 + 5000)))
      }
      spoken.onend = finishSpeech
      spoken.onerror = () => {
        if (utterance !== spoken) return
        if (started && !window.speechSynthesis.speaking) { finishSpeech(); return }
        clearTimer()
        clearSpeechWatch()
        utterance = null
        pause('O áudio não foi reproduzido. Toque em “Ouvir novamente”.')
      }
      setPhase('preparing')
      window.speechSynthesis.speak(spoken)
      window.speechSynthesis.resume()
      timer = setTimeout(() => {
        if (!started && utterance === spoken) {
          utterance = null
          clearSpeechWatch()
          window.speechSynthesis.cancel()
          pause('O áudio não iniciou. Toque em “Ouvir novamente”.')
        }
      }, 5000)
    }
    replayRef.current = () => { if (lastAnswer) play(lastAnswer) }
    retryRef.current = () => {
      clearTimer()
      clearSpeechWatch()
      utterance = null
      window.speechSynthesis.cancel()
      void resumeListening()
    }
    toggleMicRef.current = () => {
      micMutedRef.current = !micMutedRef.current
      setMicMuted(micMutedRef.current)
      stream?.getAudioTracks().forEach(track => { track.enabled = !micMutedRef.current })
      if (micMutedRef.current) {
        if (recorder?.state === 'recording') { discardRecording = true; recorder.stop() }
        busy = true
      } else if (!productPending && !utterance && !scannerOpenRef.current) {
        busy = false
        if (stream?.getAudioTracks().some(track => track.readyState === 'live')) setPhase('listening')
      }
    }
    scannerRef.current = open => {
      scannerOpenRef.current = open
      if (open) {
        if (recorder?.state === 'recording') { discardRecording = true; recorder.stop() }
        busy = true
      } else if (!productPending && !utterance && !micMutedRef.current) busy = false
    }
    productRef.current = (product, barcode) => {
      productPending = true
      if (recorder?.state === 'recording') { discardRecording = true; recorder.stop() }
      busy = true
      clearTimer()
      clearSpeechWatch()
      utterance = null
      window.speechSynthesis.cancel()
      setPhase('thinking')
      history.push({ role: 'user', content: productQuestion(product, barcode) })
      askAssistantDetailed(history.slice(-8), data).then(reply => {
        if (!active) return
        const answer = reply.answer
        setOffers(reply.offers || [])
        productPending = false
        history.push({ role: 'assistant', content: answer })
        lastAnswer = answer
        setHasAnswer(true)
        play(answer)
      }).catch(cause => {
        productPending = false
        pause(`Não consegui explicar o produto: ${cause instanceof Error ? cause.message : 'tente novamente.'}`)
      })
    }

    const processRecording = async (blob: Blob) => {
      if (!active) return
      if (blob.size < 1000 || blob.size > 1_300_000) { void resumeListening(); return }
      try {
        if (!await containsVoice(blob)) { if (active) void resumeListening(); return }
        if (!active) return
        setPhase('thinking')
        const transcript = (await transcribeAudio(await toBase64(blob))).trim()
        if (!active) return
        if (!transcript) { void resumeListening(); return }
        history.push({ role: 'user', content: transcript })
        const reply = await askAssistantDetailed(history.slice(-8), data)
        if (!active) return
        const answer = reply.answer
        setOffers(reply.offers || [])
        history.push({ role: 'assistant', content: answer })
        lastAnswer = answer
        setHasAnswer(true)
        play(answer)
      } catch (cause) {
        pause(`Não consegui processar sua fala: ${cause instanceof Error ? cause.message : 'tente novamente.'}`)
      }
    }

    audio.streamPromise.then(readyStream => {
      if (!active) { readyStream.getTracks().forEach(track => track.stop()); return }
      stream = readyStream
      source = context.createMediaStreamSource(readyStream)
      analyser = context.createAnalyser()
      analyser.fftSize = 1024
      source.connect(analyser)
      // O ganho zero mantém o grafo de áudio em execução sem reproduzir o microfone.
      silentOutput = context.createGain()
      silentOutput.gain.value = 0
      analyser.connect(silentOutput)
      silentOutput.connect(context.destination)
      const samples = new Uint8Array(analyser.fftSize)
      const mimeType = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(type => MediaRecorder.isTypeSupported(type))
      const startRecording = (now: number) => {
        if (recorder || now < nextCaptureAttempt) return
        const current = new MediaRecorder(stream!, mimeType ? { mimeType } : undefined)
        const chunks: BlobPart[] = []
        let recordingError = false
        current.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
        current.onstop = () => {
          if (recorder === current) recorder = null
          if (discardRecording || micMutedRef.current || scannerOpenRef.current) { discardRecording = false; return }
          if (recordingError) return
          if (active && chunks.length) void processRecording(new Blob(chunks, { type: current.mimeType }))
          else if (active) void resumeListening()
        }
        current.onerror = () => { recordingError = true; pause('O microfone parou de gravar. Encerre e inicie outra chamada.') }
        recorder = current
        recordingSince = now
        lastSpeech = 0
        try { current.start(); captureFailures = 0 } catch {
          recorder = null
          captureFailures++
          nextCaptureAttempt = now + Math.min(500 * captureFailures, 2500)
          if (captureFailures >= 6) pause('O Safari não conseguiu manter o microfone ativo. Encerre e inicie outra chamada.')
        }
      }
      startCapture = startRecording
      const tick = () => {
        if (!active) return
        analyser!.getByteTimeDomainData(samples)
        let sum = 0
        for (const sample of samples) { const value = (sample - 128) / 128; sum += value * value }
        const level = Math.sqrt(sum / samples.length)
        const now = performance.now()
        if (listening && !busy && !micMutedRef.current && !scannerOpenRef.current) {
          if (!recorder) startRecording(now)
          const speaking = level > Math.max(0.018, noiseFloor * 3)
          if (speaking) lastSpeech = now
          else noiseFloor = noiseFloor * 0.98 + Math.min(level, 0.02) * 0.02
          if (recorder?.state === 'recording' && ((lastSpeech > 0 && now - lastSpeech > 1000 && now - recordingSince > 650) || (now - recordingSince > 7000 && (lastSpeech === 0 || now - lastSpeech > 500)) || now - recordingSince > 12000)) {
            busy = true
            if (lastSpeech > 0) setPhase('thinking')
            recorder.stop()
          }
        }
        animation = requestAnimationFrame(tick)
      }
      void context.resume().catch(() => {})
      void resumeListening()
      animation = requestAnimationFrame(tick)
    }).catch(() => pause('Permita o uso do microfone no Safari e inicie outra chamada.'))

    return () => {
      active = false
      listening = false
      busy = true
      clearTimer()
      clearSpeechWatch()
      cancelAnimationFrame(animation)
      if (recorder?.state === 'recording') recorder.stop()
      source?.disconnect()
      silentOutput?.disconnect()
      stream?.getTracks().forEach(track => track.stop())
      void audio.streamPromise.then(readyStream => readyStream.getTracks().forEach(track => track.stop())).catch(() => {})
      void context.close()
      utterance = null
      window.speechSynthesis.cancel()
    }
  }, [audio, profile, data])

  const label = {
    connecting: 'Preparando a conversa...', listening: 'Pode falar, estou ouvindo',
    thinking: 'Mila está pensando...', preparing: 'Preparando o áudio...',
    speaking: 'Mila está falando', error: 'Chamada pausada'
  }[phase]

  return <CallScreen phase={phase} label={micMuted ? 'Microfone desligado' : label} error={error} micOn={micConnected && !micMuted} onToggleMic={() => toggleMicRef.current()} onClose={onClose} onProduct={(product, barcode) => productRef.current(product, barcode)} onScannerChange={open => scannerRef.current(open)} hasAnswer={hasAnswer} onReplay={() => replayRef.current()} onRetry={() => retryRef.current()} offers={offers} voices={voices} voiceUri={voiceUri} onVoiceChange={next => {
    voiceUriRef.current = next
    setVoiceUri(next)
    try { localStorage.setItem(VOICE_KEY, next) } catch { /* Storage unavailable */ }
  }}/>
}
