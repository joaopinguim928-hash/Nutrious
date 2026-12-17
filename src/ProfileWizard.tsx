import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Droplets, Flame, Leaf, MapPin, Sprout, Wheat } from 'lucide-react'
import type { Profile } from './data'

type GoalKey = 'calories' | 'protein' | 'carbs' | 'fat'
type Step = { label: string; icon: typeof MapPin; title: string; description: string; color: string; field?: GoalKey; min?: number; max?: number; unit?: string }

const steps: Step[] = [
  { label: 'Você', icon: MapPin, title: 'Por onde começamos?', description: 'Sua cidade ajuda a encontrar ofertas na sua região.', color: '#7fbe70' },
  { label: 'Calorias', icon: Flame, title: 'Qual é sua meta de calorias?', description: 'Arraste a barrinha ou digite o valor que deseja usar por dia.', color: '#f2a45d', field: 'calories', min: 500, max: 6000, unit: 'kcal' },
  { label: 'Proteínas', icon: Sprout, title: 'E as proteínas?', description: 'Defina sua meta diária em gramas.', color: '#72af80', field: 'protein', min: 0, max: 500, unit: 'g' },
  { label: 'Carboidratos', icon: Wheat, title: 'Agora os carboidratos', description: 'Ajuste a quantidade diária para o seu plano.', color: '#e1b869', field: 'carbs', min: 0, max: 800, unit: 'g' },
  { label: 'Gorduras', icon: Droplets, title: 'Quanto às gorduras?', description: 'Escolha sua meta diária em gramas.', color: '#b4a2d3', field: 'fat', min: 0, max: 300, unit: 'g' },
  { label: 'Preferências', icon: Leaf, title: 'O que combina com você?', description: 'Conte à Mila sobre seus objetivos, preferências e restrições.', color: '#86b859' }
]

function GoalArt({ step, value }: { step: number; value: number }) {
  const config = steps[step]
  const fraction = config.field ? Math.max(0, Math.min(1, (value - (config.min || 0)) / ((config.max || 1) - (config.min || 0)))) : .55
  const scale = .78 + fraction * .36
  const pieces = Math.max(1, Math.ceil(fraction * 6))
  const center = <><ellipse cx="160" cy="200" rx="74" ry="11" fill="#355239" opacity=".1"/><circle cx="160" cy="125" r="87" fill="#fff" opacity=".45"/><circle cx="160" cy="125" r="73" fill="none" stroke="#fff" strokeWidth="4"/></>
  let drawing
  if (step === 0) drawing = <><path d="M160 50c-36 0-65 28-65 64 0 48 65 101 65 101s65-53 65-101c0-36-29-64-65-64Z" fill="#6eaf6b"/><circle cx="160" cy="113" r="32" fill="#e8f6c9"/><path d="M145 114h30M160 99v30" stroke="#78b873" strokeWidth="6" strokeLinecap="round"/><circle cx="143" cy="80" r="5" fill="#fff" opacity=".6"/></>
  else if (step === 1) drawing = <g transform={`translate(160 128) scale(${scale}) translate(-160 -128)`}><path d="M124 80c-3-17 8-29 21-33 21 10 37 2 55 14 25 15 31 50 20 81-10 31-31 50-61 50-31 0-54-21-63-53-7-26 0-48 28-59Z" fill="#ffbc69" stroke="#e89049" strokeWidth="4"/><path d="M162 68c2-18 15-27 31-25-7 19-19 26-31 25Z" fill="#65a75c"/><circle cx="133" cy="117" r="5" fill="#314636"/><circle cx="183" cy="117" r="5" fill="#314636"/><path d="M144 140q16 16 30 0" fill="none" stroke="#314636" strokeWidth="5" strokeLinecap="round"/>{Array.from({ length: 6 }, (_, i) => <circle key={i} cx={100 + i * 23} cy={186 - (i % 2) * 13} r="7" fill="#ffd66d" opacity={i < pieces ? 1 : .18}/>)}</g>
  else if (step === 2) drawing = <><path d="M75 150c19-39 52-63 100-65 36-2 59 11 72 32-7 44-39 69-87 72-40 2-68-12-85-39Z" fill="#62ab70" stroke="#408955" strokeWidth="4"/><path d="M84 149c42-32 98-41 154-30" fill="none" stroke="#b5d990" strokeWidth="7" strokeLinecap="round"/>{Array.from({ length: 6 }, (_, i) => <circle key={i} cx={107 + i * 21} cy={140 - Math.sin(i / 5 * Math.PI) * 15} r={i < pieces ? 13 : 8} fill={i < pieces ? '#d3e69c' : '#a5c7a0'} stroke="#4b9159" strokeWidth="3" style={{ transition: 'r .25s ease, fill .25s ease' }}/>)}</>
  else if (step === 3) drawing = <><path d="M84 173c0-56 33-91 76-91s76 35 76 91Z" fill="#d6a968" stroke="#a47b4b" strokeWidth="5"/><path d="M95 169c4-44 30-75 65-75s61 31 65 75Z" fill="#f7e4b5"/>{Array.from({ length: 6 }, (_, i) => <ellipse key={i} cx={111 + i * 19} cy={146 - (i % 2) * 18} rx="8" ry="13" transform={`rotate(${i * 21} ${111 + i * 19} ${146 - (i % 2) * 18})`} fill={i < pieces ? '#e5b967' : '#f3deb0'} stroke="#d3a15b" strokeWidth="2"/>)}</>
  else if (step === 4) drawing = <g transform={`translate(160 127) scale(${scale}) translate(-160 -127)`}><path d="M160 55c-49 0-74 47-74 91 0 36 31 61 74 61s74-25 74-61c0-44-25-91-74-91Z" fill="#4c9c61" stroke="#39804b" strokeWidth="5"/><path d="M160 70c-37 0-59 39-59 76 0 27 25 47 59 47s59-20 59-47c0-37-22-76-59-76Z" fill="#e5efab"/><circle cx="160" cy="145" r={25 + fraction * 14} fill="#ad7958" stroke="#895b44" strokeWidth="4" style={{ transition: 'r .25s ease' }}/><circle cx="135" cy="101" r="4" fill="#36543c"/><circle cx="185" cy="101" r="4" fill="#36543c"/></g>
  else drawing = <><circle cx="160" cy="130" r="70" fill="#b7dc86"/><path d="M160 174c-26-28-37-54-18-66 12-7 21 0 27 11 8-13 23-16 32-6 17 18-4 42-41 61Z" fill="#f08f85"/><path d="M162 97c-4-24 10-40 35-42-5 22-17 35-35 42Z" fill="#5eae69"/><circle cx="134" cy="129" r="5" fill="#385144"/><circle cx="185" cy="129" r="5" fill="#385144"/></>
  return <div className={`goal-art goal-art-${step}`} style={{ '--goal-color': config.color } as React.CSSProperties}><svg viewBox="0 0 320 230" role="img" aria-label={`Ilustração interativa de ${config.label.toLowerCase()}`}><title>{config.label}: desenho que muda conforme a meta</title>{center}{drawing}</svg>{config.field && <div className="goal-art-meter"><span style={{ width: `${fraction * 100}%` }}/></div>}</div>
}

