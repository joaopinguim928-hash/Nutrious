interface Env { AI: { run: (model: string, input: unknown) => Promise<unknown> }; TAVILY_API_KEY?: string; APPWRITE_ENDPOINT?: string; APPWRITE_PROJECT_ID?: string; ALLOWED_ORIGIN?: string }

const ingredients = ['Aveia', 'Banana', 'Iogurte natural', 'Ovo', 'Pão integral', 'Mamão', 'Arroz integral', 'Feijão cozido', 'Frango grelhado', 'Tomate', 'Alface', 'Azeite', 'Batata-doce', 'Brócolis', 'Salmão', 'Macarrão integral', 'Queijo branco', 'Abacate', 'Maçã', 'Cenoura', 'Grão-de-bico']
const model = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'

function json(body: unknown, status = 200, origin = '*') {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Vary': 'Origin' } })
}
function originFor(req: Request, env: Env) {
  const origin = req.headers.get('Origin') || ''
  return !env.ALLOWED_ORIGIN || origin === env.ALLOWED_ORIGIN ? (origin || env.ALLOWED_ORIGIN || '*') : ''
}
async function authenticated(req: Request, env: Env) {
  if (!env.APPWRITE_ENDPOINT || !env.APPWRITE_PROJECT_ID) return false
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return false
  const response = await fetch(`${env.APPWRITE_ENDPOINT.replace(/\/$/, '')}/account`, { headers: { 'X-Appwrite-Project': env.APPWRITE_PROJECT_ID, 'X-Appwrite-JWT': token } })
  return response.ok
}
function textFromAI(result: unknown) {
  if (typeof result === 'string') return result
  const response = (result as { response?: string })?.response
  if (typeof response !== 'string') throw new Error('A IA não retornou uma resposta válida.')
  return response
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
async function handlePlan(body: Record<string, unknown>, env: Env) {
  const p = body.profile as Record<string, unknown>
  if (!p) throw new Error('Perfil ausente.')
  const prompt = `Crie 7 dias de cardápio brasileiro, 3 refeições por dia. Responda APENAS JSON compacto {"days":[{"meals":[{"title":"...","minutes":20,"ingredients":[{"name":"Aveia","grams":70}],"steps":["..."]}]}]}. Cada dia tem exatamente 3 meals na ordem café, almoço e jantar. As quantidades são para UMA pessoa e em gramas. Use somente estes nomes EXATOS de ingredientes: ${ingredients.join(', ')}. Cada receita tem 2 a 6 ingredientes e 1 a 3 passos. Varie os pratos. Meta diária: ${Number(p.calories) || 2000} kcal, proteína ${Number(p.protein) || 120}g, carboidratos ${Number(p.carbs) || 240}g, gorduras ${Number(p.fat) || 65}g. Objetivo: ${String(p.goal || '').slice(0, 120)}. Alergias/restrições (não usar ingredientes incompatíveis): ${String(p.allergies || 'nenhuma').slice(0, 200)}. Preferências: ${String(p.preferences || '').slice(0, 200)}. Não inclua explicações fora do JSON.`
  const result = await env.AI.run(model, { messages: [{ role: 'user', content: prompt }], max_tokens: 5000, temperature: 0.5 })
  const parsed = parseAIJson(textFromAI(result))
  return { plan: validatePlan(parsed, new Date()) }
}
async function handleChat(body: Record<string, unknown>, env: Env) {
  const messages = body.messages
  if (!Array.isArray(messages) || messages.length === 0) throw new Error('Digite uma pergunta.')
  const p = (body.profile || {}) as Record<string, unknown>
  const system = `Você é a assistente de nutrição do NutriPomar. Responda em português brasileiro de forma breve, clara e acolhedora. Perfil: objetivo ${String(p.goal || '')}; alergias/restrições ${String(p.allergies || '')}; preferências ${String(p.preferences || '')}; metas diárias ${Number(p.calories) || 2000} kcal, proteína ${Number(p.protein) || 120}g, carboidratos ${Number(p.carbs) || 240}g e gordura ${Number(p.fat) || 65}g. Não invente valores nutricionais, preços ou diagnóstico. Para decisões clínicas individuais, oriente procurar nutricionista ou médico.`
  const safeMessages = messages.slice(-8).filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').map((m) => ({ role: m.role, content: m.content.slice(0, 1200) }))
  const result = await env.AI.run(model, { messages: [{ role: 'system', content: system }, ...safeMessages], max_tokens: 700, temperature: 0.6 })
  return { answer: textFromAI(result).trim() }
}
async function handleOffers(body: Record<string, unknown>, env: Env) {
  if (!env.TAVILY_API_KEY) throw new Error('Configure TAVILY_API_KEY no Worker.')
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

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = originFor(req, env)
    if (!origin) return json({ error: 'Origem não permitida.' }, 403, 'null')
    if (req.method === 'OPTIONS') return json({}, 200, origin)
    const path = new URL(req.url).pathname
    try {
      if (req.method === 'GET' && path.startsWith('/product/')) {
        const code = path.split('/').pop() || ''
        if (!/^\d{8,14}$/.test(code)) return json({ error: 'Código inválido.' }, 400, origin)
        const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json`, { headers: { 'User-Agent': 'NutriPomar/0.1 (nutrition app)' } })
        return json(await response.json(), response.status, origin)
      }
      if (req.method !== 'POST' || !['/plan', '/chat', '/offers'].includes(path)) return json({ error: 'Rota não encontrada.' }, 404, origin)
      if (!await authenticated(req, env)) return json({ error: 'Entre na sua conta para continuar.' }, 401, origin)
      const body = await req.json() as Record<string, unknown>
      const result = path === '/plan' ? await handlePlan(body, env) : path === '/chat' ? await handleChat(body, env) : await handleOffers(body, env)
      return json(result, 200, origin)
    } catch (error) { return json({ error: error instanceof Error ? error.message : 'Erro inesperado.' }, 500, origin) }
  }
}
