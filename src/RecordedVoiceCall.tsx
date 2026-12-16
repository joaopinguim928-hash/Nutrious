import { useEffect, useRef, useState } from 'react'
import { Mic, PhoneOff, Volume2 } from 'lucide-react'
import { askAssistant, transcribeAudio } from './api'
import type { Profile } from './data'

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

export default function RecordedVoiceCall({ profile, audio, onClose }: { profile: Profile; audio: CallAudio; onClose: () => void }) {
  const [phase, setPhase] = useState<'connecting' | 'listening' | 'thinking' | 'preparing' | 'speaking' | 'error'>('connecting')
  const [error, setError] = useState('')
  const [hasAnswer, setHasAnswer] = useState(false)
  const [micConnected, setMicConnected] = useState(false)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [voiceUri, setVoiceUri] = useState(() => { try { return localStorage.getItem(VOICE_KEY) || '' } catch { return '' } })
  const voiceUriRef = useRef(voiceUri)
  const replayRef = useRef<() => void>(() => {})
  const retryRef = useRef<() => void>(() => {})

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
    let noiseFloor = 0.005
    let analyser: AnalyserNode | null = null
    let source: MediaStreamAudioSourceNode | null = null
    let silentOutput: GainNode | null = null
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
        if (context.state !== 'running') await context.resume()
        if (!active) return
        if (!stream?.getAudioTracks().some(track => track.readyState === 'live')) {
          const replacement = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
          if (!active) { replacement.getTracks().forEach(track => track.stop()); return }
          source?.disconnect()
          stream?.getTracks().forEach(track => track.stop())
          stream = replacement
          source = context.createMediaStreamSource(replacement)
          source.connect(analyser!)
        }
        listening = true
        busy = false
        setMicConnected(true)
        setPhase('listening')
        setError('')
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

    const processRecording = async (blob: Blob) => {
      if (!active) return
      if (blob.size < 1000 || blob.size > 1_300_000) { void resumeListening(); return }
      setPhase('thinking')
      try {
        const transcript = (await transcribeAudio(await toBase64(blob))).trim()
        if (!active) return
        if (!transcript) { void resumeListening(); return }
        history.push({ role: 'user', content: transcript })
        const answer = await askAssistant(history.slice(-8), profile)
        if (!active) return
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
        if (recorder) return
        const current = new MediaRecorder(stream!, mimeType ? { mimeType } : undefined)
        const chunks: BlobPart[] = []
        let recordingError = false
        current.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
        current.onstop = () => {
          if (recorder === current) recorder = null
          if (recordingError) return
          if (active && chunks.length) void processRecording(new Blob(chunks, { type: current.mimeType }))
          else if (active) void resumeListening()
        }
        current.onerror = () => { recordingError = true; pause('O microfone parou de gravar. Encerre e inicie outra chamada.') }
        recorder = current
        recordingSince = now
        lastSpeech = now
        try { current.start() } catch { recorder = null; pause('O microfone não iniciou a gravação. Encerre e inicie outra chamada.') }
      }
      const tick = () => {
        if (!active) return
        analyser!.getByteTimeDomainData(samples)
        let sum = 0
        for (const sample of samples) { const value = (sample - 128) / 128; sum += value * value }
        const level = Math.sqrt(sum / samples.length)
        const now = performance.now()
        if (listening && !busy) {
          if (!recorder) noiseFloor = noiseFloor * 0.98 + Math.min(level, 0.02) * 0.02
          const speaking = level > Math.max(0.018, noiseFloor * 3)
          if (speaking) {
            if (!recorder) startRecording(now)
            lastSpeech = now
          }
          if (recorder && ((now - lastSpeech > 1000 && now - recordingSince > 650) || now - recordingSince > 12000)) {
            busy = true
            setPhase('thinking')
            recorder.stop()
          }
        }
        animation = requestAnimationFrame(tick)
      }
      void context.resume().then(() => {
        if (!active) return
        void resumeListening()
        animation = requestAnimationFrame(tick)
      }).catch(() => pause('Não foi possível ativar o microfone. Encerre e inicie outra chamada.'))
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
  }, [audio, profile])

  const label = {
    connecting: 'Preparando a conversa...', listening: 'Pode falar, estou ouvindo',
    thinking: 'Mila está pensando...', preparing: 'Preparando o áudio...',
    speaking: 'Mila está falando', error: 'Chamada pausada'
  }[phase]

  return <div className="voice-backdrop" role="dialog" aria-modal="true" aria-label="Chamada com Mila">
    <div className="voice-call">
      <div className="voice-topline"><span className="voice-live-dot"/> CHAMADA COM A MILA</div>
      <div className={`voice-avatar ${phase}`}><img src="/brocolis-falante.webp" alt="Brócolis animado, personagem da assistente Mila"/></div>
      <h2>Mila está aqui 🌱</h2>
      <p className="voice-status" aria-live="polite">{label}</p>
      {error && <p className="voice-error" role="alert">{error}</p>}
      <div className="voice-wave" aria-hidden="true"><span/><span/><span/><span/><span/></div>
      <label className="voice-picker">Voz da Mila
        <select value={voices.some(voice => voice.voiceURI === voiceUri) ? voiceUri : ''} onChange={event => {
          const next = event.target.value
          voiceUriRef.current = next
          setVoiceUri(next)
          try { localStorage.setItem(VOICE_KEY, next) } catch { /* Storage unavailable */ }
        }}>
          <option value="">Voz do aparelho</option>
          {voices.map(voice => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} ({voice.lang})</option>)}
        </select>
      </label>
      {hasAnswer && <button className="voice-replay" type="button" onClick={() => replayRef.current()}><Volume2 size={18}/> Ouvir novamente</button>}
      {phase === 'error' && <button className="voice-retry" type="button" onClick={() => retryRef.current()}><Mic size={18}/> Tentar novamente</button>}
      <div className="voice-actions"><span><Mic size={17}/> Microfone {micConnected ? 'ligado' : phase === 'error' ? 'indisponível' : 'conectando'}</span><button type="button" onClick={onClose} aria-label="Encerrar chamada"><PhoneOff size={22}/></button></div>
      <small>Sua fala e as respostas não aparecem como texto durante a chamada.</small>
    </div>
  </div>
}
