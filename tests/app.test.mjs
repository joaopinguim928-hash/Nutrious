import test from 'node:test'
import assert from 'node:assert/strict'
import { shoppingNeeds, makeDemoPlan, initialData } from '../src/data.ts'
import { handle } from '../server/handlers.ts'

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

test('API usa as variáveis Appwrite existentes e bloqueia ingredientes incompatíveis', async () => {
  const previous = { ...process.env }
  const originalFetch = globalThis.fetch
  let prompt = ''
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
    prompt = JSON.parse(options.body).messages[0].content
    const days = Array.from({ length: 7 }, () => ({ meals: Array.from({ length: 3 }, () => ({ title: 'Aveia e banana', minutes: 10, ingredients: [{ name: 'Aveia', grams: 70 }, { name: 'Banana', grams: 100 }], steps: ['Misture.'] })) }))
    return Response.json({ success: true, result: { response: JSON.stringify({ days }) } })
  }
  try {
    const request = new Request('https://nutrious.vercel.app/api/plan', { method: 'POST', headers: { Authorization: 'Bearer test' }, body: JSON.stringify({ profile: { allergies: 'lactose e ovo', preferences: 'vegetariano' } }) })
    const response = await handle('plan', request)
    assert.equal(response.status, 200)
    assert.equal((await response.json()).plan.length, 7)
    assert.doesNotMatch(prompt, /Use somente[^.]*Iogurte natural/)
    assert.doesNotMatch(prompt, /Use somente[^.]*Frango grelhado/)
  } finally {
    globalThis.fetch = originalFetch
    process.env = previous
  }
})
