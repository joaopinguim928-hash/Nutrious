import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { BrowserMultiFormatReader, type IScannerControls } from '@zxing/browser'
import { Apple, ArrowRight, Barcode, BookOpen, CalendarDays, Camera, Check, ChevronDown, ChevronRight, CircleHelp, ClipboardList, Home, Leaf, LoaderCircle, MapPin, MessageCircle, Minus, Phone, Plus, Search, Send, Settings2, ShoppingBasket, Sparkles, Trash2, WandSparkles, X } from 'lucide-react'
import { appwriteReady, askAssistantDetailed, findOffers, findProduct, generatePlan, getCurrentUser, liveMode, loadData, register, saveData, signIn, signOut } from './api'
import { dayMacros, foods, iconFor, initialData, makeDemoPlan, matchIngredient, mealMacros, shoppingNeeds } from './data'
import type { AppData, DayPlan, Meal, Offer, PantryItem, Profile } from './data'
import type { AppwriteUser, ChatMessage } from './api'
import VoiceCall from './VoiceCall'
import RecordedVoiceCall from './RecordedVoiceCall'

type Tab = 'home' | 'plan' | 'pantry' | 'shopping' | 'chat'
const tabs: { id: Tab; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Início', icon: Home }, { id: 'plan', label: 'Cardápio', icon: BookOpen },
  { id: 'pantry', label: 'Despensa', icon: ClipboardList }, { id: 'shopping', label: 'Compras', icon: ShoppingBasket },
  { id: 'chat', label: 'Assistente', icon: MessageCircle }
]
const fmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const dateLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '')

function Mango({ size = 140 }: { size?: number }) {
  return <svg className="mascot" width={size} height={size} viewBox="0 0 170 170" role="img" aria-label="Manga sorridente, mascote do NutriPomar">
    <ellipse cx="85" cy="154" rx="51" ry="10" fill="#c4d19d" opacity=".55"/>
    <path d="M90 36c2-17 15-25 32-22-5 17-18 24-32 22Z" fill="#5baa54"/><path d="M84 38C82 28 76 22 67 17" stroke="#396f37" strokeWidth="7" strokeLinecap="round" fill="none"/>
    <path d="M30 84C30 49 52 30 88 30c33 0 55 22 55 54 0 35-23 66-57 66-34 0-56-29-56-66Z" fill="#ffb652"/>
    <path d="M37 100c4 21 17 41 38 47-27-4-44-25-45-53Z" fill="#ed8e49" opacity=".5"/><circle cx="59" cy="82" r="5" fill="#283e31"/><circle cx="107" cy="82" r="5" fill="#283e31"/>
    <path d="M69 106q18 19 35 0" fill="none" stroke="#283e31" strokeWidth="5" strokeLinecap="round"/><ellipse cx="48" cy="99" rx="10" ry="5" fill="#ee8266" opacity=".6"/><ellipse cx="118" cy="99" rx="10" ry="5" fill="#ee8266" opacity=".6"/>
    <path d="M29 98Q15 91 11 77M143 97q15-4 18-18" fill="none" stroke="#e89448" strokeWidth="9" strokeLinecap="round"/><path d="M66 142q-6 11-8 18m45-18q7 11 9 18" stroke="#d98742" strokeWidth="8" strokeLinecap="round"/>
  </svg>
}

function Broccoli() {
  return <svg className="mascot" width="112" height="112" viewBox="0 0 140 140" role="img" aria-label="Brócolis sorridente">
    <ellipse cx="70" cy="130" rx="39" ry="7" fill="#b6cf8a" opacity=".6"/><path d="M55 84h30l-5 42H60Z" fill="#85bc6a"/>
    <circle cx="48" cy="62" r="31" fill="#68b869"/><circle cx="83" cy="54" r="36" fill="#57aa58"/><circle cx="103" cy="74" r="27" fill="#6bbf69"/><circle cx="37" cy="83" r="23" fill="#72c373"/>
    <ellipse cx="56" cy="81" rx="4" ry="6" fill="#244631"/><ellipse cx="85" cy="81" rx="4" ry="6" fill="#244631"/><path d="M63 99q8 9 17 0" stroke="#244631" strokeWidth="4" strokeLinecap="round" fill="none"/>
  </svg>
}

function Progress({ value, max, color = 'green' }: { value: number; max: number; color?: string }) {
  return <div className="progress"><span className={color} style={{ width: `${Math.min(100, max > 0 ? value / max * 100 : 0)}%` }}/></div>
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <div className="modal-backdrop" onMouseDown={onClose}><div className="modal" onMouseDown={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}><div className="modal-heading"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={21}/></button></div>{children}</div></div>
}

