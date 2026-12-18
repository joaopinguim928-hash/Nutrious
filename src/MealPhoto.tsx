import { useEffect, useState } from 'react'
import type { Meal } from './data'
import { getMealPhoto, mealPhotoKey } from './mealImageStore'

export default function MealPhoto({ meal, demo = false, className = '' }: { meal: Meal; demo?: boolean; className?: string }) {
  const [src, setSrc] = useState('')
  const [error, setError] = useState('')
  const key = mealPhotoKey(meal)
  useEffect(() => {
    if (demo) return
    let mounted = true
    setSrc(''); setError('')
    getMealPhoto(meal).then(url => { if (mounted) setSrc(url) }).catch(reason => { if (mounted) setError((reason as Error).message) })
    return () => { mounted = false }
  }, [key, demo])
  return <div className={`meal-photo ${className}`}>
    {src ? <img src={src} alt={`Foto ilustrativa de ${meal.title}`} loading="lazy"/> : <span className="meal-photo-placeholder">{error || (demo ? 'Fotos disponíveis na sua conta' : 'Preparando foto do prato...')}</span>}
  </div>
}
