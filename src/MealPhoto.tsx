import { useEffect, useState } from 'react'
import type { Meal } from './data'

const photos = new Map<string, Promise<string>>()

function photoFor(meal: Meal) {
  const input = { title: meal.title, ingredients: meal.ingredients }
  const key = JSON.stringify(input)
  let pending = photos.get(key)
  if (!pending) {
    pending = fetch('/api/meal-image', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' }, body: key
    }).then(async response => {
      if (!response.ok) {
        const message = await response.json().catch(() => ({})) as { error?: string }
        throw new Error(message.error || 'Foto indisponível no momento.')
      }
      return URL.createObjectURL(await response.blob())
    }).catch(error => { photos.delete(key); throw error })
    photos.set(key, pending)
  }
  return pending
}

export default function MealPhoto({ meal, demo = false, className = '' }: { meal: Meal; demo?: boolean; className?: string }) {
  const [src, setSrc] = useState('')
  const [error, setError] = useState('')
  const key = JSON.stringify({ title: meal.title, ingredients: meal.ingredients })
  useEffect(() => {
    if (demo) return
    let mounted = true
    setSrc(''); setError('')
    photoFor(meal).then(url => { if (mounted) setSrc(url) }).catch(reason => { if (mounted) setError((reason as Error).message) })
    return () => { mounted = false }
  }, [key, demo])
  return <div className={`meal-photo ${className}`}>
    {src ? <img src={src} alt={`Foto ilustrativa de ${meal.title}`} loading="lazy"/> : <span className="meal-photo-placeholder">{error || (demo ? 'Fotos disponíveis na sua conta' : 'Preparando foto do prato...')}</span>}
  </div>
}
