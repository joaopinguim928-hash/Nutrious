import type { AppData, DayPlan, Offer, Profile } from './data'
import { shoppingNeeds } from './data'

const endpoint = (import.meta.env.VITE_APPWRITE_ENDPOINT as string | undefined)?.replace(/\/$/, '')
const project = import.meta.env.VITE_APPWRITE_PROJECT_ID as string | undefined
const database = import.meta.env.VITE_APPWRITE_DATABASE_ID as string | undefined
const table = import.meta.env.VITE_APPWRITE_TABLE_ID as string | undefined
export const appwriteReady = Boolean(endpoint && project && database && table)
export const liveMode = appwriteReady
export type AppwriteUser = { $id: string; email: string; name?: string }
class AppwriteHttpError extends Error { constructor(message: string, public status: number) { super(message) } }

async function appwriteRequest<T>(path: string, method = 'GET', body?: object): Promise<T> {
  if (!endpoint || !project) throw new Error('Configure o projeto Appwrite na Vercel.')
  const res = await fetch(`/api/appwrite?path=${encodeURIComponent(path)}`, {
    method, credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {})
  })
  if (!res.ok) {
    const error = await res.json().catch(() => ({})) as { message?: string }
    throw new AppwriteHttpError(error.message || `Appwrite: erro ${res.status}`, res.status)
  }
  return res.status === 204 ? undefined as T : await res.json() as T
}

export function getCurrentUser() { return appwriteRequest<AppwriteUser>('/account') }
export async function register(email: string, password: string) {
  try {
    await appwriteRequest('/account', 'POST', { userId: 'unique()', email, password })
  } catch (error) {
    if (!(error instanceof AppwriteHttpError && error.status === 409)) throw error
    // A conta pode ter sido criada antes de uma falha ao iniciar a sessão.
  }
  return signIn(email, password)
}
export async function signIn(email: string, password: string) {
  await appwriteRequest('/account/sessions/email', 'POST', { email, password })
  return getCurrentUser()
}
export async function signOut() { await appwriteRequest('/account/sessions/current', 'DELETE') }
async function request<T>(path: string, body: object): Promise<T> {
  const res = await fetch(`/api${path}`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (res.status === 401) throw new Error('Sua sessão expirou. Saia e entre novamente na conta.')
  if (!res.ok) throw new Error(data.error || `Erro ${res.status}`)
  return data as T
}

export async function generatePlan(profile: Profile): Promise<DayPlan[]> {
  const data = await request<{ plan: DayPlan[] }>('/plan', { profile })
  return data.plan
}
export type ChatMessage = { role: 'user' | 'assistant'; content: string; offers?: Offer[] }
export type AssistantReply = { answer: string; offers?: Offer[] }
export async function askAssistantDetailed(messages: ChatMessage[], data: AppData): Promise<AssistantReply> {
  return request<AssistantReply>('/chat', { messages, profile: data.profile, context: {
    pantry: data.pantry.map(item => ({ name: item.name, grams: item.grams, barcode: item.barcode, nutrition: item.nutrition })),
    plan: data.plan.map(day => ({ date: day.date, meals: day.meals.map(meal => ({ title: meal.title, slot: meal.slot, ingredients: meal.ingredients, steps: meal.steps })) })),
    needs: data.plan.length ? shoppingNeeds(data).filter(item => !data.checked.includes(item.name)) : []
  } })
}
export async function askAssistant(messages: ChatMessage[], data: AppData) {
  return (await askAssistantDetailed(messages, data)).answer
}
export async function transcribeAudio(audio: string) {
  const data = await request<{ text: string }>('/transcribe', { audio })
  return data.text
}
export type ElevenVoice = { id: string; name: string }
export async function listSpeechVoices(): Promise<{ voices: ElevenVoice[]; defaultVoiceId: string }> {
  const response = await fetch('/api/speech', { credentials: 'same-origin' })
  const data = await response.json().catch(() => ({})) as { voices?: ElevenVoice[]; defaultVoiceId?: string; error?: string }
  if (!response.ok) throw new Error(data.error || `Erro ${response.status}`)
  return { voices: data.voices || [], defaultVoiceId: data.defaultVoiceId || '' }
}
export async function synthesizeSpeech(text: string, voiceId: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch('/api/speech', {
    method: 'POST', credentials: 'same-origin', signal,
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voiceId })
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({})) as { error?: string }
    throw new Error(data.error || `ElevenLabs: erro ${response.status}`)
  }
  return response.arrayBuffer()
}
export async function findOffers(items: string[], city: string, cep: string): Promise<Offer[]> {
  const data = await request<{ offers: Offer[] }>('/offers', { items, city, cep })
  return data.offers
}
export async function findProduct(barcode: string) {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json`)
  if (!res.ok) throw new Error('Não foi possível consultar este código.')
  const data = await res.json()
  if (data.status !== 1 || !data.product) throw new Error('Produto não encontrado. Você pode adicioná-lo manualmente.')
  return data.product as { product_name?: string; brands?: string; nutriments?: Record<string, number>; quantity?: string; image_front_small_url?: string }
}

function rowPath(userId?: string) {
  const base = `/tablesdb/${encodeURIComponent(database!)}/tables/${encodeURIComponent(table!)}/rows`
  return userId ? `${base}/${encodeURIComponent(userId)}` : base
}
export async function loadData(userId: string): Promise<AppData | null> {
  try {
    const row = await appwriteRequest<{ payload: string }>(rowPath(userId))
    return JSON.parse(row.payload) as AppData
  } catch (error) {
    if (error instanceof AppwriteHttpError && error.status === 404) return null
    throw error
  }
}
export async function saveData(userId: string, data: AppData) {
  const payload = JSON.stringify(data)
  try {
    await appwriteRequest(rowPath(userId), 'PATCH', { data: { payload } })
  } catch (error) {
    if (!(error instanceof AppwriteHttpError && error.status === 404)) throw error
    await appwriteRequest(rowPath(), 'POST', {
      rowId: userId, data: { payload },
      permissions: [`read("user:${userId}")`, `update("user:${userId}")`, `delete("user:${userId}")`]
    })
  }
}
