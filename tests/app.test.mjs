import test from 'node:test'
import assert from 'node:assert/strict'
import { shoppingNeeds, makeDemoPlan, initialData, emptyData } from '../src/data.ts'
import { handle, handleSpeech } from '../server/handlers.ts'
import appwriteProxy from '../api/appwrite.ts'
import { isAppleDevice, isAppleTouchDevice } from '../src/applePlatform.ts'

test('estilo Apple só é ativado em iPhone, iPad e Mac', () => {
  assert.equal(isAppleDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'iPhone'), true)
  assert.equal(isAppleTouchDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 'MacIntel', 5), true)
  assert.equal(isAppleDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)', 'MacIntel'), true)
  assert.equal(isAppleTouchDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)', 'MacIntel', 0), false)
  assert.equal(isAppleDevice('Mozilla/5.0 (Linux; Android 15)', 'Linux armv8l'), false)
  assert.equal(isAppleDevice('Mozilla/5.0 (Windows NT 10.0)', 'Win32'), false)
})

test('as funções da Vercel carregam seus módulos compartilhados', async () => {
  for (const route of ['chat', 'plan', 'offers']) {
    const module = await import(`../api/${route}.ts`)
    const result = await module.default.fetch(new Request(`https://nutrious.vercel.app/api/${route}`))
    assert.equal(result.status, 405)
  }
})

test('despensa desconta nomes normalizados e produto associado ao ingrediente', () => {
  const data = {
    ...initialData,
    plan: makeDemoPlan(),
    pantry: [
      { id: '1', name: 'banana', grams: 100, emoji: '🍌' },
      { id: '2', name: 'Aveia em flocos da marca X', ingredient: 'Aveia', grams: 200, emoji: '📦' }
    ]
  }
  const without = shoppingNeeds({ ...data, pantry: [] })
  const withPantry = shoppingNeeds(data)
  assert.equal(withPantry.find(item => item.name === 'Banana').grams, without.find(item => item.name === 'Banana').grams - 100)
  assert.equal(withPantry.find(item => item.name === 'Aveia').grams, without.find(item => item.name === 'Aveia').grams - 200)
})

test('conta nova começa sem dados de demonstração e exige perfil inicial', () => {
  const data = emptyData('João')
  assert.equal(data.profile.name, 'João')
  assert.equal(data.profile.city, '')
  assert.equal(data.profileCompleted, false)
  assert.deepEqual(data.plan, [])
  assert.deepEqual(data.pantry, [])
  assert.deepEqual(shoppingNeeds(data), [])
})

test('API usa as variáveis Appwrite existentes e bloqueia ingredientes incompatíveis', async () => {
  const previous = { ...process.env }
  const originalFetch = globalThis.fetch
  const prompts = []
  const calls = []
  process.env.APPWRITE_ENDPOINT = ''
  process.env.APPWRITE_PROJECT_ID = ''
  process.env.VITE_APPWRITE_ENDPOINT = 'https://appwrite.example/v1'
  process.env.VITE_APPWRITE_PROJECT_ID = 'project'
  process.env.CLOUDFLARE_ACCOUNT_ID = ''
  process.env.CLOUDFLARE_ACOUNT_ID = 'account'
  process.env.CLOUDFLARE_API_TOKEN = 'test-token'
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith('https://appwrite.example/')) return new Response('{}')
    assert.match(String(url), /accounts\/account\/ai\/run/)
    const prompt = JSON.parse(options.body).messages[0].content
    prompts.push(prompt)
    const offset = Number(prompt.match(/dias (\d+) a/)?.[1])
    const count = Number(prompt.match(/lista de exatamente (\d+)/)?.[1])
    calls.push(`${offset}-${count}`)
    const days = Array.from({ length: count }, () => Array.from({ length: 3 }, () => ({ t: 'Aveia e banana', i: [['Aveia', 70], ['Banana', 100]], p: 'Misture.' })))
    if (offset === 1 && !String(url).includes('llama-3.1-8b-instruct')) return Response.json({ success: true, result: { response: null } })
    const valid = JSON.stringify({ days })
    return Response.json({ success: true, result: { response: offset === 4 ? valid.replace('}],[{', '},],[{') : valid } })
  }
  try {
    const request = new Request('https://nutrious.vercel.app/api/plan', { method: 'POST', headers: { Authorization: 'Bearer test' }, body: JSON.stringify({ profile: { allergies: 'lactose e ovo', preferences: 'vegetariano' } }) })
    const response = await handle('plan', request)
    assert.equal(response.status, 200)
    assert.equal((await response.json()).plan.length, 7)
    assert.deepEqual(calls.sort(), ['1-3', '1-3', '4-2', '6-2'])
    assert.ok(prompts.every(prompt => !/Use somente estes nomes exatos de ingredientes:[^.]*Iogurte natural/.test(prompt)))
    assert.ok(prompts.every(prompt => !/Use somente estes nomes exatos de ingredientes:[^.]*Frango grelhado/.test(prompt)))
  } finally {
    globalThis.fetch = originalFetch
    process.env = previous
  }
})

