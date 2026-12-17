import type { Meal } from './data'

const palette = [
  { fill: '#e6a55d', detail: '#b9653f' },
  { fill: '#77ad59', detail: '#3d7847' },
  { fill: '#f1ce69', detail: '#d69a39' },
  { fill: '#d88663', detail: '#a34840' },
  { fill: '#a5ba72', detail: '#658748' },
  { fill: '#c49778', detail: '#805643' },
  { fill: '#d6b987', detail: '#9c794f' },
  { fill: '#91ba84', detail: '#528761' }
]

function colors(name: string, index: number) {
  const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (/tomate/.test(key)) return { fill: '#e6765b', detail: '#b8413e' }
  if (/alface|brocolis|espinafre|couve/.test(key)) return { fill: '#78b860', detail: '#3f8449' }
  if (/banana|mamao|milho/.test(key)) return { fill: '#f5c765', detail: '#dd9446' }
  if (/frango|salmao|peixe|carne/.test(key)) return { fill: '#e5a179', detail: '#a95d4b' }
  if (/arroz|aveia|macarrao|pao/.test(key)) return { fill: '#dcc59a', detail: '#a78d69' }
  if (/feijao|grao-de-bico/.test(key)) return { fill: '#ae8569', detail: '#755746' }
  if (/ovo|iogurte|queijo/.test(key)) return { fill: '#f6e9ba', detail: '#e2bc69' }
  return palette[index % palette.length]
}

function FoodMotif({ name, fill, detail }: { name: string; fill: string; detail: string }) {
  const key = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (/ovo/.test(key)) return <><ellipse rx="28" ry="21" fill="#fffaf0"/><circle r="12" fill="#f5b842"/><circle cx="-4" cy="-4" r="4" fill="#ffe3a0"/></>
  if (/tomate/.test(key)) return <>{[-18, 7, 21].map((x, i) => <g key={i} transform={`translate(${x} ${(i % 2) * 12 - 6})`}><circle r="13" fill="#df5b49" stroke="#f6a280" strokeWidth="2"/><circle r="4" fill="#f2c67a"/><path d="M-7-5Q0-13 7-5" fill="none" stroke="#f7d8a5" strokeWidth="2"/></g>)}</>
  if (/alface|brocolis|espinafre|couve/.test(key)) return <>{[-20, 0, 20].map((x, i) => <path key={i} d={`M${x} 15 Q${x - 24} -15 ${x} -25 Q${x + 25} -13 ${x} 15Z`} fill={i % 2 ? '#5d9b55' : '#83bd69'} stroke="#3d884d" strokeWidth="2"/>)}</>
  if (/banana|mamao|maca|abacate/.test(key)) return <>{[-15, 3, 21].map((x, i) => <g key={i} transform={`translate(${x} ${(i % 2) * 10 - 5}) rotate(-24)`}><ellipse rx="13" ry="19" fill={fill} stroke={detail} strokeWidth="2"/><ellipse rx="7" ry="12" fill="#f9e9a5"/></g>)}</>
  if (/frango|salmao|peixe|carne/.test(key)) return <>{[-16, 0, 16].map((x, i) => <g key={i} transform={`translate(${x} ${(i % 2) * 7}) rotate(18)`}><rect x="-8" y="-24" width="16" height="47" rx="8" fill={fill} stroke={detail} strokeWidth="2"/><path d="M-3-15v29M3-14v29" stroke={detail} strokeWidth="2" opacity=".7"/></g>)}</>
  if (/arroz|aveia|macarrao|pao|grao-de-bico|feijao/.test(key)) return <>{Array.from({ length: 13 }, (_, i) => { const angle = i * 2.4, radius = 8 + (i % 4) * 6; return <ellipse key={i} cx={Math.cos(angle) * radius} cy={Math.sin(angle) * radius} rx="5" ry="8" transform={`rotate(${i * 37} ${Math.cos(angle) * radius} ${Math.sin(angle) * radius})`} fill={i % 3 ? fill : detail} stroke="#fff5dd" strokeWidth="1"/> })}</>
  return <>{[-18, 0, 18].map((x, i) => <circle key={i} cx={x} cy={(i % 2) * 11 - 5} r="16" fill={fill} stroke={detail} strokeWidth="2"/>)}</>
}

export default function MealPlate({ meal }: { meal: Meal }) {
  const names = meal.ingredients.map(item => item.name)
  const count = Math.max(1, names.length)
  const sectors = names.map((name, index) => {
    const start = -Math.PI / 2 + 2 * Math.PI * index / count
    const end = -Math.PI / 2 + 2 * Math.PI * (index + 1) / count
    const middle = (start + end) / 2
    const radius = 111
    const x1 = 240 + radius * Math.cos(start), y1 = 150 + radius * Math.sin(start)
    const x2 = 240 + radius * Math.cos(end), y2 = 150 + radius * Math.sin(end)
    const path = `M 240 150 L ${x1} ${y1} A ${radius} ${radius} 0 ${end - start > Math.PI ? 1 : 0} 1 ${x2} ${y2} Z`
    const centerX = 240 + 67 * Math.cos(middle), centerY = 150 + 67 * Math.sin(middle)
    const color = colors(name, index)
    return <g key={`${name}-${index}`}><path d={path} fill={color.fill} opacity=".28" stroke="#fff9e9" strokeWidth="3"><title>{name}</title></path>{Array.from({ length: 5 }, (_, dot) => {
      const angle = middle + (dot - 2) * Math.min(.12, .6 / count)
      const distance = 42 + (dot % 3) * 14
      return <ellipse key={dot} cx={240 + distance * Math.cos(angle)} cy={150 + distance * Math.sin(angle)} rx={dot % 2 ? 9 : 12} ry={dot % 2 ? 6 : 8} transform={`rotate(${middle * 180 / Math.PI + 80} ${240 + distance * Math.cos(angle)} ${150 + distance * Math.sin(angle)})`} fill={color.detail} opacity=".55"/>
    })}<g transform={`translate(${centerX} ${centerY}) scale(${count > 5 ? .72 : .9})`}><FoodMotif name={name} fill={color.fill} detail={color.detail}/></g></g>
  })
  return <svg className="meal-plate" viewBox="0 0 480 300" role="img" aria-label={`Ilustração do prato com ${names.join(', ')}`} preserveAspectRatio="xMidYMid meet"><defs><filter id="plateShadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="13" stdDeviation="12" floodColor="#5a7044" floodOpacity=".2"/></filter><clipPath id="plateClip"><circle cx="240" cy="150" r="111"/></clipPath></defs><ellipse cx="240" cy="156" rx="141" ry="139" fill="#fefdf8" filter="url(#plateShadow)"/><circle cx="240" cy="150" r="121" fill="#f9f7ed" stroke="#e3e7d7" strokeWidth="3"/><g clipPath="url(#plateClip)">{sectors}</g><circle cx="240" cy="150" r="112" fill="none" stroke="#fffdf5" strokeWidth="5"/></svg>
}
