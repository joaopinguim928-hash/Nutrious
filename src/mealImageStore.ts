import type { DayPlan, Meal } from './data'

type StoredPhoto = { key: string; blob: Blob }
const photos = new Map<string, Promise<string>>()
let database: Promise<IDBDatabase> | undefined

export function mealPhotoKey(meal: Meal) {
  return JSON.stringify({ title: meal.title, ingredients: meal.ingredients })
}

function openDatabase(): Promise<IDBDatabase> {
  if (!database) database = new Promise((resolve, reject) => {
    const request = indexedDB.open('nutripomar-photos', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath: 'key' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return database
}

async function readPhoto(key: string): Promise<Blob | undefined> {
  if (!('indexedDB' in window)) return undefined
  try {
    const db = await openDatabase()
    return await new Promise((resolve, reject) => {
      const request = db.transaction('photos', 'readonly').objectStore('photos').get(key)
      request.onsuccess = () => resolve((request.result as StoredPhoto | undefined)?.blob)
      request.onerror = () => reject(request.error)
    })
  } catch { return undefined }
}

async function savePhoto(key: string, blob: Blob): Promise<void> {
  if (!('indexedDB' in window)) return
  try {
    const db = await openDatabase()
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('photos', 'readwrite')
      transaction.objectStore('photos').put({ key, blob } satisfies StoredPhoto)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
    })
  } catch { /* A foto continua disponível nesta sessão se o armazenamento estiver cheio. */ }
}

export function getMealPhoto(meal: Meal): Promise<string> {
  const key = mealPhotoKey(meal)
  let pending = photos.get(key)
  if (!pending) {
    pending = (async () => {
      const cached = await readPhoto(key)
      if (cached) return URL.createObjectURL(cached)
      const response = await fetch('/api/meal-image', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }, body: key
      })
      if (!response.ok) {
        const message = await response.json().catch(() => ({})) as { error?: string }
        throw new Error(message.error || 'Foto indisponível no momento.')
      }
      const blob = await response.blob()
      if (!blob.type.startsWith('image/') || !blob.size) throw new Error('A foto recebida é inválida.')
      await savePhoto(key, blob)
      return URL.createObjectURL(blob)
    })().catch(error => { photos.delete(key); throw error })
    photos.set(key, pending)
  }
  return pending
}

export async function preparePlanPhotos(plan: DayPlan[]) {
  const unique = [...new Map(plan.flatMap(day => day.meals).map(meal => [mealPhotoKey(meal), meal])).values()]
  let next = 0
  await Promise.all(Array.from({ length: Math.min(2, unique.length) }, async () => {
    while (next < unique.length) {
      const meal = unique[next++]
      await getMealPhoto(meal).catch(() => undefined)
    }
  }))
}