export default function ProfileWizard({ profile, save, submitLabel }: { profile: Profile; save: (profile: Profile) => void | Promise<void>; submitLabel: string }) {
  const [draft, setDraft] = useState(profile)
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const config = steps[step]
  const setText = (key: keyof Profile, value: string) => setDraft(current => ({ ...current, [key]: value }))
  const setNumber = (key: GoalKey | 'people', value: number) => setDraft(current => ({ ...current, [key]: value }))
  const validate = () => {
    if (!draft.name.trim() || !draft.city.trim()) return 'Informe seu nome e sua cidade na primeira aba.'
    if (draft.cep && !/^\d{8}$/.test(draft.cep)) return 'O CEP precisa ter 8 números.'
    if (!Number.isInteger(draft.people) || draft.people < 1 || draft.people > 12) return 'Informe de 1 a 12 pessoas no plano.'
    for (const item of steps) if (item.field && (!Number.isFinite(draft[item.field]) || draft[item.field] < (item.min || 0) || draft[item.field] > (item.max || 0))) return `Revise a meta de ${item.label.toLowerCase()}.`
    return ''
  }
  useEffect(() => () => { if (advanceTimer.current) clearTimeout(advanceTimer.current) }, [step])
  const next = () => { if (advanceTimer.current) clearTimeout(advanceTimer.current); const problem = validate(); if (problem) { setError(problem); if (step !== 0 && /primeira aba|CEP|pessoas/.test(problem)) setStep(0); return } setError(''); setStep(index => Math.min(steps.length - 1, index + 1)) }
  const scheduleNext = () => { if (step >= steps.length - 1) return; if (advanceTimer.current) clearTimeout(advanceTimer.current); advanceTimer.current = setTimeout(() => next(), 650) }
  const locationBlur = (event: React.FocusEvent<HTMLInputElement>) => { if (event.relatedTarget instanceof HTMLElement && event.relatedTarget.closest('.wizard-input-grid')) return; if (draft.name.trim() && draft.city.trim()) scheduleNext() }
  const submit = async () => { const problem = validate(); if (problem) { setError(problem); return } setSaving(true); setError(''); try { await save({ ...draft, name: draft.name.trim(), city: draft.city.trim() }) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Não foi possível salvar seu perfil.') } finally { setSaving(false) } }
  return <div className="profile-wizard">
    <div className="wizard-content">
      <section className="wizard-fields" aria-live="polite">
        <div className="wizard-progress"><span>ETAPA {step + 1} DE {steps.length}</span><div role="progressbar" aria-label="Progresso do perfil" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={steps.length}><span style={{ width: `${(step + 1) / steps.length * 100}%` }}/></div></div>
        <span className="wizard-step-icon"><config.icon size={24}/></span>
        <h2>{config.title}</h2>
        <p>{config.description}</p>
        {step === 0 && <div className="wizard-input-grid">
          <label>Seu nome<input value={draft.name} onChange={event => setText('name', event.target.value)} onBlur={locationBlur} autoComplete="name"/></label>
          <label>Cidade<input value={draft.city} onChange={event => setText('city', event.target.value)} onBlur={locationBlur} placeholder="Ex.: Campinas" autoComplete="address-level2"/></label>
          <label>CEP <small>(opcional)</small><input value={draft.cep} onChange={event => setText('cep', event.target.value.replace(/\D/g, '').slice(0, 8))} onBlur={locationBlur} placeholder="00000000" inputMode="numeric" autoComplete="postal-code"/></label>
          <label>Pessoas no plano<input type="number" min="1" max="12" value={draft.people} onChange={event => setNumber('people', Number(event.target.value))} onBlur={locationBlur} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); scheduleNext() } }}/></label>
        </div>}
        {config.field && <div className="wizard-goal-input">
          <label htmlFor={`goal-${config.field}`}>Meta diária</label>
          <div className="wizard-goal-value"><input id={`goal-${config.field}`} type="number" min={config.min} max={config.max} value={draft[config.field]} onChange={event => setNumber(config.field!, Number(event.target.value))} onBlur={scheduleNext} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); scheduleNext() } }}/><strong>{config.unit}</strong></div>
          <input type="range" min={config.min} max={config.max} step={config.field === 'calories' ? 50 : 5} value={Math.max(config.min || 0, Math.min(config.max || 0, draft[config.field]))} onChange={event => setNumber(config.field!, Number(event.target.value))} onPointerUp={scheduleNext} onTouchEnd={scheduleNext} onKeyUp={event => { if (event.key.startsWith('Arrow')) scheduleNext() }} style={{ '--range-progress': `${(draft[config.field] - (config.min || 0)) / ((config.max || 1) - (config.min || 0)) * 100}%`, '--goal-color': config.color } as React.CSSProperties} aria-label={`Ajustar ${config.label.toLowerCase()}`}/>
          <div className="wizard-range-labels"><span>{config.min} {config.unit}</span><span>{config.max} {config.unit}</span></div>
          <small>O desenho muda com sua escolha. A próxima pergunta aparece após o ajuste.</small>
        </div>}
        {step === 5 && <div className="wizard-preferences">
          <label>Seu objetivo<input value={draft.goal} onChange={event => setText('goal', event.target.value)} placeholder="Ex.: comer melhor"/></label>
          <label>Alergias e restrições <small>(opcional)</small><input value={draft.allergies} onChange={event => setText('allergies', event.target.value)} placeholder="Ex.: lactose, amendoim"/></label>
          <label>Preferências alimentares <small>(opcional)</small><input value={draft.preferences} onChange={event => setText('preferences', event.target.value)} placeholder="Ex.: refeições rápidas, vegetariano"/></label>
        </div>}
        {error && <p className="wizard-error" role="alert">{error}</p>}
        <div className="wizard-actions">
          {step > 0 && <button type="button" className="button outlined" onClick={() => { setStep(index => index - 1); setError('') }}><ArrowLeft size={17}/> Voltar</button>}
          {step < steps.length - 1 ? <button type="button" className="button primary" onClick={next}>Continuar <ArrowRight size={17}/></button> : <button type="button" className="button primary" disabled={saving} onClick={submit}>{saving ? 'Salvando...' : submitLabel} <Check size={17}/></button>}
        </div>
      </section>
      <GoalArt step={step} value={config.field ? draft[config.field] : 0}/>
    </div>
  </div>
}