function Auth({ onDemo, onAuth }: { onDemo: () => void; onAuth: (user: AppwriteUser) => void }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [signup, setSignup] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setMessage('')
    try { onAuth(signup ? await register(email, password) : await signIn(email, password)) }
    catch (error) { setMessage((error as Error).message) }
    finally { setBusy(false) }
  }
  return <main className="auth-shell"><section className="auth-hero"><div className="brand brand-large"><span className="brand-icon"><Apple size={24}/></span>NutriPomar<span className="brand-dot">.</span></div><Mango size={210}/><h1>Comer bem pode ser uma aventura.</h1><p>Cardápios, despensa e compras em um lugar mais leve.</p></section><section className="auth-card"><div className="eyebrow">BEM-VINDO AO POMAR</div><h2>{signup ? 'Crie sua conta' : 'Entre na sua conta'}</h2><p>Seu plano alimentar começa aqui.</p><form onSubmit={submit}><label>E-mail<input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="voce@exemplo.com"/></label><label>Senha<input type="password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} placeholder="Mínimo de 8 caracteres"/></label><button className="button primary full" disabled={busy}>{busy ? 'Aguarde...' : signup ? 'Criar conta' : 'Entrar'} <ArrowRight size={18}/></button></form>{message && <p className="notice">{message}</p>}<button className="text-button" onClick={() => { setSignup(!signup); setMessage('') }}>{signup ? 'Já tenho conta' : 'Ainda não tenho conta'}</button><button className="text-button demo-link" onClick={onDemo}>Explorar demonstração</button></section></main>
}

export default function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [data, setData] = useState<AppData>(() => { try { return JSON.parse(localStorage.getItem('nutripomar-demo') || '') } catch { return initialData } })
  const [user, setUser] = useState<AppwriteUser | null>(null)
  const [authLoading, setAuthLoading] = useState(appwriteReady)
  const [demoOverride, setDemoOverride] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [modal, setModal] = useState<'profile' | 'add' | 'scan' | 'recipe' | null>(null)
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null)
  const [dayIndex, setDayIndex] = useState(0)
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState(false)
  const [planError, setPlanError] = useState('')
  const [offers, setOffers] = useState<Offer[]>([])
  const [searchedItems, setSearchedItems] = useState<string[]>([])
  const [offerSearched, setOfferSearched] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: 'assistant', content: 'Oi! Sou a Mila, sua companhia no pomar. Pergunte sobre alimentos, receitas ou como usar o app. 🍊' }])
  const demo = !liveMode || demoOverride
  const plan = data.plan.length ? data.plan : makeDemoPlan()
  const currentDay = plan[Math.min(dayIndex, plan.length - 1)]
  const currentMacros = dayMacros(currentDay)
  const needs = useMemo(() => shoppingNeeds(data), [data])
  const doneNeeds = needs.filter(n => data.checked.includes(n.name)).length

  useEffect(() => { if (!appwriteReady) { setLoaded(true); return } getCurrentUser().then(setUser).catch(() => setUser(null)).finally(() => setAuthLoading(false)) }, [])
  useEffect(() => { if (demo) { localStorage.setItem('nutripomar-demo', JSON.stringify(data)); setLoaded(true) } }, [data, demo])
  useEffect(() => { if (!user || demo) return; setLoaded(false); setLoadError(''); loadData(user.$id).then(saved => { if (saved) setData(saved); else setData({ ...initialData, pantry: [], profile: { ...initialData.profile, name: user.name || user.email.split('@')[0] || 'Você' } }); setLoaded(true) }).catch(e => setLoadError((e as Error).message)) }, [user?.$id, demo, loadAttempt])
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => { if (!loaded || !user || demo) return; clearTimeout(saveTimer.current); saveTimer.current = setTimeout(() => saveData(user.$id, data).catch(e => showToast(`Erro ao salvar: ${e.message}`)), 650); return () => clearTimeout(saveTimer.current) }, [data, loaded, user?.$id, demo])
  function showToast(message: string) { setToast(message); window.setTimeout(() => setToast(''), 4800) }
  function update(fn: (d: AppData) => AppData) { setData(prev => fn(prev)) }
  function openRecipe(meal: Meal) { setSelectedMeal(meal); setModal('recipe') }
  async function regenerate() {
    setBusy(true); setPlanError('')
    try { const newPlan = demo ? makeDemoPlan(new Date(Date.now() + 86400000)) : await generatePlan(data.profile); update(d => ({ ...d, plan: newPlan, checked: [] })); setDayIndex(0); showToast(demo ? 'Cardápio de exemplo atualizado.' : 'Novo cardápio pronto!') }
    catch (e) { setPlanError((e as Error).message) } finally { setBusy(false) }
  }
  async function searchPrices() {
    if (!data.profile.city.trim()) { setModal('profile'); showToast('Informe sua cidade no perfil.'); return }
    setBusy(true); setOfferSearched(false)
    try {
      const items = needs.filter(n => !data.checked.includes(n.name)).map(n => n.name)
      if (!items.length) { showToast('Não há itens pendentes para pesquisar.'); return }
      const result = demo ? [] : (await Promise.all(Array.from({ length: Math.ceil(items.length / 8) }, (_, i) => findOffers(items.slice(i * 8, i * 8 + 8), data.profile.city, data.profile.cep)))).flat()
      setOffers(result); setSearchedItems(items); setOfferSearched(true)
      showToast(demo ? 'Conecte Appwrite, Cloudflare e Tavily para consultar preços reais.' : `${result.length} oferta(s) encontrada(s).`)
    }
    catch (e) { showToast((e as Error).message) } finally { setBusy(false) }
  }
  if (!demo && user && loadError) return <div className="loading-screen load-error"><strong>Não foi possível carregar seus dados.</strong><span>{loadError}</span><button className="button primary" onClick={() => setLoadAttempt(n => n + 1)}>Tentar novamente</button><button className="text-button" onClick={() => signOut().then(() => setUser(null))}>Sair da conta</button></div>
  if (authLoading || (!demo && user && !loaded)) return <div className="loading-screen"><LoaderCircle className="spin" size={28}/> Preparando seu pomar...</div>
  if (!demo && !user) return <Auth onDemo={() => setDemoOverride(true)} onAuth={u => { setLoaded(false); setLoadError(''); setUser(u) }}/>
  return <div className="app-shell">

    <div className="main-wrap"><header className="topbar"><div className="mobile-brand"><span className="brand-icon"><Apple size={20}/></span>NutriPomar<span className="brand-dot">.</span></div><div className="topbar-right">{demo && <span className="demo-pill">Modo demonstração</span>}<button className="location" onClick={() => setModal('profile')}><MapPin size={16}/>{data.profile.city || 'Sua cidade'}<ChevronDown size={15}/></button><button className="avatar" onClick={() => setModal('profile')} aria-label="Abrir perfil">{data.profile.name[0]?.toUpperCase() || 'V'}</button></div></header>
      <main className="content">
        {tab === 'home' && <HomeScreen data={data} currentDay={currentDay} currentMacros={currentMacros} needsCount={needs.length} onPlan={() => setTab('plan')} onPantry={() => setTab('pantry')} onShopping={() => setTab('shopping')} onScan={() => setModal('scan')} onRecipe={openRecipe} onProfile={() => setModal('profile')}/>}
        {tab === 'plan' && <PlanScreen data={data} dayIndex={dayIndex} setDayIndex={setDayIndex} onRecipe={openRecipe} regenerate={regenerate} busy={busy} error={planError} onProfile={() => setModal('profile')}/>}
        {tab === 'pantry' && <PantryScreen data={data} update={update} onAdd={() => setModal('add')} onScan={() => setModal('scan')}/>}
        {tab === 'shopping' && <ShoppingScreen needs={needs} checked={data.checked} toggle={name => update(d => ({ ...d, checked: d.checked.includes(name) ? d.checked.filter(x => x !== name) : [...d.checked, name] }))} offers={offers} searched={offerSearched} searchedItems={searchedItems} search={searchPrices} busy={busy} profile={data.profile} onProfile={() => setModal('profile')}/>}
        {tab === 'chat' && <ChatScreen messages={messages} setMessages={setMessages} data={data} demo={demo}/>}
      </main></div>
    <nav className="bottom-nav" aria-label="Abas principais">{tabs.map(t => <button key={t.id} className={tab === t.id ? 'active' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}><t.icon size={21}/><span>{t.label}</span></button>)}</nav>
    {modal === 'profile' && <ProfileModal profile={data.profile} save={profile => { update(d => ({ ...d, profile })); setModal(null); showToast('Perfil salvo!') }} close={() => setModal(null)} signOut={user && !demo ? () => { signOut().then(() => setUser(null)).catch(e => showToast(e.message)) } : undefined}/>}
    {modal === 'add' && <AddModal close={() => setModal(null)} add={item => { update(d => ({ ...d, pantry: [...d.pantry, item] })); setModal(null); showToast('Item adicionado à despensa!') }}/>}
    {modal === 'scan' && <ScanModal close={() => setModal(null)} add={item => { update(d => ({ ...d, pantry: [...d.pantry, item] })); setModal(null); showToast('Produto adicionado à despensa!') }}/>}
    {modal === 'recipe' && selectedMeal && <RecipeModal meal={selectedMeal} close={() => setModal(null)}/>}
    {toast && <div className="toast" role="status">{toast}<button onClick={() => setToast('')} aria-label="Fechar aviso"><X size={16}/></button></div>}
    <span className="sr-only">{doneNeeds} itens marcados na lista de compras</span>
  </div>
}