test('proxy de cadastro não envia Origin e mantém a sessão no domínio do app', async () => {
  const previous = { ...process.env }
  const originalFetch = globalThis.fetch
  process.env.VITE_APPWRITE_ENDPOINT = 'https://appwrite.example/v1'
  process.env.VITE_APPWRITE_PROJECT_ID = 'project'
  process.env.VITE_APPWRITE_DATABASE_ID = 'database'
  process.env.VITE_APPWRITE_TABLE_ID = 'table'
  let upstreamHeaders
  globalThis.fetch = async (_url, options) => {
    upstreamHeaders = options.headers
    return new Response('{"$id":"session"}', { status: 201, headers: { 'Content-Type': 'application/json', 'Set-Cookie': 'a_session_project=secret; Domain=appwrite.example; Path=/v1; HttpOnly; Secure; SameSite=None' } })
  }
  try {
    const request = new Request('https://nutrious.vercel.app/api/appwrite?path=%2Faccount%2Fsessions%2Femail', { method: 'POST', headers: { Origin: 'https://nutrious.vercel.app', 'Content-Type': 'application/json' }, body: '{"email":"test@example.com","password":"example"}' })
    const result = await appwriteProxy.fetch(request)
    assert.equal(result.status, 201)
    assert.equal(upstreamHeaders.Origin, undefined)
    assert.match(result.headers.get('set-cookie'), /Path=\/; Secure/)
    assert.doesNotMatch(result.headers.get('set-cookie'), /Domain=/)
  } finally {
    globalThis.fetch = originalFetch
    process.env = previous
  }
})

test('chat valida o cookie de sessão sem criar JWT', async () => {
  const previous = { ...process.env }
  const originalFetch = globalThis.fetch
  process.env.VITE_APPWRITE_ENDPOINT = 'https://appwrite.example/v1'
  process.env.VITE_APPWRITE_PROJECT_ID = 'project'
  process.env.CLOUDFLARE_ACOUNT_ID = 'account'
  process.env.CLOUDFLARE_API_TOKEN = 'test-token'
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith('https://appwrite.example/')) {
      assert.equal(options.headers.Cookie, 'a_session_project=secret')
      assert.equal(options.headers['X-Appwrite-JWT'], undefined)
      return Response.json({ $id: 'user' })
    }
    return Response.json({ success: true, result: { response: 'Olá!' } })
  }
  try {
    const request = new Request('https://nutrious.vercel.app/api/chat', { method: 'POST', headers: { Cookie: 'a_session_project=secret' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'Oi' }] }) })
    const result = await handle('chat', request)
    assert.equal(result.status, 200)
    assert.equal((await result.json()).answer, 'Olá!')
  } finally {
    globalThis.fetch = originalFetch
    process.env = previous
  }
})

test('Mila consulta ofertas reais e usa despensa e cardápio na resposta', async () => {
  const previous = { ...process.env }
  const originalFetch = globalThis.fetch
  process.env.VITE_APPWRITE_ENDPOINT = 'https://appwrite.example/v1'
  process.env.VITE_APPWRITE_PROJECT_ID = 'project'
  process.env.CLOUDFLARE_ACOUNT_ID = 'account'
  process.env.CLOUDFLARE_API_TOKEN = 'test-token'
  process.env.TAVILY_API_KEY = 'tavily-token'
  const queries = []
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith('https://appwrite.example/')) return Response.json({ $id: 'user' })
    if (String(url) === 'https://api.tavily.com/search') {
      queries.push(JSON.parse(options.body).query)
      return Response.json({ results: [{ title: 'Banana R$ 4,90', url: 'https://mercado.example/banana', content: 'Banana por R$ 4,90' }] })
    }
    throw new Error('A resposta de preço não deve depender do modelo de IA')
  }
  try {
    const body = { profile: { city: 'Campinas', cep: '13000000' }, context: { pantry: [{ name: 'Aveia', grams: 300 }], plan: [{ date: '2026-12-16', meals: [{ title: 'Bowl de banana', slot: 'Café da manhã', ingredients: [{ name: 'Banana', grams: 100 }] }] }], needs: [{ name: 'Banana', grams: 200 }] }, messages: [{ role: 'user', content: 'Qual é o preço de banana?' }] }
    const response = await handle('chat', new Request('https://nutrious.vercel.app/api/chat', { method: 'POST', headers: { Authorization: 'Bearer test' }, body: JSON.stringify(body) }))
    assert.equal(response.status, 200)
    const result = await response.json()
    assert.equal(result.offers[0].url, 'https://mercado.example/banana')
    assert.match(result.answer, /banana: R\$ 4,90 em mercado\.example/i)
    assert.equal(queries.length, 1)
  } finally { globalThis.fetch = originalFetch; process.env = previous }
})

