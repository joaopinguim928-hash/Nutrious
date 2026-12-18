export type Macros = { kcal: number; protein: number; carbs: number; fat: number }
export type Ingredient = { name: string; grams: number }
export type Meal = { id: string; title: string; slot: 'Café da manhã' | 'Almoço' | 'Jantar'; emoji: string; color: string; minutes: number; ingredients: Ingredient[]; steps: string[] }
export type DayPlan = { date: string; meals: Meal[] }
export type Profile = { name: string; city: string; cep: string; people: number; calories: number; protein: number; carbs: number; fat: number; allergies: string; preferences: string; goal: string }
export type PantryItem = { id: string; name: string; grams: number; emoji: string; ingredient?: string; barcode?: string; nutrition?: Partial<Macros> & { sugar?: number; addedSugar?: number }; source?: string }
export type Offer = { item: string; title: string; store: string; price: number; url: string; checkedAt: string }
export type AppData = { profile: Profile; plan: DayPlan[]; pantry: PantryItem[]; checked: string[]; profileCompleted?: boolean; favorites?: string[] }

export const foods: Record<string, Macros> = {
  'Aveia': { kcal: 389, protein: 16.9, carbs: 66.3, fat: 6.9 },
  'Banana': { kcal: 89, protein: 1.1, carbs: 22.8, fat: 0.3 },
  'Iogurte natural': { kcal: 61, protein: 3.5, carbs: 4.7, fat: 3.3 },
  'Ovo': { kcal: 143, protein: 12.6, carbs: 0.7, fat: 9.5 },
  'Pão integral': { kcal: 247, protein: 13, carbs: 41, fat: 4.2 },
  'Mamão': { kcal: 43, protein: 0.5, carbs: 10.8, fat: 0.3 },
  'Arroz integral': { kcal: 111, protein: 2.6, carbs: 23, fat: 0.9 },
  'Feijão cozido': { kcal: 76, protein: 4.8, carbs: 13.6, fat: 0.5 },
  'Frango grelhado': { kcal: 165, protein: 31, carbs: 0, fat: 3.6 },
  'Tomate': { kcal: 18, protein: 0.9, carbs: 3.9, fat: 0.2 },
  'Alface': { kcal: 15, protein: 1.4, carbs: 2.9, fat: 0.2 },
  'Azeite': { kcal: 884, protein: 0, carbs: 0, fat: 100 },
  'Batata-doce': { kcal: 86, protein: 1.6, carbs: 20.1, fat: 0.1 },
  'Brócolis': { kcal: 34, protein: 2.8, carbs: 6.6, fat: 0.4 },
  'Salmão': { kcal: 208, protein: 20, carbs: 0, fat: 13 },
  'Macarrão integral': { kcal: 124, protein: 5.3, carbs: 26.5, fat: 0.5 },
  'Queijo branco': { kcal: 264, protein: 17, carbs: 3.1, fat: 20 },
  'Abacate': { kcal: 160, protein: 2, carbs: 8.5, fat: 14.7 },
  'Maçã': { kcal: 52, protein: 0.3, carbs: 13.8, fat: 0.2 },
  'Cenoura': { kcal: 41, protein: 0.9, carbs: 9.6, fat: 0.2 },
  'Grão-de-bico': { kcal: 164, protein: 8.9, carbs: 27.4, fat: 2.6 }
}

