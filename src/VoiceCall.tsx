import { useEffect, useRef, useState } from 'react'
import { askAssistantDetailed } from './api'
import type { AppData, Offer, Profile } from './data'
import CallScreen, { productQuestion, type ScannedProduct } from './CallScreen'
import { playElevenSpeech, useElevenVoices } from './elevenSpeech'
import { useThinkingSound } from './thinkingSound'

type VoiceMessage = { role: 'user' | 'assistant'; content: string }
type RecognitionEvent = { resultIndex?: number; results: ArrayLike<ArrayLike<{ transcript: string; confidence?: number }>> }
type RecognitionError = { error: string }
type Recognition = {
  lang: string
  continuous: boolean
  interimResults: boolean
  onstart: (() => void) | null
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
export default function VoiceCall({ profile, data, context, onClose }: { profile: Profile; data: AppData; context: AudioContext; onClose: () => void }) {
  const [phase, setPhase] = useState<'connecting' | 'listening' | 'thinking' | 'preparing' | 'speaking' | 'error'>('connecting')
  useThinkingSound(context, phase === 'thinking')
  const [error, setError] = useState('')
  const [hasAnswer, setHasAnswer] = useState(false)
  const [offers, setOffers] = useState<Offer[]>([])
  const [micOn, setMicOn] = useState(true)
  const { voices, voiceId, voiceIdRef, selectVoice } = useElevenVoices()
  const recognitionRef = useRef<Recognition | null>(null)
  const speechRef = useRef<AbortController | null>(null)
  const lastAnswerRef = useRef('')
  const replayRef = useRef<() => void>(() => {})
  const retryRef = useRef<() => void>(() => {})
  const toggleMicRef = useRef<() => void>(() => {})
  const scannerChangeRef = useRef<(open: boolean) => void>(() => {})
  const productRef = useRef<(product: ScannedProduct, barcode: string) => void>(() => {})
  const micOnRef = useRef(true)
  const scannerOpenRef = useRef(false)
  const listenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activeRef = useRef(false)
  const processingRef = useRef(false)
  const historyRef = useRef<VoiceMessage[]>([])
  const restartCountRef = useRef(0)

  useEffect(() => {
    activeRef.current = true
    const speechWindow = window as SpeechWindow
    const RecognitionClass = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
    if (!RecognitionClass) {
      setPhase('error')
      setError('A chamada por voz não está disponível neste navegador. Tente usar o Chrome ou Edge atualizado.')
      return () => { activeRef.current = false; void context.close() }
    }

    const clearTimers = () => {
      if (listenTimerRef.current) clearTimeout(listenTimerRef.current)
      listenTimerRef.current = null
    }
    const discardRecognition = () => {
      const previous = recognitionRef.current
      recognitionRef.current = null
      if (previous) {
        previous.onstart = null
        previous.onresult = null
        previous.onerror = null
        previous.onend = null
        try { previous.abort() } catch { /* Already ended */ }
      }
    }
    const pause = (message: string) => {
      if (!activeRef.current) return
      setPhase('error')
      setError(message)
    }

    const listen = () => {
      if (!activeRef.current || processingRef.current || !micOnRef.current || scannerOpenRef.current) return
      clearTimers()
      discardRecognition()
      const recognition = new RecognitionClass()
      recognition.lang = 'pt-BR'
      recognition.continuous = true
      recognition.interimResults = false
      recognitionRef.current = recognition
      let startedListening = false
      let recognitionFailed = false
      setPhase('connecting')
      setError('')
      recognition.onstart = () => {
        if (recognitionRef.current !== recognition || !activeRef.current) return
        startedListening = true
        restartCountRef.current = 0
        if (listenTimerRef.current) clearTimeout(listenTimerRef.current)
        listenTimerRef.current = null
        setPhase('listening')
      }
      recognition.onresult = event => {
        if (recognitionRef.current !== recognition || !activeRef.current || processingRef.current || !micOnRef.current || scannerOpenRef.current) return
        const spoken = event.results[event.resultIndex ?? event.results.length - 1]?.[0]?.transcript?.trim()
        if (!spoken) return
        processingRef.current = true
        setPhase('thinking')
        historyRef.current = [...historyRef.current, { role: 'user' as const, content: spoken }].slice(-8)
        askAssistantDetailed(historyRef.current, data).then(reply => {
          if (!activeRef.current) return
          const answer = reply.answer
          setOffers(reply.offers || [])
          historyRef.current = [...historyRef.current, { role: 'assistant' as const, content: answer }].slice(-8)
          lastAnswerRef.current = answer
          setHasAnswer(true)
          playAnswer(answer)
        }).catch(() => {
          processingRef.current = false
          pause('A assistente não conseguiu responder agora. Toque no microfone para tentar de novo.')
        })
      }
      recognition.onerror = event => {
        if (recognitionRef.current !== recognition || !activeRef.current) return
        if (event.error === 'aborted' || event.error === 'no-speech') return
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          recognitionFailed = true
          pause('Permita o uso do microfone nas configurações do navegador e toque para tentar de novo.')
        }
      }
      recognition.onend = () => {
        if (recognitionRef.current !== recognition || !activeRef.current) return
        recognitionRef.current = null
        if (recognitionFailed || processingRef.current || !micOnRef.current || scannerOpenRef.current) return
        setPhase('connecting')
        listenTimerRef.current = setTimeout(listen, 500)
      }
      try {
        recognition.start()
        listenTimerRef.current = setTimeout(() => {
          if (!startedListening && recognitionRef.current === recognition && activeRef.current) {
            discardRecognition()
            restartCountRef.current += 1
            if (restartCountRef.current < 5) {
              listenTimerRef.current = setTimeout(listen, Math.min(500 * restartCountRef.current, 2000))
            } else {
              pause('O microfone não iniciou automaticamente. Toque nele para tentar de novo.')
            }
          }
        }, 5000)
      } catch {
        discardRecognition()
        restartCountRef.current += 1
        if (restartCountRef.current < 5) {
          listenTimerRef.current = setTimeout(listen, Math.min(500 * restartCountRef.current, 2000))
        } else {
          pause('O Safari não abriu o microfone automaticamente. Toque nele para continuar.')
        }
      }
    }

    const playAnswer = (answer: string) => {
      if (!activeRef.current) return
      clearTimers()
      speechRef.current?.abort()
      const controller = new AbortController()
      speechRef.current = controller
      processingRef.current = true
      setPhase('preparing')
      setError('')
      void playElevenSpeech(context, answer, voiceIdRef.current, controller.signal, () => {
        if (activeRef.current && speechRef.current === controller) setPhase('speaking')
      }).then(() => {
        if (!activeRef.current || speechRef.current !== controller) return
        speechRef.current = null
        setPhase('connecting')
        listenTimerRef.current = setTimeout(() => {
          if (!activeRef.current) return
          processingRef.current = false
          if (!micOnRef.current || scannerOpenRef.current) return
          if (recognitionRef.current) {
            setPhase('listening')
            setError('')
          } else listen()
        }, 800)
      }).catch(cause => {
        if (!activeRef.current || speechRef.current !== controller || controller.signal.aborted) return
        speechRef.current = null
        processingRef.current = false
        pause(`Não consegui reproduzir a voz da Mila: ${cause instanceof Error ? cause.message : 'tente novamente.'}`)
      })
    }
    replayRef.current = () => { if (lastAnswerRef.current) playAnswer(lastAnswerRef.current) }

    retryRef.current = () => {
      clearTimers()
      discardRecognition()
      speechRef.current?.abort()
      speechRef.current = null
      processingRef.current = false
      restartCountRef.current = 0
      listen()
    }
    toggleMicRef.current = () => {
      micOnRef.current = !micOnRef.current
      setMicOn(micOnRef.current)
      if (micOnRef.current) {
        if (!processingRef.current && !scannerOpenRef.current) listen()
      } else {
        discardRecognition()
        setPhase('connecting')
      }
    }
    scannerChangeRef.current = open => {
      scannerOpenRef.current = open
      if (open) discardRecognition()
      else if (micOnRef.current && !processingRef.current) listen()
    }
    productRef.current = (product, barcode) => {
      clearTimers()
      discardRecognition()
      speechRef.current?.abort()
      speechRef.current = null
      processingRef.current = true
      setPhase('thinking')
      historyRef.current = [...historyRef.current, { role: 'user' as const, content: productQuestion(product, barcode) }].slice(-8)
      askAssistantDetailed(historyRef.current, data).then(reply => {
        if (!activeRef.current) return
        const answer = reply.answer
        setOffers(reply.offers || [])
        historyRef.current = [...historyRef.current, { role: 'assistant' as const, content: answer }].slice(-8)
        lastAnswerRef.current = answer
        setHasAnswer(true)
        playAnswer(answer)
      }).catch(() => {
        processingRef.current = false
        pause('Não consegui explicar o produto agora. Tente escanear novamente.')
      })
    }
    listen()

    return () => {
      activeRef.current = false
      clearTimers()
      discardRecognition()
      speechRef.current?.abort()
      speechRef.current = null
      void context.close()
    }
  }, [profile, data, context, voiceIdRef])

  const label = {
    connecting: 'Abrindo o microfone...',
    listening: 'Pode falar, estou ouvindo',
    thinking: 'Mila está pensando...',
    preparing: 'Preparando o áudio...',
    speaking: 'Mila está falando',
    error: 'Chamada pausada'
  }[phase]

  return <CallScreen phase={phase} label={micOn ? label : 'Microfone desligado'} error={error} micOn={micOn} onToggleMic={() => toggleMicRef.current()} onClose={onClose} onProduct={(product, barcode) => productRef.current(product, barcode)} onScannerChange={open => scannerChangeRef.current(open)} hasAnswer={hasAnswer} onReplay={() => replayRef.current()} onRetry={() => retryRef.current()} offers={offers} voices={voices} voiceId={voiceId} onVoiceChange={selectVoice}/>
}