test('Mila pesquisa ingredientes do cardápio em vez de buscar a frase do usuário', async () => {
  const previous = { ...process.env }
  const originalFetch = globalThis.fetch
  process.env.VITE_APPWRITE_ENDPOINT = 'https://appwrite.example/v1'
  process.env.VITE_APPWRITE_PROJECT_ID = 'project'
  process.env.CLOUDFLARE_ACOUNT_ID = 'account'
  process.env.CLOUDFLARE_API_TOKEN = 'test-token'
  process.env.TAVILY_API_KEY = 'tavily-token'
  const queries = []
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith('https://appwrite.example/')) return Response.json({ $id: 'user' })
    if (String(url) === 'https://api.tavily.com/search') {
      queries.push(JSON.parse(options.body).query)
      return Response.json({ results: [] })
    }
    return Response.json({ success: true, result: { response: 'Não encontrei ofertas verificáveis.' } })
  }
  try {
    const context = {
      pantry: [],
      plan: [{ date: '2026-12-16', meals: [{ title: 'Bowl', slot: 'Almoço', ingredients: [{ name: 'Banana', grams: 100 }, { name: 'Aveia', grams: 40 }] }, { title: 'Vitamina', slot: 'Lanche', ingredients: [{ name: 'banana', grams: 80 }] }] }],
      needs: [{ name: 'Aveia', grams: 40 }]
    }
    const request = (content) => new Request('https://nutrious.vercel.app/api/chat', { method: 'POST', headers: { Authorization: 'Bearer test' }, body: JSON.stringify({ profile: { city: 'Campinas' }, context, messages: [{ role: 'user', content }] }) })
    assert.equal((await handle('chat', request('Pesquise os preços dos produtos do meu cardápio'))).status, 200)
    assert.equal(queries.length, 2)
    assert.match(queries[0], /^Banana comprar/)
    assert.match(queries[1], /^Aveia comprar/)
    queries.length = 0
    assert.equal((await handle('chat', request('Pesquise os preços do que falta comprar para o meu cardápio'))).status, 200)
    assert.equal(queries.length, 1)
    assert.match(queries[0], /^Aveia comprar/)
  } finally { globalThis.fetch = originalFetch; process.env = previous }
})

test('Mila informa todos os preços encontrados em uma pergunta de acompanhamento', async () => {
  const previous = { ...process.env }
  const originalFetch = globalThis.fetch
  process.env.VITE_APPWRITE_ENDPOINT = 'https://appwrite.example/v1'
  process.env.VITE_APPWRITE_PROJECT_ID = 'project'
  process.env.TAVILY_API_KEY = 'tavily-token'
  const queries = []
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith('https://appwrite.example/')) return Response.json({ $id: 'user' })
    if (String(url) === 'https://api.tavily.com/search') {
      const query = JSON.parse(options.body).query
      queries.push(query)
      const name = query.startsWith('Banana') ? 'Banana' : 'Aveia'
      return Response.json({ results: [{ title: `${name} R$ 4,90`, url: `https://mercado.example/${name.toLowerCase()}`, content: `${name} por R$ 4,90` }] })
    }
    throw new Error('A lista de preços não deve depender do modelo de IA')
  }
  try {
    const chatBody = {
      profile: { city: 'Campinas' },
      context: { pantry: [], needs: [], plan: [{ date: '2026-12-16', meals: [{ title: 'Bowl', slot: 'Almoço', ingredients: [{ name: 'Banana', grams: 100 }, { name: 'Aveia', grams: 40 }] }] }] },
      messages: [
        { role: 'user', content: 'Pesquise os produtos do meu cardápio' },
        { role: 'assistant', content: 'Encontrei algumas ofertas. Quais produtos você quer saber?' },
        { role: 'user', content: 'Quero saber todos os preços' }
      ]
    }
    const request = (messages) => new Request('https://nutrious.vercel.app/api/chat', { method: 'POST', headers: { Authorization: 'Bearer test' }, body: JSON.stringify({ ...chatBody, messages }) })
    const first = await handle('chat', request(chatBody.messages.slice(0, 1)))
    assert.equal(first.status, 200)
    assert.match((await first.json()).answer, /Banana: R\$ 4,90/)
    queries.length = 0
    const response = await handle('chat', request(chatBody.messages))
    assert.equal(response.status, 200)
    const result = await response.json()
    assert.match(result.answer, /Banana: R\$ 4,90/)
    assert.match(result.answer, /Aveia: R\$ 4,90/)
    assert.equal(result.offers.length, 2)
    assert.equal(queries.length, 2)
    assert.ok(queries.every(query => !query.includes('todos os preços')))
  } finally { globalThis.fetch = originalFetch; process.env = previous }
})