function SectionTitle({ eyebrow, title, action, onAction }: { eyebrow?: string; title: string; action?: string; onAction?: () => void }) { return <div className="section-head"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2>{title}</h2></div>{action && <button className="section-action" onClick={onAction}>{action}<ArrowRight size={16}/></button>}</div> }

function HomeScreen({ data, currentDay, currentMacros, needsCount, onPlan, onPantry, onShopping, onScan, onRecipe, onProfile }: { data: AppData; currentDay: DayPlan; currentMacros: ReturnType<typeof dayMacros>; needsCount: number; onPlan: () => void; onPantry: () => void; onShopping: () => void; onScan: () => void; onRecipe: (m: Meal) => void; onProfile: () => void }) {
  const targets = [{ label: 'Proteínas', current: currentMacros.macros.protein, target: data.profile.protein, color: 'orange' }, { label: 'Carboidratos', current: currentMacros.macros.carbs, target: data.profile.carbs, color: 'green' }, { label: 'Gorduras', current: currentMacros.macros.fat, target: data.profile.fat, color: 'purple' }]
  return <><div className="welcome-line"><span>DOMINGO FICA MAIS LEVE POR AQUI</span><button onClick={onProfile}><Settings2 size={17}/> Ajustar metas</button></div><section className="hero"><div className="hero-copy"><div className="hero-badge"><Sparkles size={15}/> SEU DIA NO POMAR</div><h1>Olá, {data.profile.name.split(' ')[0]}!<br/><em>Vamos comer bem?</em></h1><p>Um cardápio gostoso, compras mais simples e uma ajudinha sempre que precisar.</p><button className="button dark" onClick={onPlan}>Ver meu cardápio <ArrowRight size={18}/></button></div><div className="hero-art"><div className="hero-circle one"/><div className="hero-circle two"/><span className="floating-fruit apple">🍓</span><Mango size={230}/><div className="floating-note">Hoje vai ser<br/><strong>delicioso!</strong> ✨</div></div></section><div className="dashboard-grid"><section className="card daily-card"><SectionTitle eyebrow="EQUILÍBRIO DO DIA" title="Seu resumo de hoje"/><div className="calorie-row"><div className="calorie-ring" style={{ '--pct': `${Math.min(100, currentMacros.macros.kcal / data.profile.calories * 100)}%` } as React.CSSProperties}><div><strong>{fmt.format(currentMacros.macros.kcal)}</strong><small>kcal no plano</small></div></div><div className="calorie-detail"><span>Meta diária</span><strong>{fmt.format(data.profile.calories)} kcal</strong><p>{currentMacros.complete ? 'Estimativa baseada nos ingredientes.' : 'Alguns ingredientes estão sem dados.'}</p></div></div><div className="macro-list">{targets.map(t => <div key={t.label} className="macro-line"><div><strong>{t.label}</strong><span>{fmt.format(t.current)} / {fmt.format(t.target)} g</span></div><Progress value={t.current} max={t.target} color={t.color}/></div>)}</div></section><section className="card quick-card"><SectionTitle eyebrow="TUDO NO LUGAR" title="Seu pomar em ordem"/><button className="quick-row" onClick={onPantry}><span className="quick-icon lilac"><ClipboardList size={24}/></span><span><strong>Minha despensa</strong><small>{data.pantry.length} itens guardados</small></span><ChevronRight size={18}/></button><button className="quick-row" onClick={onShopping}><span className="quick-icon apricot"><ShoppingBasket size={24}/></span><span><strong>Lista de compras</strong><small>{needsCount} itens para completar a semana</small></span><ChevronRight size={18}/></button><button className="quick-row" onClick={onScan}><span className="quick-icon lime"><Barcode size={24}/></span><span><strong>Escanear produto</strong><small>Descubra o que tem no rótulo</small></span><ChevronRight size={18}/></button></section></div><section className="today-section"><SectionTitle eyebrow="PREPARADO COM CARINHO" title="No cardápio de hoje" action="Ver semana" onAction={onPlan}/><div className="meal-grid">{currentDay.meals.map(m => <MealCard key={m.id} meal={m} onClick={() => onRecipe(m)}/>)}</div></section></>
}

