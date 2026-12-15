type Env = Record<string, string | undefined>
declare const process: { env: Env }

const ingredients = ['Aveia', 'Banana', 'Iogurte natural', 'Ovo', 'Pão integral', 'Mamão', 'Arroz integral', 'Feijão cozido', 'Frango grelhado', 'Tomate', 'Alface', 'Azeite', 'Batata-doce', 'Brócolis', 'Salmão', 'Macarrão integral', 'Queijo branco', 'Abacate', 'Maçã', 'Cenoura', 'Grão-de-bico']
const model = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'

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
  const response = (result as { response?: string })?.response
  if (typeof response !== 'string') throw new Error('A IA não retornou uma resposta válida.')
  return response
}
async function runAI(messages: { role: string; content: string }[], max_tokens: number, temperature: number, env: Env) {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID || env.CLOUDFLARE_ACOUNT_ID
  if (!accountId || !env.CLOUDFLARE_API_TOKEN) throw new Error('Configure CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN na Vercel.')
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, max_tokens, temperature })
  })
  const body = await response.json().catch(() => ({})) as { success?: boolean; result?: unknown; errors?: { message?: string }[] }
  if (!response.ok || body.success === false) throw new Error(body.errors?.[0]?.message || `Workers AI indisponível (${response.status}).`)
  return body.result
}
function parseAIJson(text: string) {
  const start = text.indexOf('{'), end = text.lastIndexOf('}')
  if (start < 0 || end < start) throw new Error('A IA não retornou o cardápio no formato esperado. Tente novamente.')
  return JSON.parse(text.slice(start, end + 1))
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
  const prompt = `Crie 7 dias de cardápio brasileiro, 3 refeições por dia. Responda APENAS JSON compacto {"days":[{"meals":[{"title":"...","minutes":20,"ingredients":[{"name":"Aveia","grams":70}],"steps":["..."]}]}]}. Cada dia tem exatamente 3 meals na ordem café, almoço e jantar. As quantidades são para UMA pessoa e em gramas. Use somente estes nomes EXATOS de ingredientes: ${allowed.join(', ')}. Cada receita tem 2 a 6 ingredientes e 1 a 3 passos. Varie os pratos. Meta diária: ${Number(p.calories) || 2000} kcal, proteína ${Number(p.protein) || 120}g, carboidratos ${Number(p.carbs) || 240}g, gorduras ${Number(p.fat) || 65}g. Objetivo: ${String(p.goal || '').slice(0, 120)}. Alergias/restrições: ${String(p.allergies || 'nenhuma').slice(0, 200)}. Preferências: ${String(p.preferences || '').slice(0, 200)}. Não inclua explicações fora do JSON.`
  const result = await runAI([{ role: 'user', content: prompt }], 5000, 0.5, env)
  const parsed = parseAIJson(textFromAI(result))
  const plan = validatePlan(parsed, new Date())
  if (plan.some(day => day.meals.some(meal => meal.ingredients.some((item: { name: string }) => blocked.includes(item.name))))) {
    throw new Error('A IA incluiu um ingrediente incompatível com suas restrições. Tente gerar novamente.')
  }
  return { plan }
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

export async function handle(route: 'plan' | 'chat' | 'offers', req: Request): Promise<Response> {
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)
  const env = process.env
  try {
    if (!await authenticated(req, env)) return json({ error: 'Entre na sua conta para continuar.' }, 401)
    if (Number(req.headers.get('content-length') || 0) > 50000) return json({ error: 'Solicitação muito grande.' }, 413)
    const body = await req.json() as Record<string, unknown>
    const result = route === 'plan' ? await handlePlan(body, env) : route === 'chat' ? await handleChat(body, env) : await handleOffers(body, env)
    return json(result)
  } catch (error) {
    console.error(`API ${route}:`, error instanceof Error ? error.message : 'Erro inesperado.')
    return json({ error: error instanceof Error ? error.message : 'Erro inesperado.' }, 500)
  }
}