test('Mila consulta produto pelo código de barras e distingue dados ausentes', async () => {
  const previous = { ...process.env }
  const originalFetch = globalThis.fetch
  process.env.VITE_APPWRITE_ENDPOINT = 'https://appwrite.example/v1'
  process.env.VITE_APPWRITE_PROJECT_ID = 'project'
  process.env.CLOUDFLARE_ACOUNT_ID = 'account'
  process.env.CLOUDFLARE_API_TOKEN = 'test-token'
  let system = ''
  globalThis.fetch = async (url, options) => {
    if (String(url).startsWith('https://appwrite.example/')) return Response.json({ $id: 'user' })
    if (String(url).includes('world.openfoodfacts.org')) return Response.json({ status: 1, product: { code: '7891234567890', product_name: 'Iogurte teste', nutriments: { 'energy-kcal_100g': 90, sugars_100g: 8 } } })
    system = JSON.parse(options.body).messages[0].content
    return Response.json({ success: true, result: { response: 'O produto tem 90 kcal por 100 g; açúcar adicionado não foi informado.' } })
  }
  try {
    const response = await handle('chat', new Request('https://nutrious.vercel.app/api/chat', { method: 'POST', headers: { Authorization: 'Bearer test' }, body: JSON.stringify({ messages: [{ role: 'user', content: 'Consulte o código 7891234567890' }] }) }))
    assert.equal(response.status, 200)
    assert.match(system, /Iogurte teste/)
    assert.match(system, /"added-sugars_100g":null/)
  } finally { globalThis.fetch = originalFetch; process.env = previous }
})

test('voz ElevenLabs exige sessão e devolve áudio sem expor a chave', async () => {
  const previous = { ...process.env }
  const originalFetch = globalThis.fetch
  process.env.VITE_APPWRITE_ENDPOINT = 'https://appwrite.example/v1'
  process.env.VITE_APPWRITE_PROJECT_ID = 'project'
  process.env.ELEVENLABS_API_KEY = 'private-test-key'
  const calls = []
  let availableVoices = [{ voice_id: '12345678901234567890', name: 'Mila' }]
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options })
    if (String(url).startsWith('https://appwrite.example/')) return Response.json({ $id: 'user' })
    if (String(url).endsWith('/v1/voices')) return Response.json({ voices: availableVoices })
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'audio/mpeg' } })
  }
  try {
    const url = 'https://nutrious.vercel.app/api/speech'
    assert.equal((await handleSpeech(new Request(url, { method: 'POST', body: JSON.stringify({ text: 'Oi' }) }))).status, 401)
    const headers = { Cookie: 'a_session_project=secret' }
    const voices = await handleSpeech(new Request(url, { headers }))
    assert.equal((await voices.json()).voices[0].name, 'Mila')
    const audio = await handleSpeech(new Request(url, { method: 'POST', headers, body: JSON.stringify({ text: 'Olá!', voiceId: '12345678901234567890' }) }))
    assert.equal(audio.status, 200)
    assert.equal(audio.headers.get('content-type'), 'audio/mpeg')
    assert.deepEqual([...new Uint8Array(await audio.arrayBuffer())], [1, 2, 3])
    const call = calls.find(item => item.url.includes('/text-to-speech/'))
    assert.equal(call.options.headers['xi-api-key'], 'private-test-key')
    assert.equal(JSON.parse(call.options.body).model_id, 'eleven_multilingual_v2')
    assert.equal(audio.headers.get('xi-api-key'), null)
    availableVoices = []
    const fallback = await handleSpeech(new Request(url, { headers }))
    assert.equal((await fallback.json()).defaultVoiceId, 'EXAVITQu4vr4xnSDxMaL')
    const fallbackAudio = await handleSpeech(new Request(url, { method: 'POST', headers, body: JSON.stringify({ text: 'Oi!', voiceId: '' }) }))
    assert.equal(fallbackAudio.status, 200)
    assert.ok(calls.some(item => item.url.endsWith('/text-to-speech/EXAVITQu4vr4xnSDxMaL')))
    availableVoices = [{ voice_id: '12345678901234567890_longer', name: 'Outra voz' }]
    const variedId = await handleSpeech(new Request(url, { headers }))
    assert.equal((await variedId.json()).voices[0].name, 'Outra voz')
  } finally { globalThis.fetch = originalFetch; process.env = previous }
})
