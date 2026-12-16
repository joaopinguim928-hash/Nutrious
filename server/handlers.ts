type Env = Record<string, string | undefined>
declare const process: { env: Env }

const ingredients = ['Aveia', 'Banana', 'Iogurte natural', 'Ovo', 'Pão integral', 'Mamão', 'Arroz integral', 'Feijão cozido', 'Frango grelhado', 'Tomate', 'Alface', 'Azeite', 'Batata-doce', 'Brócolis', 'Salmão', 'Macarrão integral', 'Queijo branco', 'Abacate', 'Maçã', 'Cenoura', 'Grão-de-bico']
const model = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
const fallbackModel = '@cf/meta/llama-3.1-8b-instruct'

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })
}
async function authenticated(req: Request, env: Env) {
  const endpoint = env.APPWRITE_ENDPOINT || env.VITE_APPWRITE_ENDPOINT
  const project = env.APPWRITE_PROJECT_ID || env.VITE_APPWRITE_PROJECT_ID
  if (!endpoint || !project) return false
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  const cookie = req.headers.get('cookie')
  if (!token && !cookie) return false
  const response = await fetch(`${endpoint.replace(/\/$/, '')}/account`, { headers: {
    'X-Appwrite-Project': project,
    ...(cookie ? { Cookie: cookie } : {}),
    ...(!cookie && token ? { 'X-Appwrite-JWT': token } : {})
  } })
  return response.ok
}
function textFromAI(result: unknown) {
  if (typeof result === 'string') return result
  const response = (result as { response?: unknown })?.response
  if (typeof response === 'string' && response.trim()) return response
  if (response && typeof response === 'object') return JSON.stringify(response)
  console.error('Workers AI: resposta vazia', { resultType: typeof result, keys: result && typeof result === 'object' ? Object.keys(result) : [] })
  throw new Error('A IA não conseguiu concluir a resposta. Tente novamente em instantes.')
}
async function runAI(messages: { role: string; content: string }[], max_tokens: number, temperature: number, env: Env, modelId = model) {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID || env.CLOUDFLARE_ACOUNT_ID
  if (!accountId || !env.CLOUDFLARE_API_TOKEN) throw new Error('Configure CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN na Vercel.')
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${modelId}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, max_tokens, temperature })
  })
  const body = await response.json().catch(() => ({})) as { success?: boolean; result?: unknown; errors?: { message?: string }[] }
  if (!response.ok || body.success === false || !body.result) throw new Error(body.errors?.[0]?.message || `Workers AI indisponível (${response.status}).`)
  return body.result
}
function parseAIJson(text: string) {
  const start = text.indexOf('{'), end = text.lastIndexOf('}')
  if (start < 0 || end < start) throw new Error('A IA não retornou o cardápio no formato esperado. Tente novamente.')
  return JSON.parse(text.slice(start, end + 1))
}
function expandCompactPlan(data: unknown) {
  const days = (data as { days?: unknown[] })?.days
  if (!Array.isArray(days) || days.length !== 7) throw new Error('A IA gerou uma semana incompleta. Tente novamente.')
  return { days: days.map(day => {
    if (!Array.isArray(day) || day.length !== 3) throw new Error('A IA gerou refeições incompletas. Tente novamente.')
    return { meals: day.map((entry, index) => {
      const meal = entry as { t?: unknown; i?: unknown; p?: unknown }
      if (!meal || typeof meal.t !== 'string' || !Array.isArray(meal.i)) throw new Error('A IA gerou uma refeição inválida. Tente novamente.')
      return {
        title: meal.t,
        minutes: index === 0 ? 12 : 30,
        ingredients: meal.i.map(pair => {
          if (!Array.isArray(pair) || pair.length !== 2) throw new Error('A IA gerou uma quantidade inválida. Tente novamente.')
          return { name: pair[0], grams: pair[1] }
        }),
        steps: typeof meal.p === 'string' && meal.p.trim() ? [meal.p.trim().slice(0, 200)] : ['Prepare os ingredientes e sirva na porção indicada.']
      }
    }) }
  }) }
}
function validatePlan(data: unknown, start: Date) {
  const plan = (data as { days?: unknown[] })?.days
  if (!Array.isArray(plan) || plan.length !== 7) throw new Error('O cardápio veio incompleto. Tente novamente.')
  return plan.map((day, index) => {
    const meals = (day as { meals?: unknown[] }).meals
    if (!Array.isArray(meals) || meals.length !== 3) throw new Error('Uma refeição veio incompleta. Tente novamente.')
    const date = new Date(start); date.setUTCDate(date.getUTCDate() + index)
    return { date: date.toISOString().slice(0, 10), meals: meals.map((m, j) => {
      const meal = m as Record<string, unknown>
      const items = meal.ingredients
      if (typeof meal.title !== 'string' || !Array.isArray(items) || items.length < 2 || items.some((i) => {
        const item = i as Record<string, unknown>
        return !ingredients.includes(String(item.name)) || typeof item.grams !== 'number' || item.grams < 1 || item.grams > 600
      })) throw new Error('Ingredientes inválidos no cardápio. Tente novamente.')
      return { id: `${index}-${j}-${crypto.randomUUID().slice(0, 6)}`, title: meal.title.slice(0, 60), slot: ['Café da manhã', 'Almoço', 'Jantar'][j], emoji: ['🥣', '🥗', '🍽️'][j], color: ['peach', 'green', 'lavender'][j], minutes: Math.max(5, Math.min(90, Number(meal.minutes) || 25)), ingredients: items, steps: Array.isArray(meal.steps) ? meal.steps.filter((s): s is string => typeof s === 'string').slice(0, 5) : [] }
    }) }
  })
}
function forbiddenIngredients(restrictions: string): string[] {
  const text = restrictions.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const groups: [RegExp, string[]][] = [
    [/(lactose|leite|laticinio|derivado de leite|vegano)/, ['Iogurte natural', 'Queijo branco']],
    [/(ovo|vegano)/, ['Ovo']],
    [/(gluten|trigo|celiaco)/, ['Pão integral', 'Macarrão integral']],
    [/(peixe|fruto do mar|vegetariano|vegano)/, ['Salmão']],
    [/(frango|carne|vegetariano|vegano)/, ['Frango grelhado']]
  ]
  const blocked = new Set(groups.flatMap(([pattern, names]) => pattern.test(text) ? names : []))
  for (const name of ingredients) {
    const simple = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    if (text.includes(simple)) blocked.add(name)
  }
  return [...blocked]
}
async function handlePlan(body: Record<string, unknown>, env: Env) {
  const p = body.profile as Record<string, unknown>
  if (!p) throw new Error('Perfil ausente.')
  const blocked = forbiddenIngredients(`${String(p.allergies || '')} ${String(p.preferences || '')}`)
  const allowed = ingredients.filter(name => !blocked.includes(name))
  if (allowed.length < 4) throw new Error('As restrições deixam poucos ingredientes disponíveis. Revise o perfil.')
  const prompt = `Crie 7 dias de cardápio brasileiro para UMA pessoa, 3 refeições por dia na ordem café, almoço, jantar. Responda somente JSON COMPACTO: {"days":[[{"t":"Bowl de banana","i":[["Aveia",70],["Banana",100]],"p":"Misture e sirva."},{"t":"...","i":[...],"p":"..."},{"t":"...","i":[...],"p":"..."}], ...]}. days tem exatamente 7 arrays; cada array tem exatamente 3 objetos. t é título, i contém 2 a 5 pares [nome,gramas] com 1 a 600 g, p é UMA frase curta de preparo. Use somente os nomes exatos: ${allowed.join(', ')}. Varie os pratos. Meta diária aproximada: ${Number(p.calories) || 2000} kcal, proteína ${Number(p.protein) || 120}g, carboidratos ${Number(p.carbs) || 240}g, gorduras ${Number(p.fat) || 65}g. Objetivo: ${String(p.goal || '').slice(0, 80)}. Restrições: ${String(p.allergies || 'nenhuma').slice(0, 120)}. Preferências: ${String(p.preferences || '').slice(0, 120)}. Sem markdown ou explicações.`
  const finalize = (result: unknown) => {
    const parsed = parseAIJson(textFromAI(result))
    const plan = validatePlan(expandCompactPlan(parsed), new Date())
    if (plan.some(day => day.meals.some(meal => meal.ingredients.some((item: { name: string }) => blocked.includes(item.name))))) {
      throw new Error('A IA incluiu um ingrediente incompatível com suas restrições. Tente gerar novamente.')
    }
    return { plan }
  }
  const messages = [{ role: 'user', content: prompt }]
  const first = await runAI(messages, 2600, 0.35, env)
  try { return finalize(first) }
  catch (error) {
    console.warn('Workers AI: tentando modelo alternativo para o cardápio', error instanceof Error ? error.name : 'erro desconhecido')
    return finalize(await runAI(messages, 2600, 0.3, env, fallbackModel))
  }
}
async function handleChat(body: Record<string, unknown>, env: Env) {
  const messages = body.messages
  if (!Array.isArray(messages) || messages.length === 0) throw new Error('Digite uma pergunta.')
  const p = (body.profile || {}) as Record<string, unknown>
  const system = `Você é a assistente de nutrição do NutriPomar. Responda em português brasileiro de forma breve, clara e acolhedora. Perfil: objetivo ${String(p.goal || '')}; alergias/restrições ${String(p.allergies || '')}; preferências ${String(p.preferences || '')}; metas diárias ${Number(p.calories) || 2000} kcal, proteína ${Number(p.protein) || 120}g, carboidratos ${Number(p.carbs) || 240}g e gordura ${Number(p.fat) || 65}g. Não invente valores nutricionais, preços ou diagnóstico. Para decisões clínicas individuais, oriente procurar nutricionista ou médico.`
  const safeMessages = messages.slice(-8).filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }))
  const result = await runAI([{ role: 'system', content: system }, ...safeMessages], 700, 0.6, env)
  return { answer: textFromAI(result).trim() }
}
async function handleTranscribe(body: Record<string, unknown>, env: Env) {
  const audio = body.audio
  if (typeof audio !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio) || audio.length > 1_800_000) {
    throw new Error('Áudio inválido ou muito longo. Fale uma frase mais curta.')
  }
  const accountId = env.CLOUDFLARE_ACCOUNT_ID || env.CLOUDFLARE_ACOUNT_ID
  if (!accountId || !env.CLOUDFLARE_API_TOKEN) throw new Error('Configure a Cloudflare Workers AI na Vercel.')
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/@cf/openai/whisper-large-v3-turbo`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ audio, task: 'transcribe', language: 'pt', vad_filter: true })
  })
  const data = await response.json().catch(() => ({})) as { success?: boolean; result?: { text?: string }; errors?: { message?: string }[] }
  if (!response.ok || data.success === false) throw new Error(data.errors?.[0]?.message || `Transcrição indisponível (${response.status}).`)
  return { text: data.result?.text?.trim() || '' }
}
async function handleOffers(body: Record<string, unknown>, env: Env) {
  if (!env.TAVILY_API_KEY) throw new Error('Configure TAVILY_API_KEY na Vercel.')
  const items = Array.isArray(body.items) ? body.items.filter((x): x is string => typeof x === 'string').slice(0, 8) : []
  const city = String(body.city || '').slice(0, 80), cep = String(body.cep || '').replace(/\D/g, '').slice(0, 8)
  if (!items.length || !city) throw new Error('Informe os itens e a cidade.')
  const offers = (await Promise.all(items.map(async (item) => {
    const res = await fetch('https://api.tavily.com/search', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.TAVILY_API_KEY}` }, body: JSON.stringify({ query: `${item.slice(0, 60)} comprar supermercado preço R$ ${city} ${cep} Brasil`, search_depth: 'basic', max_results: 5, include_answer: false }) })
    if (!res.ok) throw new Error(`Pesquisa de ofertas indisponível (${res.status}).`)
    const data = await res.json() as { results?: { title?: string; url?: string; content?: string }[] }
    return (data.results || []).flatMap((r) => {
      const priceText = `${r.title || ''} ${r.content || ''}`.match(/R\$\s*(\d{1,4}(?:\.\d{3})*,\d{2})/)
      if (!priceText || !r.url) return []
      let url: URL
      try { url = new URL(r.url) } catch { return [] }
      if (!['https:', 'http:'].includes(url.protocol)) return []
      const price = Number(priceText[1].replace(/\./g, '').replace(',', '.'))
      if (!Number.isFinite(price) || price <= 0 || price > 10000) return []
      const title = String(r.title || '').slice(0, 120)
      const tokens = item.toLocaleLowerCase('pt-BR').split(/\s+/).filter((x) => x.length > 2)
      if (!tokens.some((token) => `${title} ${r.content || ''}`.toLocaleLowerCase('pt-BR').includes(token))) return []
      return [{ item, title, store: url.hostname.replace(/^www\./, ''), price, url: url.toString(), checkedAt: new Date().toISOString() }]
    }).slice(0, 3)
  }))).flat()
  return { offers }
}

export async function handle(route: 'plan' | 'chat' | 'offers' | 'transcribe', req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)
  const env = process.env
  try {
    if (!await authenticated(req, env)) return json({ error: 'Entre na sua conta para continuar.' }, 401)
    if (Number(req.headers.get('content-length') || 0) > (route === 'transcribe' ? 1_900_000 : 50000)) return json({ error: 'Solicitação muito grande.' }, 413)
    const body = await req.json() as Record<string, unknown>
    const result = route === 'plan' ? await handlePlan(body, env) : route === 'chat' ? await handleChat(body, env) : route === 'transcribe' ? await handleTranscribe(body, env) : await handleOffers(body, env)
    return json(result)
  } catch (error) {
    console.error(`API ${route}:`, error instanceof Error ? error.message : 'Erro inesperado.')
    return json({ error: error instanceof Error ? error.message : 'Erro inesperado.' }, 500)
  }
}