function MealCard({ meal, onClick }: { meal: Meal; onClick: () => void }) { const n = mealMacros(meal); return <button className="meal-card" onClick={onClick}><div className={`meal-visual ${meal.color}`}><span className="meal-emoji">{meal.emoji}</span><span className="meal-time">{meal.minutes} min</span></div><div className="meal-info"><span className="meal-slot">{meal.slot}</span><strong>{meal.title}</strong><div><span>{n.complete ? `${fmt.format(n.macros.kcal)} kcal` : 'Dados parciais'}</span><span className="meal-open"><ArrowRight size={17}/></span></div></div></button> }

function PlanScreen({ data, dayIndex, setDayIndex, onRecipe, regenerate, busy, error, onProfile }: { data: AppData; dayIndex: number; setDayIndex: (n: number) => void; onRecipe: (m: Meal) => void; regenerate: () => void; busy: boolean; error: string; onProfile: () => void }) {
  const day = data.plan[dayIndex] || data.plan[0], summary = dayMacros(day)
  return <><div className="page-header"><div><span className="eyebrow">SEU PLANO ALIMENTAR</span><h1>Cardápio da semana <span>🍽️</span></h1><p>Uma semana saborosa, organizada do seu jeito.</p></div><button className="button primary" onClick={regenerate} disabled={busy}>{busy ? <LoaderCircle className="spin" size={18}/> : <WandSparkles size={18}/>} Gerar novo plano</button></div>{busy && <div className="plan-feedback" role="status"><LoaderCircle className="spin" size={18}/> Mila está montando sua semana. Isso pode levar alguns segundos...</div>}{error && <div className="plan-feedback error" role="alert"><CircleHelp size={18}/><span>{error}</span><button onClick={regenerate}>Tentar de novo</button></div>}<div className="planner-layout"><div className="planner-main"><div className="day-strip">{data.plan.map((d, i) => <button key={d.date} className={i === dayIndex ? 'selected' : ''} onClick={() => setDayIndex(i)}><span>{new Date(`${d.date}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}</span><strong>{new Date(`${d.date}T12:00:00`).getDate()}</strong></button>)}</div><div className="day-heading"><div><span className="eyebrow">{dateLabel(day.date).toUpperCase()}</span><h2>Refeições do dia</h2></div><span className="small-pill"><CalendarDays size={15}/> 3 refeições</span></div><div className="plan-meals">{day.meals.map(m => <button className="plan-meal" key={m.id} onClick={() => onRecipe(m)}><div className={`plan-meal-art ${m.color}`}>{m.emoji}</div><div><span className="eyebrow">{m.slot.toUpperCase()}</span><strong>{m.title}</strong><small>{m.ingredients.length} ingredientes · {m.minutes} min</small></div><div className="plan-meal-kcal"><strong>{fmt.format(mealMacros(m).macros.kcal)} kcal</strong><ChevronRight size={18}/></div></button>)}</div></div><aside className="plan-side"><div className="card goal-card"><div className="goal-icon"><Leaf size={23}/></div><h3>Seu dia, em números</h3><p>Estimativa calculada pelos ingredientes das receitas.</p><div className="goal-row"><span>Calorias</span><strong>{fmt.format(summary.macros.kcal)} / {fmt.format(data.profile.calories)} kcal</strong></div><Progress value={summary.macros.kcal} max={data.profile.calories}/>{([['Proteínas', 'protein'], ['Carboidratos', 'carbs'], ['Gorduras', 'fat']] as const).map(([label, key]) => <div className="goal-row" key={key}><span>{label}</span><strong>{fmt.format(summary.macros[key])} / {fmt.format(data.profile[key])} g</strong></div>)}{!summary.complete && <p className="note">Há dados nutricionais ausentes.</p>}<button className="text-link" onClick={onProfile}>Editar minhas metas <ArrowRight size={16}/></button></div><div className="side-tip"><Broccoli/><strong>Dica do pomar</strong><span>Você pode ajustar suas metas no perfil antes de gerar outro cardápio.</span></div></aside></div></>
}

function PantryScreen({ data, update, onAdd, onScan }: { data: AppData; update: (fn: (d: AppData) => AppData) => void; onAdd: () => void; onScan: () => void }) {
  const [query, setQuery] = useState('')
  const list = data.pantry.filter(item => item.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()))
  return <><div className="page-header"><div><span className="eyebrow">SEUS INGREDIENTES</span><h1>Minha despensa <span>🥑</span></h1><p>Saiba o que você tem antes de ir às compras.</p></div><div className="header-actions"><button className="button outlined" onClick={onScan}><Barcode size={18}/> Escanear</button><button className="button primary" onClick={onAdd}><Plus size={18}/> Adicionar item</button></div></div><div className="pantry-summary"><span className="quick-icon lime"><ClipboardList size={27}/></span><div><strong>{data.pantry.length} itens na sua despensa</strong><p>As quantidades são descontadas automaticamente da lista de compras.</p></div><span className="pantry-decor">🌱</span></div><div className="search-box"><Search size={19}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar ingrediente..."/></div><div className="pantry-grid">{list.map(item => <div className="pantry-item" key={item.id}><span className="pantry-emoji">{item.emoji}</span><div className="pantry-item-name"><strong>{item.name}</strong><small>{item.barcode ? `Código ${item.barcode}` : 'Adicionado manualmente'}</small></div><div className="quantity-controls"><button aria-label={`Reduzir ${item.name}`} onClick={() => update(d => ({ ...d, pantry: d.pantry.map(p => p.id === item.id ? { ...p, grams: Math.max(0, p.grams - 50) } : p) }))}><Minus size={15}/></button><span>{fmt.format(item.grams)} g</span><button aria-label={`Aumentar ${item.name}`} onClick={() => update(d => ({ ...d, pantry: d.pantry.map(p => p.id === item.id ? { ...p, grams: p.grams + 50 } : p) }))}><Plus size={15}/></button></div><button className="delete-button" aria-label={`Remover ${item.name}`} onClick={() => update(d => ({ ...d, pantry: d.pantry.filter(p => p.id !== item.id) }))}><Trash2 size={17}/></button></div>)}</div>{!list.length && <div className="empty-state"><span>🥬</span><h3>Nada por aqui ainda</h3><p>Adicione um ingrediente ou tente outra busca.</p></div>}</>
}

function ShoppingScreen({ needs, checked, toggle, offers, searched, searchedItems, search, busy, profile, onProfile }: { needs: { name: string; grams: number }[]; checked: string[]; toggle: (name: string) => void; offers: Offer[]; searched: boolean; searchedItems: string[]; search: () => void; busy: boolean; profile: Profile; onProfile: () => void }) {
  const missing = searchedItems.filter(item => !offers.some(offer => offer.item === item))
  return <><div className="page-header"><div><span className="eyebrow">COMPRAR COM INTENÇÃO</span><h1>Lista de compras <span>🛒</span></h1><p>O que falta para preparar seu cardápio da semana.</p></div><button className="button primary" onClick={search} disabled={busy || !needs.length}>{busy ? <LoaderCircle size={18} className="spin"/> : <Search size={18}/>} Pesquisar preços</button></div><div className="shopping-layout"><div><div className="shopping-banner"><div className="shopping-banner-icon"><ShoppingBasket size={27}/></div><div><strong>{checked.length} de {needs.length} itens marcados</strong><p>Estoque e receitas já foram considerados.</p></div><span>{needs.length ? Math.round(checked.length / needs.length * 100) : 100}%</span></div><div className="shopping-list"><div className="list-heading"><h2>Ingredientes necessários</h2><span>{needs.length} itens</span></div>{needs.map(n => <button key={n.name} className={`shopping-item ${checked.includes(n.name) ? 'checked' : ''}`} onClick={() => toggle(n.name)}><span className="check-box">{checked.includes(n.name) && <Check size={15}/>}</span><span className="shopping-emoji">{iconFor(n.name)}</span><span className="shopping-name">{n.name}</span><strong>{fmt.format(n.grams)} g</strong></button>)}{!needs.length && <div className="empty-state small"><span>🎉</span><h3>Lista vazia!</h3><p>Sua despensa já cobre o cardápio.</p></div>}</div></div><aside className="offers-side"><div className="card location-card"><div className="location-card-icon"><MapPin size={22}/></div><h3>Preços perto de você</h3><p>Busca de ofertas online em <strong>{profile.city || 'sua cidade'}{profile.cep ? ` · CEP ${profile.cep}` : ''}</strong>.</p><button className="text-link" onClick={onProfile}>Alterar localização <ArrowRight size={16}/></button></div>{searched && <div className="card results-card"><h3>Ofertas encontradas</h3><p>Preços extraídos de resultados públicos. Confira detalhes e entrega na loja.</p>{offers.map((o, i) => <a href={o.url} target="_blank" rel="noopener noreferrer" className="offer" key={`${o.url}-${i}`}><small>{o.item} · {o.store}</small><strong>{o.title}</strong><span>{money.format(o.price)} <ArrowRight size={15}/></span><em>Consultado em {new Date(o.checkedAt).toLocaleString('pt-BR')}</em></a>)}{!offers.length && <div className="no-offers"><CircleHelp size={23}/><strong>Sem ofertas com preço</strong><span>Tente novamente mais tarde ou consulte as lojas da sua região.</span></div>}{missing.length > 0 && <div className="missing-offers"><strong>Itens sem resultado</strong><span>{missing.join(", ")}</span></div>}</div>}</aside></div></>
}

function ChatScreen({ messages, setMessages, data, demo }: { messages: ChatMessage[]; setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>; data: AppData; demo: boolean }) {
  const profile = data.profile
  const [input, setInput] = useState(''), [busy, setBusy] = useState(false), [callOpen, setCallOpen] = useState(false)
  const [callAudio, setCallAudio] = useState<{ streamPromise: Promise<MediaStream>; context: AudioContext } | null>(null)
  const messageList = useRef<HTMLDivElement>(null)
  useEffect(() => { if (messageList.current) messageList.current.scrollTop = messageList.current.scrollHeight }, [messages])
  async function send(text = input) {
    if (!text.trim() || busy) return
    const next = [...messages, { role: 'user' as const, content: text.trim() }]; setMessages(next); setInput(''); setBusy(true)
    try { const reply = demo ? { answer: 'No modo demonstração, a conversa com IA ainda não está conectada. Entre na sua conta para perguntar sobre seu cardápio, despensa, produtos e preços. 🌱' } : await askAssistantDetailed(next, data); setMessages(m => [...m, { role: 'assistant', content: reply.answer, offers: reply.offers }]) }
    catch (e) { setMessages(m => [...m, { role: 'assistant', content: `Não consegui responder agora: ${(e as Error).message}` }]) } finally { setBusy(false) }
  }
  function startCall() {
    const webkit = /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent))
    if (webkit && navigator.mediaDevices?.getUserMedia && 'MediaRecorder' in window && 'AudioContext' in window) {
      const context = new AudioContext()
      void context.resume()
      const streamPromise = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      setCallAudio({ context, streamPromise })
    } else setCallAudio(null)
    // Safari exige que a síntese de voz seja ativada diretamente pelo toque.
    if ('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) {
      try {
        const primer = new SpeechSynthesisUtterance(' ')
        primer.volume = 0
        window.speechSynthesis.speak(primer)
        window.speechSynthesis.resume()
      } catch { /* A chamada ainda pode oferecer reprodução manual. */ }
    }
    setCallOpen(true)
  }
  return <><div className="page-header"><div><span className="eyebrow">PODE PERGUNTAR</span><h1>Sua assistente <span>✨</span></h1><p>Uma conversa leve sobre alimentação e seu planejamento.</p></div><button className="button primary voice-start" onClick={startCall} disabled={demo} title={demo ? "Entre na conta para usar a chamada" : undefined}><Phone size={18}/> Ligar para Mila</button></div><div className="chat-layout"><div className="chat-panel"><div className="chat-header"><div className="chat-avatar"><img src="/brocolis-falante.webp" alt="Mila, brócolis animado"/></div><div><strong>Mila, do NutriPomar</strong><small><span className="online-dot"/> Aqui para ajudar</small></div></div><div className="chat-messages" ref={messageList}>{messages.map((m, i) => <div key={i} className={`chat-message ${m.role}`}><div className="chat-bubble">{m.content}{m.offers?.length ? <div className="chat-offers">{m.offers.map((offer, index) => <a key={`${offer.url}-${index}`} href={offer.url} target="_blank" rel="noopener noreferrer"><strong>{offer.item} · {offer.store}</strong><span>{money.format(offer.price)} · Consultado em {new Date(offer.checkedAt).toLocaleString('pt-BR')}</span></a>)}</div> : null}</div></div>)}{busy && <div className="chat-message assistant"><div className="chat-bubble typing"><span/><span/><span/></div></div>}</div><form className="chat-input" onSubmit={e => { e.preventDefault(); send() }}><input value={input} onChange={e => setInput(e.target.value)} placeholder="Escreva sua pergunta..." aria-label="Sua pergunta"/><button disabled={!input.trim() || busy} aria-label="Enviar pergunta"><Send size={20}/></button></form></div><aside className="suggestions"><div className="card"><div className="suggestions-icon"><Sparkles size={22}/></div><h3>Por onde começar?</h3><p>Toque em uma sugestão para conversar comigo.</p>{['O que tenho na despensa?', 'O que falta comprar para meu cardápio?', 'Pesquise o preço da banana na minha cidade', 'Consulte um produto pelo código de barras'].map(q => <button key={q} onClick={() => send(q)}>{q}<ArrowRight size={15}/></button>)}</div><div className="chat-disclaimer"><CircleHelp size={18}/> A assistente fornece informações gerais e não substitui orientação profissional individual.</div></aside></div>{callOpen && (callAudio ? <RecordedVoiceCall profile={profile} data={data} audio={callAudio} onClose={() => setCallOpen(false)}/> : <VoiceCall profile={profile} data={data} onClose={() => setCallOpen(false)}/>)}</>
}

function ProfileModal({ profile, save, close, signOut }: { profile: Profile; save: (p: Profile) => void; close: () => void; signOut?: () => void }) {
  const [p, setP] = useState(profile)
  const field = (key: keyof Profile, value: string) => setP(v => ({ ...v, [key]: ['people', 'calories', 'protein', 'carbs', 'fat'].includes(key) ? Number(value) : value }))
  return <Modal title="Meu perfil e metas" onClose={close}><form className="form-grid" onSubmit={e => { e.preventDefault(); save(p) }}><label className="wide">Seu nome<input value={p.name} onChange={e => field('name', e.target.value)} required/></label><label>Cidade<input value={p.city} onChange={e => field('city', e.target.value)} required/></label><label>CEP<input value={p.cep} onChange={e => field('cep', e.target.value.replace(/\D/g, '').slice(0, 8))} inputMode="numeric" placeholder="00000000"/></label><label>Pessoas no plano<input type="number" min="1" max="12" value={p.people} onChange={e => field('people', e.target.value)}/></label><label>Meta de calorias / dia<input type="number" min="500" max="6000" value={p.calories} onChange={e => field('calories', e.target.value)}/></label><label>Proteínas (g/dia)<input type="number" min="0" max="500" value={p.protein} onChange={e => field('protein', e.target.value)}/></label><label>Carboidratos (g/dia)<input type="number" min="0" max="800" value={p.carbs} onChange={e => field('carbs', e.target.value)}/></label><label>Gorduras (g/dia)<input type="number" min="0" max="300" value={p.fat} onChange={e => field('fat', e.target.value)}/></label><label className="wide">Objetivo<input value={p.goal} onChange={e => field('goal', e.target.value)} placeholder="Ex.: comer melhor"/></label><label className="wide">Alergias e restrições<input value={p.allergies} onChange={e => field('allergies', e.target.value)} placeholder="Ex.: lactose, amendoim"/></label><label className="wide">Preferências<input value={p.preferences} onChange={e => field('preferences', e.target.value)} placeholder="Ex.: refeições rápidas, vegetariano"/></label><button className="button primary full wide" type="submit">Salvar perfil <Check size={18}/></button></form>{signOut && <button className="text-button signout" onClick={() => { signOut(); close() }}>Sair da conta</button>}</Modal>
}

function AddModal({ close, add }: { close: () => void; add: (i: PantryItem) => void }) {
  const [name, setName] = useState(''), [grams, setGrams] = useState(250)
  return <Modal title="Adicionar à despensa" onClose={close}><form className="stack-form" onSubmit={e => { e.preventDefault(); if (name.trim() && grams > 0) add({ id: crypto.randomUUID(), name: name.trim(), grams, emoji: iconFor(name.trim()) }) }}><label>Ingrediente<input list="foods" value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Tomate" required/><datalist id="foods">{Object.keys(foods).map(x => <option value={x} key={x}/>)}</datalist></label><label>Quantidade em gramas<input type="number" min="1" value={grams} onChange={e => setGrams(Number(e.target.value))} required/></label><p className="form-hint">Use o mesmo nome do cardápio para descontar o estoque automaticamente.</p><button className="button primary full">Adicionar ingrediente <Plus size={18}/></button></form></Modal>
}

function ScanModal({ close, add }: { close: () => void; add: (i: PantryItem) => void }) {
  const [barcode, setBarcode] = useState(''), [product, setProduct] = useState<Awaited<ReturnType<typeof findProduct>> | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false), [scanning, setScanning] = useState(false), [grams, setGrams] = useState(100), [ingredient, setIngredient] = useState('')
  const video = useRef<HTMLVideoElement>(null), controls = useRef<IScannerControls | null>(null), lookingUp = useRef(false)
  useEffect(() => () => controls.current?.stop(), [])
  async function lookup(code = barcode) { if (lookingUp.current) return; if (!/^\d{8,14}$/.test(code)) { setError('Digite um código de 8 a 14 dígitos.'); return } lookingUp.current = true; controls.current?.stop(); setScanning(false); setBusy(true); setError(''); setProduct(null); try { const found = await findProduct(code); setProduct(found); setIngredient(matchIngredient(found.product_name || '') || ''); setBarcode(code) } catch (e) { setError((e as Error).message) } finally { lookingUp.current = false; setBusy(false) } }
  async function scan() { setError(''); setScanning(true); await new Promise(requestAnimationFrame); try { const reader = new BrowserMultiFormatReader(); controls.current = await reader.decodeFromVideoDevice(undefined, video.current!, (result) => { if (result) lookup(result.getText()) }) } catch { setError('Não foi possível acessar a câmera. Digite o código abaixo.'); setScanning(false) } }
  const n = product?.nutriments || {}
  const stats = [['Calorias', n['energy-kcal_100g'], 'kcal'], ['Carboidratos', n.carbohydrates_100g, 'g'], ['Proteínas', n.proteins_100g, 'g'], ['Gorduras', n.fat_100g, 'g'], ['Açúcares', n.sugars_100g, 'g'], ['Açúcar adicionado', n['added-sugars_100g'], 'g']] as const
  return <Modal title="Escanear produto" onClose={close}><div className="scan-zone">{scanning ? <video ref={video} muted playsInline/> : <><div className="scan-frame"><Barcode size={62}/></div><strong>Descubra o que tem no rótulo</strong><span>Aponte a câmera para o código de barras ou digite o número.</span></>}<button className="button outlined" onClick={scanning ? () => { controls.current?.stop(); setScanning(false) } : scan}><Camera size={18}/>{scanning ? 'Parar câmera' : 'Abrir câmera'}</button></div><form className="barcode-form" onSubmit={e => { e.preventDefault(); lookup() }}><input value={barcode} onChange={e => setBarcode(e.target.value.replace(/\D/g, ''))} placeholder="Código de barras" inputMode="numeric" aria-label="Código de barras"/><button className="button dark" disabled={busy}>{busy ? <LoaderCircle className="spin" size={18}/> : <Search size={18}/>} Buscar</button></form>{error && <p className="error-text">{error}</p>}{product && <div className="product-result"><div className="product-head"><span className="product-emoji">📦</span><div><small>{product.brands || 'Produto encontrado'}</small><strong>{product.product_name || 'Produto sem nome'}</strong><span>Fonte: Open Food Facts</span></div></div><div className="nutrition-heading">Informação nutricional <span>por 100 g</span></div><div className="nutrition-grid">{stats.map(([label, value, unit]) => <div key={label}><span>{label}</span><strong>{typeof value === 'number' ? `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${unit}` : 'Não informado'}</strong></div>)}</div><label className="scan-quantity">Quantidade na despensa (g)<input type="number" min="1" value={grams} onChange={e => setGrams(Number(e.target.value))}/></label><label className="scan-quantity">Descontar da lista como<select value={ingredient} onChange={e => setIngredient(e.target.value)}><option value="">Não corresponde a um ingrediente</option>{Object.keys(foods).map(name => <option key={name} value={name}>{name}</option>)}</select></label><button className="button primary full" disabled={!Number.isFinite(grams) || grams <= 0} onClick={() => add({ id: crypto.randomUUID(), name: product.product_name || 'Produto', grams, emoji: '📦', ingredient: ingredient || undefined, barcode, nutrition: { kcal: n['energy-kcal_100g'], carbs: n.carbohydrates_100g, protein: n.proteins_100g, fat: n.fat_100g, sugar: n.sugars_100g, addedSugar: n['added-sugars_100g'] }, source: 'Open Food Facts' })}>Adicionar à despensa <Plus size={18}/></button></div>}</Modal>
}

function RecipeModal({ meal, close }: { meal: Meal; close: () => void }) { const n = mealMacros(meal); return <Modal title="Receita do cardápio" onClose={close}><div className={`recipe-cover ${meal.color}`}><span>{meal.emoji}</span><small>{meal.minutes} min</small></div><span className="eyebrow">{meal.slot.toUpperCase()}</span><h2 className="recipe-title">{meal.title}</h2><div className="recipe-macros">{([['Calorias', n.macros.kcal, 'kcal'], ['Proteínas', n.macros.protein, 'g'], ['Carboidratos', n.macros.carbs, 'g'], ['Gorduras', n.macros.fat, 'g']] as const).map(([label, value, unit]) => <div key={label}><strong>{fmt.format(value)} {unit}</strong><span>{label}</span></div>)}</div>{!n.complete && <p className="note">Estimativa parcial: há ingredientes sem dados nutricionais.</p>}<h3>Ingredientes</h3><div className="ingredient-list">{meal.ingredients.map((i, index) => <div key={index}><span>{iconFor(i.name)} {i.name}</span><strong>{i.grams} g</strong></div>)}</div><h3>Como preparar</h3><ol className="steps">{meal.steps.map((s, i) => <li key={i}>{s}</li>)}</ol><p className="form-hint">Valores por porção estimados a partir de uma tabela de referência; podem variar conforme produto e preparo.</p></Modal> }