const recipes: Omit<Meal, 'id'>[] = [
  { title: 'Bowl de banana e aveia', slot: 'Café da manhã', emoji: '🥣', color: 'peach', minutes: 8, ingredients: [{ name: 'Aveia', grams: 70 }, { name: 'Banana', grams: 110 }, { name: 'Iogurte natural', grams: 170 }], steps: ['Coloque o iogurte em uma tigela.', 'Adicione a aveia e a banana em rodelas.', 'Misture e sirva.'] },
  { title: 'Ovos e pão integral', slot: 'Café da manhã', emoji: '🍳', color: 'yellow', minutes: 12, ingredients: [{ name: 'Ovo', grams: 100 }, { name: 'Pão integral', grams: 90 }, { name: 'Mamão', grams: 150 }], steps: ['Prepare os ovos em uma frigideira antiaderente.', 'Sirva com pão integral e mamão.'] },
  { title: 'Frango, arroz e feijão', slot: 'Almoço', emoji: '🍚', color: 'green', minutes: 30, ingredients: [{ name: 'Frango grelhado', grams: 170 }, { name: 'Arroz integral', grams: 200 }, { name: 'Feijão cozido', grams: 150 }, { name: 'Tomate', grams: 80 }, { name: 'Alface', grams: 50 }], steps: ['Cozinhe o arroz e o feijão.', 'Grelhe o frango até cozinhar completamente.', 'Sirva com tomate e alface.'] },
  { title: 'Salmão e batata-doce', slot: 'Almoço', emoji: '🐟', color: 'lavender', minutes: 35, ingredients: [{ name: 'Salmão', grams: 150 }, { name: 'Batata-doce', grams: 230 }, { name: 'Brócolis', grams: 120 }, { name: 'Azeite', grams: 10 }], steps: ['Asse a batata-doce até ficar macia.', 'Prepare o salmão e cozinhe o brócolis.', 'Finalize com azeite.'] },
  { title: 'Macarrão com frango', slot: 'Jantar', emoji: '🍝', color: 'pink', minutes: 25, ingredients: [{ name: 'Macarrão integral', grams: 220 }, { name: 'Frango grelhado', grams: 120 }, { name: 'Tomate', grams: 120 }, { name: 'Azeite', grams: 10 }], steps: ['Cozinhe o macarrão.', 'Misture o frango e o tomate aquecido.', 'Finalize com azeite.'] },
  { title: 'Salada de grão-de-bico', slot: 'Jantar', emoji: '🥗', color: 'green', minutes: 18, ingredients: [{ name: 'Grão-de-bico', grams: 200 }, { name: 'Tomate', grams: 100 }, { name: 'Cenoura', grams: 100 }, { name: 'Queijo branco', grams: 60 }, { name: 'Azeite', grams: 8 }], steps: ['Misture o grão-de-bico cozido com os vegetais.', 'Acrescente queijo branco e azeite.', 'Sirva fresco.'] }
]

export function makeDemoPlan(start = new Date()): DayPlan[] {
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(start); day.setDate(day.getDate() + i)
    const offsets = [i % 2, 2 + i % 2, 4 + i % 2]
    return { date: day.toISOString().slice(0, 10), meals: offsets.map((r, j) => ({ ...recipes[r], id: `${i}-${j}` })) }
  })
}

export const initialData: AppData = {
  profile: { name: 'Você', city: 'São Paulo', cep: '', people: 1, calories: 2000, protein: 120, carbs: 240, fat: 65, allergies: '', preferences: '', goal: 'Comer melhor' },
  plan: makeDemoPlan(),
  pantry: [
    { id: 'p1', name: 'Aveia', grams: 400, emoji: '🌾' },
    { id: 'p2', name: 'Banana', grams: 500, emoji: '🍌' },
    { id: 'p3', name: 'Arroz integral', grams: 900, emoji: '🍚' },
    { id: 'p4', name: 'Ovo', grams: 400, emoji: '🥚' }
  ], checked: []
}

export function emptyData(name = 'Você'): AppData {
  return { profile: { ...initialData.profile, name, city: '', cep: '' }, plan: [], pantry: [], checked: [], profileCompleted: false }
}

export function mealMacros(meal: Meal): { macros: Macros; complete: boolean } {
  const macros: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  let complete = true
  for (const ingredient of meal.ingredients) {
    const data = foods[ingredient.name]
    if (!data) { complete = false; continue }
    for (const key of Object.keys(macros) as (keyof Macros)[]) macros[key] += data[key] * ingredient.grams / 100
  }
  return { macros, complete }
}

export function dayMacros(day: DayPlan) {
  const macros: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  let complete = true
  for (const meal of day.meals) {
    const m = mealMacros(meal)
    complete &&= m.complete
    for (const key of Object.keys(macros) as (keyof Macros)[]) macros[key] += m.macros[key]
  }
  return { macros, complete }
}

export function shoppingNeeds(data: AppData) {
  const needed: Record<string, number> = {}
  data.plan.forEach(day => day.meals.forEach(meal => meal.ingredients.forEach(ingredient => {
    needed[ingredient.name] = (needed[ingredient.name] || 0) + ingredient.grams * data.profile.people
  })))
  data.pantry.forEach(item => {
    const ingredient = item.ingredient || matchIngredient(item.name)
    if (ingredient && ingredient in needed) needed[ingredient] = Math.max(0, needed[ingredient] - item.grams)
  })
  return Object.entries(needed).filter(([, grams]) => grams > 0).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')).map(([name, grams]) => ({ name, grams: Math.ceil(grams) }))
}

export function matchIngredient(name: string): string | undefined {
  const clean = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLocaleLowerCase('pt-BR')
  return Object.keys(foods).find(food => clean(food) === clean(name))
}

export const iconFor = (name: string) => ({ 'Banana': '🍌', 'Maçã': '🍎', 'Tomate': '🍅', 'Cenoura': '🥕', 'Ovo': '🥚', 'Aveia': '🌾', 'Arroz integral': '🍚', 'Brócolis': '🥦', 'Salmão': '🐟', 'Frango grelhado': '🍗', 'Alface': '🥬', 'Iogurte natural': '🥛' } as Record<string, string>)[name] || '🥗'
