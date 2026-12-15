import { useEffect, useRef, useState } from 'react'
import { Mic, PhoneOff } from 'lucide-react'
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
  const [phase, setPhase] = useState<'connecting' | 'listening' | 'thinking' | 'speaking' | 'error'>('connecting')
  const [error, setError] = useState('')
  const recognitionRef = useRef<Recognition | null>(null)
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
        const utterance = new SpeechSynthesisUtterance(answer)
        utterance.lang = 'pt-BR'
        utterance.rate = 0.98
        const voice = window.speechSynthesis.getVoices().find(item => item.lang.toLowerCase().startsWith('pt-br'))
        if (voice) utterance.voice = voice
        utterance.onend = () => { processingRef.current = false; listen() }
        utterance.onerror = () => {
          processingRef.current = false
          if (activeRef.current) { setPhase('error'); setError('O áudio não pôde ser reproduzido. Encerre e tente novamente.') }
          blockedRef.current = true
        }
        setPhase('speaking')
        window.speechSynthesis.speak(utterance)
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
      window.speechSynthesis.cancel()
      recognitionRef.current = null
    }
  }, [profile])

  const label = {
    connecting: 'Iniciando chamada...',
    listening: 'Pode falar, estou ouvindo',
    thinking: 'Mila está pensando...',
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
      <div className="voice-actions"><span><Mic size={17}/> Microfone {phase === 'listening' ? 'ativo' : 'em espera'}</span><button type="button" onClick={onClose} aria-label="Encerrar chamada"><PhoneOff size={22}/></button></div>
      <small>Sua fala e as respostas não aparecem como texto durante a chamada.</small>
    </div>
  </div>
}
