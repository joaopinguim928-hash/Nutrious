import { useEffect, useRef, useState } from 'react'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { Barcode, Camera, Mic, MicOff, PhoneOff, Search, Volume2, X } from 'lucide-react'
import { findProduct } from './api'
import type { Offer } from './data'
import type { ElevenVoice } from './api'
import { endCallWithSound, playThinkingSound, stopThinkingSound } from './callSounds'

export type ScannedProduct = Awaited<ReturnType<typeof findProduct>>
type Props = {
  phase: string
  label: string
  error: string
  micOn: boolean
  onToggleMic: () => void
  onClose: () => void
  onProduct: (product: ScannedProduct, barcode: string) => void
  onScannerChange: (open: boolean) => void
  hasAnswer: boolean
  offers: Offer[]
  onReplay: () => void
  voices: ElevenVoice[]
  voiceId: string
  onVoiceChange: (id: string) => void
  onRetry?: () => void
}

export function productQuestion(product: ScannedProduct, barcode: string) {
  const n = product.nutriments || {}
  const number = (key: string) => typeof n[key] === 'number' ? `${n[key]} g` : 'não informado'
  return `Escaneei o produto ${product.product_name || 'sem nome'} (marca ${product.brands || 'não informada'}, código ${barcode}). Dados do Open Food Facts por 100 g: calorias ${typeof n['energy-kcal_100g'] === 'number' ? `${n['energy-kcal_100g']} kcal` : 'não informado'}; carboidratos ${number('carbohydrates_100g')}; açúcares totais ${number('sugars_100g')}; açúcares adicionados ${number('added-sugars_100g')}; proteínas ${number('proteins_100g')}; gorduras ${number('fat_100g')}; fibras ${number('fiber_100g')}; sódio ${number('sodium_100g')}. Explique por voz, de forma breve e simples, o que esses dados significam. Não presuma que um valor não informado seja zero.`
}

