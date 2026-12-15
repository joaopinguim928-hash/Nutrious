import { useEffect, useRef, useState } from 'react'
import { Mic, PhoneOff, Volume2 } from 'lucide-react'
import { askAssistant } from './api'
import type { Profile } from './data'

type VoiceMessage = { role: 'user' | 'assistant'; content: string }
type RecognitionEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> }
type RecognitionError = { error: string }
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: RecognitionEvent) => void) | null
  onerror: ((event: RecognitionError) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition
  webkitSpeechRecognition?: new () => Recognition
}

export default function VoiceCall({ profile, onClose }: { profile: Profile; onClose: () => void }) {
  const [phase, setPhase] = useState<'connecting' | 'listening' | 'thinking' | 'preparing' | 'speaking' | 'error'>('connecting')
  const [error, setError] = useState('')
  const [hasAnswer, setHasAnswer] = useState(false)
  const recognitionRef = useRef<Recognition | null>(null)
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  const lastAnswerRef = useRef('')
  const replayRef = useRef<() => void>(() => {})
  const audioTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activeRef = useRef(false)
  const blockedRef = useRef(false)
  const processingRef = useRef(false)
  const historyRef = useRef<VoiceMessage[]>([])

  useEffect(() => {
    activeRef.current = true
    blockedRef.current = false
    const speechWindow = window as SpeechWindow
    const RecognitionClass = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
    if (!RecognitionClass || !window.speechSynthesis) {
      setPhase('error')
      setError('A chamada por voz não está disponível neste navegador. Tente usar o Chrome ou Edge atualizado.')
      return () => { activeRef.current = false }
    }

    const recognition = new RecognitionClass()
    recognition.lang = 'pt-BR'
    recognition.continuous = false
    recognition.interimResults = false
    recognitionRef.current = recognition

    const listen = () => {
      if (!activeRef.current || recognitionRef.current !== recognition || blockedRef.current || processingRef.current) return
      try {
        recognition.start()
        setPhase('listening')
        setError('')
      } catch {
        setPhase('error')
        setError('Não foi possível abrir o microfone. Encerre a chamada e tente novamente.')
        blockedRef.current = true
      }
    }

    const playAnswer = (answer: string) => {
      if (!activeRef.current) return
      recognition.abort()
      processingRef.current = true
      blockedRef.current = false
      if (audioTimerRef.current) clearTimeout(audioTimerRef.current)
      utteranceRef.current = null
      window.speechSynthesis.cancel()

      const utterance = new SpeechSynthesisUtterance(answer)
      utterance.lang = 'pt-BR'
      utterance.volume = 1
      utterance.rate = 0.98
      const voices = window.speechSynthesis.getVoices()
      const voice = voices.find(item => item.lang.toLowerCase() === 'pt-br') || voices.find(item => item.lang.toLowerCase().startsWith('pt'))
      if (voice) utterance.voice = voice
      utteranceRef.current = utterance
      let started = false
      utterance.onstart = () => {
        if (utteranceRef.current !== utterance) return
        started = true
        if (audioTimerRef.current) clearTimeout(audioTimerRef.current)
        setPhase('speaking')
        setError('')
      }
      utterance.onend = () => {
        if (utteranceRef.current !== utterance) return
        if (audioTimerRef.current) clearTimeout(audioTimerRef.current)
        utteranceRef.current = null
        processingRef.current = false
        listen()
      }
      utterance.onerror = () => {
        if (utteranceRef.current !== utterance) return
        if (audioTimerRef.current) clearTimeout(audioTimerRef.current)
        utteranceRef.current = null
        blockedRef.current = true
        setPhase('error')
        setError('O Safari não reproduziu o áudio. Toque em “Ouvir novamente”.')
      }
      setPhase('preparing')
      window.speechSynthesis.speak(utterance)
      window.speechSynthesis.resume()
      audioTimerRef.current = setTimeout(() => {
        if (!started && utteranceRef.current === utterance && activeRef.current) {
          blockedRef.current = true
          setPhase('error')
          setError('O áudio não iniciou automaticamente. Toque em “Ouvir novamente”.')
        }
      }, 5000)
    }
    replayRef.current = () => { if (lastAnswerRef.current) playAnswer(lastAnswerRef.current) }

    recognition.onresult = event => {
      const spoken = event.results[0]?.[0]?.transcript?.trim()
      if (!spoken || processingRef.current || !activeRef.current) return
      processingRef.current = true
      recognition.stop()
      setPhase('thinking')
      historyRef.current = [...historyRef.current, { role: 'user' as const, content: spoken }].slice(-8)
      askAssistant(historyRef.current, profile).then(answer => {
        if (!activeRef.current) return
        historyRef.current = [...historyRef.current, { role: 'assistant' as const, content: answer }].slice(-8)
        lastAnswerRef.current = answer
        setHasAnswer(true)
        playAnswer(answer)
      }).catch(() => {
        processingRef.current = false
        if (activeRef.current) { setPhase('error'); setError('A assistente não conseguiu responder agora. Encerre e tente novamente.') }
        blockedRef.current = true
      })
    }
    recognition.onerror = event => {
      if (event.error === 'no-speech' || event.error === 'aborted') return
      blockedRef.current = true
      setPhase('error')
      setError(event.error === 'not-allowed' || event.error === 'service-not-allowed'
        ? 'Permita o uso do microfone nas configurações do navegador e inicie outra chamada.'
        : 'O reconhecimento de voz falhou. Verifique a conexão e tente outra chamada.')
    }
    recognition.onend = () => {
      if (activeRef.current && recognitionRef.current === recognition && !processingRef.current && !blockedRef.current) window.setTimeout(listen, 200)
    }
    listen()

    return () => {
      activeRef.current = false
      blockedRef.current = true
      recognition.abort()
      if (audioTimerRef.current) clearTimeout(audioTimerRef.current)
      utteranceRef.current = null
      window.speechSynthesis.cancel()
      recognitionRef.current = null
    }
  }, [profile])

  const label = {
    connecting: 'Iniciando chamada...',
    listening: 'Pode falar, estou ouvindo',
    thinking: 'Mila está pensando...',
    preparing: 'Preparando o áudio...',
    speaking: 'Mila está falando',
    error: 'Chamada pausada'
  }[phase]

  return <div className="voice-backdrop" role="dialog" aria-modal="true" aria-label="Chamada com Mila">
    <div className="voice-call">
      <div className="voice-topline"><span className="voice-live-dot"/> CHAMADA COM A MILA</div>
      <div className={`voice-avatar ${phase}`}><img src="/brocolis-falante.webp" alt="Brócolis animado, personagem da assistente Mila"/></div>
      <h2>Mila está aqui 🌱</h2>
      <p className="voice-status" aria-live="polite">{label}</p>
      {error && <p className="voice-error" role="alert">{error}</p>}
      <div className="voice-wave" aria-hidden="true"><span/><span/><span/><span/><span/></div>
      {hasAnswer && <button className="voice-replay" type="button" onClick={() => replayRef.current()}><Volume2 size={18}/> Ouvir novamente</button>}
      <div className="voice-actions"><span><Mic size={17}/> Microfone {phase === 'listening' ? 'ativo' : 'em espera'}</span><button type="button" onClick={onClose} aria-label="Encerrar chamada"><PhoneOff size={22}/></button></div>
      <small>Sua fala e as respostas não aparecem como texto durante a chamada.</small>
    </div>
  </div>
}
