import { useEffect, useState } from 'react'
import { ArrowLeft, Bookmark, Clock3, Pencil, Plus, Trash2 } from 'lucide-react'
import MealPhoto from './MealPhoto'
import { foods, mealMacros } from './data'
import type { Meal } from './data'

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

export default function DishScreen({ meal, close, save, favorite, toggleFavorite, demo }: { meal: Meal; close: () => void; save: (meal: Meal) => void; favorite: boolean; toggleFavorite: () => void; demo: boolean }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(meal)
  const nutrition = mealMacros(meal)
  const total = meal.ingredients.reduce((sum, item) => sum + Math.max(0, item.grams), 0)
  const petals = [...meal.ingredients].sort((a, b) => b.grams - a.grams).slice(0, 6)
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    document.addEventListener('keydown', escape)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', escape); document.body.style.overflow = previous }
  }, [close])
  function submit(event: React.FormEvent) {
    event.preventDefault()
    const ingredients = draft.ingredients.map(item => ({ name: item.name.trim(), grams: Number(item.grams) })).filter(item => item.name && item.grams > 0)
    if (!draft.title.trim() || !ingredients.length) return
    save({ ...draft, title: draft.title.trim(), ingredients, steps: draft.steps.map(step => step.trim()).filter(Boolean) })
    setEditing(false)
  }
  function changeIngredient(index: number, key: 'name' | 'grams', value: string) {
    setDraft(current => ({ ...current, ingredients: current.ingredients.map((item, i) => i === index ? { ...item, [key]: key === 'grams' ? Number(value) : value } : item) }))
  }
  return <div className="dish-screen" role="dialog" aria-modal="true" aria-label={`Prato ${meal.title}`}>
    <div className="dish-shell">
      <header className="dish-topbar"><button onClick={close} aria-label="Voltar"><ArrowLeft size={24}/></button><span>Seu prato</span><button onClick={toggleFavorite} aria-label={favorite ? 'Remover dos favoritos' : 'Salvar favorito'} aria-pressed={favorite}><Bookmark size={23} fill={favorite ? '#f2be45' : 'none'} color={favorite ? '#f2be45' : '#25362b'}/></button></header>
      {editing ? <form className="dish-edit recipe-edit" onSubmit={submit}>
        <h1>Editar prato</h1><label>Nome do prato<input value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} required/></label>
        <label>Tempo de preparo (min)<input type="number" min="1" max="240" value={draft.minutes} onChange={e => setDraft({ ...draft, minutes: Number(e.target.value) })} required/></label>
        <h2>Ingredientes</h2>{draft.ingredients.map((item, index) => <div className="recipe-edit-row" key={index}><input list="dish-foods" aria-label={`Ingrediente ${index + 1}`} value={item.name} onChange={e => changeIngredient(index, 'name', e.target.value)} required/><input type="number" min="1" aria-label={`Gramas do ingrediente ${index + 1}`} value={item.grams} onChange={e => changeIngredient(index, 'grams', e.target.value)} required/><button type="button" className="icon-button" onClick={() => setDraft(current => ({ ...current, ingredients: current.ingredients.filter((_, i) => i !== index) }))} aria-label="Remover ingrediente"><Trash2 size={16}/></button></div>)}
        <datalist id="dish-foods">{Object.keys(foods).map(name => <option key={name} value={name}/>)}</datalist>
        <button type="button" className="text-link" onClick={() => setDraft(current => ({ ...current, ingredients: [...current.ingredients, { name: '', grams: 100 }] }))}><Plus size={16}/> Adicionar ingrediente</button>
        <label>Preparo (uma etapa por linha)<textarea rows={5} value={draft.steps.join('\n')} onChange={e => setDraft({ ...draft, steps: e.target.value.split('\n') })}/></label>
        <button className="button primary full">Salvar prato</button><button type="button" className="text-button" onClick={() => setEditing(false)}>Cancelar</button>
      </form> : <div className="dish-detail-layout">
        <div className="dish-visual-panel"><div className={`dish-flower dish-flower-count-${petals.length}`} aria-label="Proporção dos ingredientes por peso">
          {petals.map((item, index) => <div className={`dish-petal dish-petal-${index}`} key={`${item.name}-${index}`}><strong>{total ? number.format(item.grams / total * 100) : 0}%</strong><span>{item.name}</span></div>)}
          <MealPhoto meal={meal} demo={demo} className="dish-center-photo"/>
        </div></div>
        <div className="dish-detail-copy">
        <div className="dish-heading"><span>{meal.slot} · <Clock3 size={15}/> {meal.minutes} min</span><h1>{meal.title}</h1><p>{number.format(total)} g</p></div>
        <section className="dish-nutrition" aria-label="Nutrientes do prato"><div><strong>{number.format(nutrition.macros.kcal)}</strong><span>kcal</span></div><div><strong>{number.format(nutrition.macros.protein)} g</strong><span>Proteínas</span></div><div><strong>{number.format(nutrition.macros.carbs)} g</strong><span>Carboidratos</span></div><div><strong>{number.format(nutrition.macros.fat)} g</strong><span>Gorduras</span></div></section>
        <section className="dish-ingredients"><div className="dish-section-head"><h2>Ingredientes</h2><button onClick={() => { setDraft(meal); setEditing(true) }}><Pencil size={16}/> Editar</button></div>{meal.ingredients.map((item, index) => { const food = foods[item.name]; const ratio = item.grams / 100; return <div className="dish-ingredient" key={`${item.name}-${index}`}><span className="dish-ingredient-icon">{item.name.charAt(0).toUpperCase()}</span><div className="dish-ingredient-content"><div className="dish-ingredient-title"><strong>{item.name}</strong><span>{number.format(item.grams)} g</span></div><div className="dish-chips"><span>🌿 {food ? `${number.format(food.carbs * ratio)} g` : '—'} carb.</span><span>💧 {food ? `${number.format(food.fat * ratio)} g` : '—'} gord.</span><span>◈ {food ? `${number.format(food.protein * ratio)} g` : '—'} prot.</span></div></div></div> })}
          {!nutrition.complete && <p className="dish-note">Alguns ingredientes não têm dados nutricionais. Os valores exibidos são parciais.</p>}
          <p className="dish-note">Valores estimados por ingrediente. A foto é uma representação gerada por IA.</p>
        </section>
        <section className="dish-steps"><h2>Como preparar</h2><ol>{meal.steps.map((step, index) => <li key={index}>{step}</li>)}</ol></section>
        </div>
      </div>}
    </div>
  </div>
}