export default function CallScreen({ phase, label, error, micOn, onToggleMic, onClose, onProduct, onScannerChange, hasAnswer, offers, onReplay, voices, voiceId, onVoiceChange, onRetry }: Props) {
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [barcode, setBarcode] = useState('')
  const [scanError, setScanError] = useState('')
  const [busy, setBusy] = useState(false)
  const [offersOpen, setOffersOpen] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const controlsRef = useRef<IScannerControls | null>(null)
  const lookingUp = useRef(false)
  const openRef = useRef(false)

  useEffect(() => () => { openRef.current = false; controlsRef.current?.stop() }, [])
  useEffect(() => {
    if (phase === 'thinking') playThinkingSound()
    else stopThinkingSound()
    return stopThinkingSound
  }, [phase])

  const openScanner = () => {
    openRef.current = true
    setScannerOpen(true)
    setScanError('')
    onScannerChange(true)
  }
  const closeScanner = () => {
    openRef.current = false
    controlsRef.current?.stop()
    controlsRef.current = null
    setScanning(false)
    setScannerOpen(false)
    onScannerChange(false)
  }
  const lookup = async (code = barcode) => {
    if (lookingUp.current) return
    if (!/^\d{8,14}$/.test(code)) { setScanError('Digite um código de 8 a 14 dígitos.'); return }
    lookingUp.current = true
    controlsRef.current?.stop()
    setScanning(false)
    setBusy(true)
    setScanError('')
    try {
      const product = await findProduct(code)
      if (!openRef.current) return
      onProduct(product, code)
      closeScanner()
    } catch (cause) {
      if (openRef.current) setScanError(cause instanceof Error ? cause.message : 'Não foi possível consultar o produto.')
    } finally {
      lookingUp.current = false
      setBusy(false)
    }
  }
  const startCamera = async () => {
    setScanning(true)
    setScanError('')
    await new Promise(requestAnimationFrame)
    if (!videoRef.current || !openRef.current) return
    try {
      const reader = new BrowserMultiFormatReader()
      const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current, result => {
        if (result) void lookup(result.getText())
      })
      if (openRef.current) controlsRef.current = controls
      else controls.stop()
    } catch {
      setScanning(false)
      setScanError('Não foi possível abrir a câmera. Digite o código abaixo.')
    }
  }

  return <div className="voice-backdrop" role="dialog" aria-modal="true" aria-label="Chamada com Mila">
    <div className="voice-call">
      <header className="voice-call-header"><span className="voice-live-dot"/> EM CHAMADA <label>Voz <select value={voices.some(voice => voice.id === voiceId) ? voiceId : ''} onChange={event => onVoiceChange(event.target.value)} aria-label="Voz da Mila"><option value="">Padrão ElevenLabs</option>{voices.map(voice => <option key={voice.id} value={voice.id}>{voice.name}</option>)}</select></label></header>
      <div className="voice-identity"><div className={`voice-avatar ${phase}`}><img src={phase === 'speaking' ? '/mila-falando.webp' : phase === 'listening' ? '/mila-ouvindo.webp' : phase === 'thinking' ? '/mila-pensando.webp' : '/mila-parada.webp'} alt={phase === 'speaking' ? 'Mila falando' : phase === 'listening' ? 'Mila ouvindo' : phase === 'thinking' ? 'Mila pensando' : 'Mila aguardando'}/></div><h2>Mila</h2><p className="voice-status" aria-live="polite">{label}</p>{error && <p className="voice-error" role="alert">{error}</p>}</div>
      <div className="voice-call-bottom">
        {hasAnswer && <button className="voice-replay" type="button" onClick={onReplay}><Volume2 size={18}/> Ouvir novamente</button>}
        {offers.length > 0 && <button className="voice-replay" type="button" onClick={() => setOffersOpen(true)}>Ver {offers.length} oferta{offers.length === 1 ? '' : 's'}</button>}
        {onRetry && phase === 'error' && <button className="voice-retry" type="button" onClick={onRetry}>Tentar novamente</button>}
        <div className="voice-main-actions"><button className="voice-square" type="button" onClick={openScanner} aria-label="Ler código de barras"><Barcode aria-hidden="true"/></button><button className={`voice-square ${micOn ? 'mic-on' : 'mic-off'}`} type="button" onClick={onToggleMic} aria-label={micOn ? 'Desligar microfone' : 'Ligar microfone'} aria-pressed={micOn}>{micOn ? <Mic aria-hidden="true"/> : <MicOff aria-hidden="true"/>}</button></div>
        <div className="voice-control-labels"><span>Ler produto</span><span>{micOn ? 'Microfone ligado' : 'Microfone desligado'}</span></div>
        <button className="voice-hangup" type="button" onClick={() => endCallWithSound(onClose)} aria-label="Encerrar chamada"><PhoneOff aria-hidden="true"/></button>
      </div>
      {scannerOpen && <div className="voice-scanner"><div className="voice-scanner-head"><strong>Ler código de barras</strong><button onClick={closeScanner} aria-label="Fechar leitor"><X size={22}/></button></div><p>Aponte a câmera para o código de barras do produto.</p><div className="voice-scanner-preview">{scanning ? <video ref={videoRef} muted playsInline/> : <Barcode size={72}/>}</div><button className="voice-camera-button" type="button" onClick={scanning ? () => { controlsRef.current?.stop(); setScanning(false) } : startCamera}><Camera size={19}/>{scanning ? 'Parar câmera' : 'Abrir câmera'}</button><form onSubmit={event => { event.preventDefault(); void lookup() }}><input inputMode="numeric" value={barcode} onChange={event => setBarcode(event.target.value.replace(/\D/g, ''))} placeholder="Ou digite o código" aria-label="Código de barras"/><button type="submit" disabled={busy}><Search size={19}/></button></form>{scanError && <p className="voice-scan-error" role="alert">{scanError}</p>}{busy && <p>Consultando o produto...</p>}</div>}
      {offersOpen && <div className="voice-scanner voice-offers-panel"><div className="voice-scanner-head"><strong>Ofertas encontradas</strong><button onClick={() => setOffersOpen(false)} aria-label="Fechar ofertas"><X size={22}/></button></div><p>Confira preço e entrega na loja antes de comprar.</p><div className="voice-offers-list">{offers.map((offer, index) => <a key={`${offer.url}-${index}`} href={offer.url} target="_blank" rel="noopener noreferrer"><strong>{offer.item} · {offer.store}</strong><span>R$ {offer.price.toFixed(2).replace('.', ',')}</span><small>{offer.title}</small><em>Consultado em {new Date(offer.checkedAt).toLocaleString('pt-BR')}</em></a>)}</div></div>}
    </div>
  </div>
}
