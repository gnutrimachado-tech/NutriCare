'use client'

import { useState, useCallback, useRef, useEffect, useId, useMemo } from 'react'
import { TBCA_FOODS, type TBCAFood } from './tbca-data'
import { FOOD_PREPARATION_OPTIONS, getFoodPreparationForm } from '@/lib/foodConversion'

function parseNumericInput(value: string): number {
  const normalized = value.trim().includes(',')
    ? value.trim().replace(/\./g, '').replace(',', '.')
    : value.trim()
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : 0
}

function normalizeFoodName(name: string): string {
  return name.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
}

type PlanoAlimentarProps = {
  pacienteId?: string
  sexoPaciente: 'Feminino' | 'Masculino'
  nomePaciente?: string
  gastoCaloricoTotal?: number | null
}

// ==================== UNIT CONVERSION FACTORS ====================
const UNIT_FACTORS: Record<string, number> = {
  g: 1,
  ml: 1,
  unid: 50,
  fatias: 30,
  'col. sopa': 15,
  'col. cha': 5,
  porcao: 100,
  xicara: 240,
}

function getUnitFactor(foodName: string, unit: string): number {
  if (unit === 'unid' && normalizeFoodName(foodName) === normalizeFoodName('Crepioca - (tapioca 65g) (1 und ovo)')) return 115
  return UNIT_FACTORS[unit] || 1
}

const UNIT_OPTIONS = [
  { value: 'g', label: 'gramas' },
  { value: 'ml', label: 'ml' },
  { value: 'unid', label: 'unidade' },
  { value: 'fatias', label: 'fatias' },
]

// ==================== DIETARY STRATEGIES ====================
interface Strategy {
  name: string
  prot: number
  carb: number
  fat: number
}

const STRATEGIES: Strategy[] = [
  { name: 'NormoCalorica', prot: 33, carb: 34, fat: 33 },
  { name: 'High Carb + High Protein', prot: 20, carb: 65, fat: 15 },
  { name: 'Dieta 40:40:20', prot: 40, carb: 40, fat: 20 },
  { name: 'Dieta 33:33:33', prot: 33, carb: 33, fat: 33 },
  { name: 'Dieta Keto', prot: 25, carb: 10, fat: 65 },
  { name: 'Dieta Hipocalórica', prot: 35, carb: 45, fat: 20 },
  { name: 'Dieta Low Carb', prot: 40, carb: 15, fat: 45 },
]

// ==================== MICRONUTRIENT IDR ====================
interface MicroIDR {
  name: string
  unit: string
  male: number
  female: number
}

const MICRO_IDR: MicroIDR[] = [
  { name: 'Vitamina A', unit: 'mcg', male: 900, female: 700 },
  { name: 'Vitamina C', unit: 'mg', male: 90, female: 75 },
  { name: 'Ferro', unit: 'mg', male: 8, female: 18 },
  { name: 'Cálcio', unit: 'mg', male: 1000, female: 1000 },
  { name: 'Fibras', unit: 'g', male: 38, female: 25 },
]

const MICRO_EXPANDED: MicroIDR[] = [
  { name: 'Vitamina D', unit: 'mcg', male: 15, female: 15 },
  { name: 'Vitamina E', unit: 'mg', male: 15, female: 15 },
  { name: 'Vitamina K', unit: 'mcg', male: 120, female: 90 },
  { name: 'Vitamina B1', unit: 'mg', male: 1.2, female: 1.1 },
  { name: 'Vitamina B2', unit: 'mg', male: 1.3, female: 1.1 },
  { name: 'Vitamina B3', unit: 'mg', male: 16, female: 14 },
  { name: 'Vitamina B5', unit: 'mg', male: 5, female: 5 },
  { name: 'Vitamina B6', unit: 'mg', male: 1.3, female: 1.3 },
  { name: 'Vitamina B7', unit: 'mcg', male: 30, female: 30 },
  { name: 'Vitamina B9', unit: 'mcg', male: 400, female: 400 },
  { name: 'Vitamina B12', unit: 'mcg', male: 2.4, female: 2.4 },
  { name: 'Magnésio', unit: 'mg', male: 420, female: 320 },
  { name: 'Fósforo', unit: 'mg', male: 700, female: 700 },
  { name: 'Potássio', unit: 'mg', male: 3400, female: 2600 },
  { name: 'Sódio', unit: 'mg', male: 1500, female: 1500 },
  { name: 'Zinco', unit: 'mg', male: 11, female: 8 },
  { name: 'Cobre', unit: 'mcg', male: 900, female: 900 },
  { name: 'Manganês', unit: 'mg', male: 2.3, female: 1.8 },
  { name: 'Selênio', unit: 'mcg', male: 55, female: 55 },
  { name: 'Cromo', unit: 'mcg', male: 35, female: 25 },
  { name: 'Molibdênio', unit: 'mcg', male: 45, female: 45 },
  { name: 'Iodo', unit: 'mcg', male: 150, female: 150 },
]

const MICRO_CADASTRO = [
  'Vitamina A (mcg)', 'Vitamina C (mg)', 'Vitamina D (mcg)', 'Vitamina E (mg)',
  'Vitamina K (mcg)', 'Vitamina B1 (mg)', 'Vitamina B2 (mg)', 'Vitamina B3 (mg)',
  'Vitamina B5 (mg)', 'Vitamina B6 (mg)', 'Vitamina B7 (mcg)', 'Vitamina B9 (mcg)',
  'Vitamina B12 (mcg)', 'Fibras (g)', 'Cálcio (mg)', 'Ferro (mg)',
  'Magnésio (mg)', 'Fósforo (mg)', 'Potássio (mg)', 'Sódio (mg)',
  'Zinco (mg)', 'Cobre (mcg)', 'Manganês (mg)', 'Selênio (mcg)',
  'Cromo (mcg)', 'Molibdênio (mcg)', 'Iodo (mcg)',
]

// Liga o nome do micronutriente à chave correspondente na tabela TACO (TBCAFood).
// Apenas micronutrientes medidos pela TACO entram aqui.
const MICRO_KEY: Record<string, keyof TBCAFood> = {
  'Vitamina A': 'va',
  'Vitamina C': 'vc',
  'Vitamina B1': 'b1',
  'Vitamina B2': 'b2',
  'Vitamina B3': 'b3',
  'Vitamina B6': 'b6',
  Ferro: 'fe',
  Cálcio: 'ca',
  Fibras: 'f',
  Magnésio: 'mg',
  Fósforo: 'fo',
  Potássio: 'po',
  Sódio: 'na',
  Zinco: 'zn',
  Cobre: 'cu',
  Manganês: 'mn',
  // Complemento TBCA (USP/FoRC):
  'Vitamina D': 'vd',
  'Vitamina E': 've',
  'Vitamina B9': 'b9',
  'Vitamina B12': 'b12',
  Selênio: 'se',
}

// ==================== NUMBER FORMATTING ====================
function fmtNum(n: number): string {
  return n.toFixed(1).replace('.', ',')
}

function fmtKcalTotal(n: number): string {
  // Formato: 1.770 (sem decimal, separador de milhar pt-BR)
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

// ==================== TYPES ====================
interface FoodItem {
  id: string
  name: string
  qty: number
  unit: string
  prot: number
  carb: number
  fat: number
  kcal: number
  baseGrams: number
  forma_preparo?: string
}

interface SubItem {
  id: string
  name: string
  qty: number
  unit: string
  prot: number
  carb: number
  fat: number
  kcal: number
  forma_preparo?: string
}

interface Meal {
  id: string
  name: string
  icon: string
  colorClass: string
  time: string
  foods: FoodItem[]
  subs: Record<string, SubItem[]>
  collapsed: boolean
  editing: boolean
  editingTime: boolean
}

// ==================== HELPER: calculate macros from TBCA ====================
function calcMacros(food: TBCAFood, qty: number, unit: string) {
  const grams = qty * getUnitFactor(food.n, unit)
  const factor = grams / 100
  return {
    prot: Math.round(food.p * factor * 10) / 10,
    carb: Math.round(food.c * factor * 10) / 10,
    fat: Math.round(food.l * factor * 10) / 10,
    kcal: Math.round(food.k * factor),
    baseGrams: grams,
  }
}

// ==================== INITIAL MEALS ====================
function createInitialMeals(): Meal[] {
  return [
    {
      id: 'cafe',
      name: 'Café da Manhã',
      icon: '',
      colorClass: 'cafe',
      time: '07:00h',
      foods: [
        { id: 'f1', name: '', qty: 0, unit: 'g', prot: 0, carb: 0, fat: 0, kcal: 0, baseGrams: 100 },
      ],
      subs: {},
      collapsed: false,
      editing: false,
      editingTime: false,
    },
    {
      id: 'almoco',
      name: 'Almoço',
      icon: '',
      colorClass: 'almoco',
      time: '12:00h',
      foods: [
        { id: 'f4', name: '', qty: 0, unit: 'g', prot: 0, carb: 0, fat: 0, kcal: 0, baseGrams: 100 },
      ],
      subs: {},
      collapsed: false,
      editing: false,
      editingTime: false,
    },
    {
      id: 'lanche',
      name: 'Lanche da Tarde',
      icon: '',
      colorClass: 'lanche',
      time: '15:30h',
      foods: [
        { id: 'f8', name: '', qty: 0, unit: 'g', prot: 0, carb: 0, fat: 0, kcal: 0, baseGrams: 100 },
      ],
      subs: {},
      collapsed: false,
      editing: false,
      editingTime: false,
    },
    {
      id: 'jantar',
      name: 'Jantar',
      icon: '',
      colorClass: 'jantar',
      time: '19:00h',
      foods: [
        { id: 'f10', name: '', qty: 0, unit: 'g', prot: 0, carb: 0, fat: 0, kcal: 0, baseGrams: 100 },
      ],
      subs: {},
      collapsed: false,
      editing: false,
      editingTime: false,
    },
    {
      id: 'ceia',
      name: 'Ceia',
      icon: '',
      colorClass: 'ceia',
      time: '21:30h',
      foods: [
        { id: 'f13', name: '', qty: 0, unit: 'g', prot: 0, carb: 0, fat: 0, kcal: 0, baseGrams: 100 },
      ],
      subs: {},
      collapsed: false,
      editing: false,
      editingTime: false,
    },
  ]
}

// ==================== AUTOCOMPLETE COMPONENT ====================
function TacoAutocomplete({
  value,
  onChange,
  onSelect,
  foods,
  placeholder,
  style,
}: {
  value: string
  onChange: (v: string) => void
  onSelect: (food: TBCAFood) => void
  foods: TBCAFood[]
  placeholder?: string
  style?: React.CSSProperties
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const wrapperRef = useRef<HTMLDivElement>(null)

  const filtered = useCallback(() => {
    const words = query
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 0)
    if (words.length === 0) return [] // nada pré-preenchido: só mostra ao digitar
    const results: TBCAFood[] = []
    for (const food of foods) {
      if (results.length >= 15) break
      const name = food.n.toLowerCase()
      if (words.every((w) => name.includes(w))) results.push(food)
    }
    return results
  }, [foods, query])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <div ref={wrapperRef} style={{ position: 'relative', ...style }}>
      <input
        type="text"
        value={value}
        placeholder={placeholder || ''}
        onChange={(e) => {
          onChange(e.target.value)
          setQuery(e.target.value)
          setOpen(true)
        }}
        onFocus={() => {
          setQuery(value)
          setOpen(true)
        }}
        style={{
          width: '100%',
          padding: '5px 10px',
          border: '1.5px solid #e2e8f0',
          borderRadius: 8,
          fontSize: 12,
          background: '#fff',
          minWidth: 130,
          fontWeight: 500,
        }}
      />
      {open && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            background: '#fff',
            border: '1.5px solid #e2e8f0',
            borderTop: 'none',
            borderRadius: '0 0 10px 10px',
            maxHeight: 220,
            overflowY: 'auto',
            zIndex: 100,
            boxShadow: '0 8px 25px rgba(0,0,0,0.12)',
          }}
        >
          {filtered().length === 0 ? (
            <div style={{ padding: '8px 12px', fontSize: 12, color: '#a0aec0', fontStyle: 'italic' }}>
              Nenhum alimento encontrado
            </div>
          ) : (
            filtered().map((food, i) => (
              <div
                key={i}
                onMouseDown={() => {
                  onSelect(food)
                  onChange(food.n)
                  setOpen(false)
                }}
                style={{
                  padding: '8px 12px',
                  fontSize: 12,
                  cursor: 'pointer',
                  borderBottom: '1px solid #f7fafc',
                  fontWeight: 500,
                }}
                onMouseEnter={(e) => {
                  ;(e.target as HTMLElement).style.background = 'linear-gradient(135deg, #ebf8ff, #e6fffa)'
                }}
                onMouseLeave={(e) => {
                  ;(e.target as HTMLElement).style.background = 'transparent'
                }}
              >
                {food.n}
                <div style={{ fontSize: 10, color: '#a0aec0', fontWeight: 400 }}>
                  P:{food.p}g · C:{food.c}g · G:{food.l}g · {food.k} kcal / 100g
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}

// ==================== PIE CHART SVG ====================
function PieChart({ prot, carb, fat }: { prot: number; carb: number; fat: number }) {
  const total = prot + carb + fat
  if (total === 0) return null
  const pPct = prot / total
  const cPct = carb / total
  const r = 70
  const cx = 85
  const cy = 85

  function arcPath(startAngle: number, endAngle: number) {
    const start = {
      x: cx + r * Math.cos(startAngle),
      y: cy + r * Math.sin(startAngle),
    }
    const end = {
      x: cx + r * Math.cos(endAngle),
      y: cy + r * Math.sin(endAngle),
    }
    const largeArc = endAngle - startAngle > Math.PI ? 1 : 0
    return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y} Z`
  }

  const a1 = -Math.PI / 2
  const a2 = a1 + pPct * 2 * Math.PI
  const a3 = a2 + cPct * 2 * Math.PI
  const a4 = a1 + 2 * Math.PI

  return (
    <svg width="170" height="170" viewBox="0 0 170 170" style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.1))' }}>
      <path d={arcPath(a1, a2)} fill="#3182ce" />
      <path d={arcPath(a2, a3)} fill="#38a169" />
      <path d={arcPath(a3, a4)} fill="#dd6b20" />
      <circle cx={cx} cy={cy} r="45" fill="#fff" />
    </svg>
  )
}

// ==================== MAIN COMPONENT ====================
export default function PlanoAlimentarLayout({
  pacienteId,
  sexoPaciente,
  nomePaciente: _nomePaciente,
  gastoCaloricoTotal,
}: PlanoAlimentarProps) {
  void _nomePaciente
  const [meals, setMeals] = useState<Meal[]>(createInitialMeals)
  const [hydratedPatientId, setHydratedPatientId] = useState<string | null>(null)
  const [customFoods, setCustomFoods] = useState<TBCAFood[]>([])
  const [foodCatalogLoading, setFoodCatalogLoading] = useState(true)
  const [foodCatalogError, setFoodCatalogError] = useState('')
  const [cadSaving, setCadSaving] = useState(false)
  const [cadMessage, setCadMessage] = useState('')
  const [cadMessageIsError, setCadMessageIsError] = useState(false)

  const foodCatalog = useMemo(() => {
    const foodsByName = new Map<string, TBCAFood>()
    for (const food of TBCA_FOODS) foodsByName.set(normalizeFoodName(food.n), food)
    for (const food of customFoods) {
      const key = normalizeFoodName(food.n)
      const existing = foodsByName.get(key)
      foodsByName.set(key, existing ? { ...existing, ...food, f: existing.f, ca: existing.ca, fe: existing.fe } : food)
    }
    return [...foodsByName.values()].sort((a, b) => a.n.localeCompare(b.n))
  }, [customFoods])

  useEffect(() => {
    let cancelled = false
    const loadCustomFoods = async () => {
      setFoodCatalogLoading(true)
      try {
        const response = await fetch('/api/alimentos')
        const payload = await response.json().catch(() => null)
        if (!response.ok) {
          throw new Error(payload?.error || 'Não foi possível carregar os alimentos salvos.')
        }
        if (!Array.isArray(payload)) {
          throw new Error('A resposta do cadastro de alimentos está inválida.')
        }
        if (!cancelled) {
          setCustomFoods(payload as TBCAFood[])
          setFoodCatalogError('')
        }
      } catch (error) {
        if (!cancelled) {
          setFoodCatalogError(error instanceof Error ? error.message : 'Falha ao carregar alimentos salvos.')
        }
      } finally {
        if (!cancelled) setFoodCatalogLoading(false)
      }
    }
    void loadCustomFoods()
    return () => { cancelled = true }
  }, [])

  // Recalcula a crepioca já presente em planos salvos para aplicar o peso corrigido de 115 g por unidade.
  useEffect(() => {
    if (!pacienteId || hydratedPatientId !== pacienteId || customFoods.length === 0) return
    const crepioca = foodCatalog.find((food) => normalizeFoodName(food.n) === normalizeFoodName('Crepioca - (tapioca 65g) (1 und ovo)'))
    if (!crepioca) return
    setMeals((prev) => prev.map((meal) => ({
      ...meal,
      foods: meal.foods.map((food) =>
        normalizeFoodName(food.name) === normalizeFoodName(crepioca.n) && food.unit === 'unid'
          ? { ...food, ...calcMacros(crepioca, food.qty, food.unit) }
          : food
      ),
    })))
  }, [customFoods, hydratedPatientId, pacienteId, foodCatalog])

  // Load full meals from localStorage (PERSIST data across tab switches)
  useEffect(() => {
    if (!pacienteId) { setHydratedPatientId(null); return }
    setHydratedPatientId(null)
    setMeals(createInitialMeals())
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(`nutricare:plano_meals_full:${pacienteId}`)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed) && parsed.length > 0) {
            setMeals(parsed.map((m: Meal) => ({ ...m, editingTime: m.editingTime ?? false })))
          }
        }
      } catch { /* mantém refeições iniciais se o armazenamento estiver inválido */ }
      setHydratedPatientId(pacienteId)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [pacienteId])

  // Save full meals to localStorage whenever they change
  useEffect(() => {
    if (!pacienteId || hydratedPatientId !== pacienteId) return
    window.localStorage.setItem(`nutricare:plano_meals_full:${pacienteId}`, JSON.stringify(meals))
  }, [meals, pacienteId, hydratedPatientId])

  // Caloria Final + Estratégia vindas da aba Gasto Calórico (via localStorage).
  const [planoConfig, setPlanoConfig] = useState<{
    caloriaFinal: number | null
    estrategiaNome: string
    mac: [number, number, number] | null
  }>({ caloriaFinal: null, estrategiaNome: '', mac: null })

  useEffect(() => {
    if (!pacienteId) return
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(`nutricare:plano:${pacienteId}`)
        if (raw) {
          const p = JSON.parse(raw)
          setPlanoConfig({
            caloriaFinal: typeof p.caloriaFinal === 'number' ? p.caloriaFinal : null,
            estrategiaNome: typeof p.estrategiaNome === 'string' ? p.estrategiaNome : '',
            mac: Array.isArray(p.mac) && p.mac.length === 3 ? p.mac : null,
          })
        }
      } catch {
        // ignore
      }
    }, 0)
    return () => window.clearTimeout(timer)
  }, [pacienteId])

  // Persist meals to localStorage for the "Envio do Plano" tab
  useEffect(() => {
    if (!pacienteId || hydratedPatientId !== pacienteId) return
    const mealsForEnvio = meals.map(m => ({
      id: m.id,
      name: m.name,
      time: m.time,
      foods: m.foods.filter(f => f.name).map(f => ({ id: f.id, name: f.name, qty: f.qty, unit: f.unit })),
      subs: Object.fromEntries(
        Object.entries(m.subs).map(([k, v]) => [k, v.filter(s => s.name).map(s => ({ id: s.id, name: s.name, qty: s.qty, unit: s.unit }))])
      ),
    }))
    window.localStorage.setItem(`plano_meals_${pacienteId}`, JSON.stringify(mealsForEnvio))
  }, [meals, pacienteId, hydratedPatientId])

  // O gráfico de pizza sempre usa a Caloria Final do Gasto Calórico.
  const totalKcal = planoConfig.caloriaFinal ?? gastoCaloricoTotal ?? 1850
  const sex = sexoPaciente
  const [microExpanded, setMicroExpanded] = useState(false)
  const [cadMicroExpanded, setCadMicroExpanded] = useState(false)

  // Cadastrar alimento form
  const [cadNome, setCadNome] = useState('')
  const [cadQty, setCadQty] = useState('100')
  const [cadUnit, setCadUnit] = useState('g')
  const [cadProt, setCadProt] = useState('')
  const [cadCarb, setCadCarb] = useState('')
  const [cadFat, setCadFat] = useState('')
  const [cadKcal, setCadKcal] = useState('')
  const [cadForma, setCadForma] = useState('nao_informado')

  // Totals
  const totals = meals.reduce(
    (acc, meal) => {
      for (const f of meal.foods) {
        acc.prot += f.prot
        acc.carb += f.carb
        acc.fat += f.fat
        acc.kcal += f.kcal
      }
      return acc
    },
    { prot: 0, carb: 0, fat: 0, kcal: 0 }
  )

  // Soma de micronutrientes do plano (a partir da tabela TACO), por 100 g ajustado
  // pela quantidade em gramas de cada alimento principal de cada refeição.
  const microTotals: Record<string, number> = {}
  for (const meal of meals) {
    for (const f of meal.foods) {
      if (!f.name) continue
      const src = foodCatalog.find((t) => t.n === f.name)
      if (!src) continue
      const factor = (f.baseGrams || 0) / 100
      for (const microName of Object.keys(MICRO_KEY)) {
        const key = MICRO_KEY[microName]
        const val = (src[key] as number | undefined) || 0
        microTotals[microName] = (microTotals[microName] || 0) + val * factor
      }
    }
  }

  // Linha de micronutriente (lista expandida): mostra consumido/meta + barra quando há
  // dado na tabela; caso contrário indica que não há dado na tabela brasileira.
  const renderMicroExpandedRow = (micro: MicroIDR) => {
    const meta = sex === 'Masculino' ? micro.male : micro.female
    const temDado = MICRO_KEY[micro.name] !== undefined
    const consumido = temDado ? Math.round((microTotals[micro.name] || 0) * 10) / 10 : 0
    const pct = temDado && meta > 0 ? Math.min(Math.round((consumido / meta) * 100), 100) : 0
    const falta = Math.round(Math.max(meta - consumido, 0) * 10) / 10
    return (
      <div key={micro.name} style={{ padding: '5px 0', borderBottom: '1px solid #f7fafc' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
          <span style={{ color: '#4a5568', fontWeight: 600, fontSize: 11 }}>{micro.name}</span>
          <span style={{ fontWeight: 700, color: '#1a365d', fontSize: 10 }}>
            {temDado ? `${fmtNum(consumido)}/${fmtNum(meta)}` : `meta ${fmtNum(meta)}`} {micro.unit}
          </span>
        </div>
        {temDado ? (
          <>
            <div style={{ height: 7, borderRadius: 4, background: '#edf2f7', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${pct}%`, borderRadius: 4, background: 'linear-gradient(90deg, #68d391, #38a169)', transition: 'width 0.4s' }} />
            </div>
            <div style={{ fontSize: 9, marginTop: 2, fontWeight: 600, color: falta > 0 ? '#e53e3e' : '#38a169' }}>
              {falta > 0 ? `Faltam ${fmtNum(falta)} ${micro.unit} (${pct}%)` : `Meta atingida (${pct}%)`}
            </div>
          </>
        ) : (
          <div style={{ fontSize: 9, marginTop: 2, fontStyle: 'italic', color: '#a0aec0' }}>
            Sem dados na tabela brasileira
          </div>
        )}
      </div>
    )
  }

  // Estratégia: nome + percentuais vêm do Gasto Calórico (fallback p/ padrão).
  const fallbackStrat = STRATEGIES[3]
  const macFromGasto = planoConfig.mac
  const strat = {
    name: planoConfig.estrategiaNome || fallbackStrat.name,
    prot: macFromGasto ? macFromGasto[0] : fallbackStrat.prot,
    carb: macFromGasto ? macFromGasto[1] : fallbackStrat.carb,
    fat: macFromGasto ? macFromGasto[2] : fallbackStrat.fat,
  }
  const metaProt = Math.round((totalKcal * strat.prot) / 100 / 4)
  const metaCarb = Math.round((totalKcal * strat.carb) / 100 / 4)
  const metaFat = Math.round((totalKcal * strat.fat) / 100 / 9)

  // Cadastrar preview
  const cadQtyNum = parseNumericInput(cadQty)
  const cadProtNum = parseNumericInput(cadProt)
  const cadCarbNum = parseNumericInput(cadCarb)
  const cadFatNum = parseNumericInput(cadFat)
  const cadKcalNum = parseNumericInput(cadKcal)
  const cadTotalGrams = cadQtyNum * (UNIT_FACTORS[cadUnit] || 1)
  const cadFactor = cadTotalGrams > 0 ? 100 / cadTotalGrams : 0
  const cadShowPreview = cadQtyNum > 0 && (cadProtNum > 0 || cadCarbNum > 0 || cadFatNum > 0 || cadKcalNum > 0)

  // Helpers
  const idPrefix = useId()
  const counterRef = useRef(0)
  const genId = useCallback(() => {
    counterRef.current += 1
    return idPrefix + '_' + counterRef.current
  }, [idPrefix])

  const updateMeal = useCallback((mealId: string, updater: (m: Meal) => Meal) => {
    setMeals((prev) => prev.map((m) => (m.id === mealId ? updater(m) : m)))
  }, [])

  const toggleMeal = (id: string) => updateMeal(id, (m) => ({ ...m, collapsed: !m.collapsed }))

  const editMealName = (id: string) => updateMeal(id, (m) => ({ ...m, editing: true }))

  const saveMealName = (id: string, newName: string) =>
    updateMeal(id, (m) => ({ ...m, name: newName, editing: false }))

  const editMealTime = (id: string) => updateMeal(id, (m) => ({ ...m, editingTime: true }))

  const saveMealTime = (id: string, newTime: string) =>
    updateMeal(id, (m) => ({ ...m, time: newTime, editingTime: false }))

  const moveMeal = (id: string, dir: 'up' | 'down') => {
    setMeals((prev) => {
      const idx = prev.findIndex((m) => m.id === id)
      if (idx < 0) return prev
      const next = [...prev]
      if (dir === 'up' && idx > 0) [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]
      if (dir === 'down' && idx < next.length - 1) [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]]
      return next
    })
  }

  const copyMeal = (id: string) => {
    setMeals((prev) => {
      const idx = prev.findIndex((m) => m.id === id)
      if (idx < 0) return prev
      const src = prev[idx]
      const newId = genId()
      const foodIdMap: Record<string, string> = {}
      const newFoods = src.foods.map((f) => {
        const nid = genId()
        foodIdMap[f.id] = nid
        return { ...f, id: nid }
      })
      const newSubs: Record<string, SubItem[]> = {}
      for (const [oldFoodId, subList] of Object.entries(src.subs)) {
        const newFoodId = foodIdMap[oldFoodId]
        if (newFoodId) {
          newSubs[newFoodId] = subList.map(s => ({ ...s, id: genId() }))
        }
      }
      const clone: Meal = {
        ...src,
        id: newId,
        name: src.name + ' (Cópia)',
        foods: newFoods,
        subs: newSubs,
        collapsed: false,
        editing: false,
        editingTime: false,
      }
      const next = [...prev]
      next.splice(idx + 1, 0, clone)
      return next
    })
  }

  const deleteMeal = (id: string) => {
    if (typeof window !== 'undefined' && !window.confirm('Excluir esta refeição?')) return
    setMeals((prev) => prev.filter((m) => m.id !== id))
  }

  const addFood = (mealId: string) => {
    const newFood: FoodItem = {
      id: genId(),
      name: '',
      qty: 0,
      unit: 'g',
      prot: 0,
      carb: 0,
      fat: 0,
      kcal: 0,
      baseGrams: 100,
      forma_preparo: 'nao_informado',
    }
    updateMeal(mealId, (m) => ({ ...m, foods: [...m.foods, newFood] }))
  }

  const updateFood = (mealId: string, foodId: string, updates: Partial<FoodItem>) => {
    updateMeal(mealId, (m) => ({
      ...m,
      foods: m.foods.map((f) => (f.id === foodId ? { ...f, ...updates } : f)),
    }))
  }

  const removeFood = (mealId: string, foodId: string) => {
    updateMeal(mealId, (m) => ({
      ...m,
      foods: m.foods.filter((f) => f.id !== foodId),
      subs: Object.fromEntries(Object.entries(m.subs).filter(([k]) => k !== foodId)),
    }))
  }

  const selectFoodFromTBCA = (mealId: string, foodId: string, food: TBCAFood) => {
    updateMeal(mealId, (m) => {
      const existing = m.foods.find((f) => f.id === foodId)
      if (!existing) return m
      const macros = calcMacros(food, existing.qty, existing.unit)
      return {
        ...m,
        foods: m.foods.map((f) =>
          f.id === foodId ? { ...f, name: food.n, forma_preparo: getFoodPreparationForm(food.n, food.forma_preparo), ...macros } : f
        ),
      }
    })
  }

  const updateFoodQty = (mealId: string, foodId: string, qty: number) => {
    updateMeal(mealId, (m) => {
      const existing = m.foods.find((f) => f.id === foodId)
      if (!existing) return m
      const tbcaFood = foodCatalog.find((t) => t.n === existing.name)
      if (tbcaFood) {
        const macros = calcMacros(tbcaFood, qty, existing.unit)
        return {
          ...m,
          foods: m.foods.map((f) => (f.id === foodId ? { ...f, qty, ...macros } : f)),
        }
      }
      return { ...m, foods: m.foods.map((f) => (f.id === foodId ? { ...f, qty } : f)) }
    })
  }

  const updateFoodUnit = (mealId: string, foodId: string, unit: string) => {
    updateMeal(mealId, (m) => {
      const existing = m.foods.find((f) => f.id === foodId)
      if (!existing) return m
      const totalGrams = existing.baseGrams
      const newFactor = getUnitFactor(existing.name, unit)
      const newQty = Math.round((totalGrams / newFactor) * 10) / 10
      return {
        ...m,
        foods: m.foods.map((f) => (f.id === foodId ? { ...f, unit, qty: newQty } : f)),
      }
    })
  }

  const addSub = (mealId: string, foodId: string) => {
    const newSub: SubItem = {
      id: genId(),
      name: '',
      qty: 0,
      unit: 'g',
      prot: 0,
      carb: 0,
      fat: 0,
      kcal: 0,
    }
    updateMeal(mealId, (m) => ({
      ...m,
      subs: {
        ...m.subs,
        [foodId]: [...(m.subs[foodId] || []), newSub],
      },
    }))
  }

  const updateSub = (mealId: string, foodId: string, subId: string, updates: Partial<SubItem>) => {
    updateMeal(mealId, (m) => ({
      ...m,
      subs: {
        ...m.subs,
        [foodId]: (m.subs[foodId] || []).map((s) =>
          s.id === subId ? { ...s, ...updates } : s
        ),
      },
    }))
  }

  const removeSub = (mealId: string, foodId: string, subId: string) => {
    updateMeal(mealId, (m) => ({
      ...m,
      subs: {
        ...m.subs,
        [foodId]: (m.subs[foodId] || []).filter((s) => s.id !== subId),
      },
    }))
  }

  const cadastrarAlimento = async () => {
    if (!cadNome.trim()) {
      setCadMessage('Informe o nome do alimento.')
      setCadMessageIsError(true)
      return
    }
    if (cadQtyNum <= 0) {
      setCadMessage('Informe uma quantidade maior que zero.')
      setCadMessageIsError(true)
      return
    }
    if (cadNome.trim().length > 200) {
      setCadMessage('O nome do alimento deve ter no máximo 200 caracteres.')
      setCadMessageIsError(true)
      return
    }
    const newFood: TBCAFood = {
      n: cadNome.trim(),
      k: Math.round(cadKcalNum * cadFactor * 10) / 10,
      p: Math.round(cadProtNum * cadFactor * 10) / 10,
      l: Math.round(cadFatNum * cadFactor * 10) / 10,
      c: Math.round(cadCarbNum * cadFactor * 10) / 10,
      f: 0,
      ca: 0,
      fe: 0,
      forma_preparo: cadForma,
    }
    setCadSaving(true)
    setCadMessage('')
    setCadMessageIsError(false)
    try {
      const response = await fetch('/api/alimentos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: newFood.n,
          calorias: newFood.k,
          proteinas: newFood.p,
          carboidratos: newFood.c,
          gorduras: newFood.l,
          fibras: newFood.f,
          forma_preparo: cadForma,
        }),
      })
      const payload = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(payload?.error || 'Não foi possível salvar o alimento.')
      }
      const savedFood = payload as TBCAFood
      setCustomFoods((current) => [
        ...current.filter((food) => normalizeFoodName(food.n) !== normalizeFoodName(savedFood.n)),
        savedFood,
      ])
      setCadMessage(`Alimento "${savedFood.n}" salvo no sistema.`)
      setCadMessageIsError(false)
      setCadNome('')
      setCadQty('100')
      setCadProt('')
      setCadCarb('')
      setCadFat('')
      setCadKcal('')
      setCadForma('nao_informado')
    } catch (error) {
      setCadMessage(error instanceof Error ? error.message : 'Falha ao salvar alimento.')
      setCadMessageIsError(true)
    } finally {
      setCadSaving(false)
    }
  }

  // ==================== STYLES ====================
  const headerColors: Record<string, { bg: string; border: string }> = {
    cafe: { bg: 'linear-gradient(135deg, #fef9e7, #fdeaa8)', border: '#f7d794' },
    almoco: { bg: 'linear-gradient(135deg, #eafaf1, #b8e994)', border: '#78e08f' },
    lanche: { bg: 'linear-gradient(135deg, #fef0f5, #f8a5c2)', border: '#f78fb3' },
    jantar: { bg: 'linear-gradient(135deg, #eef1f8, #a29bfe)', border: '#6c5ce7' },
    ceia: { bg: 'linear-gradient(135deg, #f5eef8, #d5b8ff)', border: '#a55eea' },
  }

  const getHeaderStyle = (colorClass: string): React.CSSProperties => {
    const colors = headerColors[colorClass] || headerColors.cafe
    return {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '10px 14px',
      borderRadius: '12px 12px 0 0',
      margin: '-16px -16px 12px',
      background: colors.bg,
      borderBottom: `2px solid ${colors.border}`,
    }
  }

  // ==================== RENDER ====================
  return (
    <div style={{ fontFamily: "'Inter', 'Segoe UI', sans-serif", background: 'linear-gradient(135deg, #f5f7fa 0%, #e4e9f0 100%)', color: '#2d3748' }}>
      {/* Main */}
      <div style={{ padding: '20px 24px' }}>

        {/* Summary Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 18 }}>
          {[
            { value: fmtKcalTotal(totalKcal), sub: 'kcal', label: 'Calorias Totais', bg: 'linear-gradient(135deg, #fc5c65, #eb3b5a)' },
            { value: fmtNum(totals.prot), sub: 'g', label: 'Proteínas', bg: 'linear-gradient(135deg, #45aaf2, #2d98da)' },
            { value: fmtNum(totals.carb), sub: 'g', label: 'Carboidratos', bg: 'linear-gradient(135deg, #26de81, #20bf6b)' },
            { value: fmtNum(totals.fat), sub: 'g', label: 'Gorduras', bg: 'linear-gradient(135deg, #fed330, #f7b731)' },
          ].map((card) => (
            <div
              key={card.label}
              style={{
                padding: '14px 18px',
                borderRadius: 14,
                color: '#fff',
                textAlign: 'center',
                boxShadow: '0 4px 15px rgba(0,0,0,0.12)',
                background: card.bg,
              }}
            >
              <div style={{ fontSize: 26, fontWeight: 800 }}>
                {card.value} <sub style={{ fontSize: 11, fontWeight: 500 }}>{card.sub}</sub>
              </div>
              <div style={{ fontSize: 10, opacity: 0.85, marginTop: 2, fontWeight: 500, letterSpacing: 0.5, textTransform: 'uppercase' }}>
                {card.label}
              </div>
            </div>
          ))}
        </div>

        {/* Content Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 16 }}>
          {/* Left Column - Meals */}
          <div>
            {meals.map((meal) => {
              return (
                <div
                  key={meal.id}
                  style={{
                    background: '#fff',
                    borderRadius: 14,
                    boxShadow: '0 2px 12px rgba(0,0,0,0.05)',
                    padding: 16,
                    marginBottom: 14,
                    border: '1px solid rgba(0,0,0,0.03)',
                  }}
                >
                  {/* Meal Header */}
                  <div style={getHeaderStyle(meal.colorClass)}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
                      {meal.editing ? (
                        <input
                          autoFocus
                          defaultValue={meal.name}
                          onBlur={(e) => saveMealName(meal.id, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveMealName(meal.id, (e.target as HTMLInputElement).value)
                          }}
                          style={{
                            fontSize: 14,
                            fontWeight: 600,
                            color: '#1a365d',
                            border: '2px solid #63b3ed',
                            borderRadius: 6,
                            padding: '3px 8px',
                            background: '#fff',
                            width: 170,
                            outline: 'none',
                          }}
                        />
                      ) : (
                        <span
                          onDoubleClick={() => editMealName(meal.id)}
                          style={{ fontSize: 15, fontWeight: 700, color: '#1a365d', cursor: 'pointer' }}
                          title="Duplo clique para editar"
                        >
                          {meal.name}
                        </span>
                      )}
                      {meal.editingTime ? (
                        <input
                          autoFocus
                          defaultValue={meal.time}
                          onBlur={(e) => saveMealTime(meal.id, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveMealTime(meal.id, (e.target as HTMLInputElement).value)
                          }}
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: '#1a365d',
                            border: '2px solid #63b3ed',
                            borderRadius: 6,
                            padding: '2px 8px',
                            background: '#fff',
                            width: 80,
                            outline: 'none',
                          }}
                        />
                      ) : (
                        <span
                          onDoubleClick={() => editMealTime(meal.id)}
                          style={{
                            fontSize: 13,
                            color: '#718096',
                            fontWeight: 600,
                            background: 'rgba(255,255,255,0.6)',
                            padding: '2px 8px',
                            borderRadius: 10,
                            cursor: 'pointer',
                            marginLeft: 4,
                          }}
                          title="Duplo clique para editar horário"
                        >
                          {meal.time}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 2, marginLeft: 8 }}>
                      {[
                        { title: 'Mover para cima', icon: '⬆', fn: () => moveMeal(meal.id, 'up') },
                        { title: 'Mover para baixo', icon: '⬇', fn: () => moveMeal(meal.id, 'down') },
                        { title: 'Copiar refeição', icon: '📋', fn: () => copyMeal(meal.id) },
                        { title: 'Excluir refeição', icon: '🗑️', fn: () => deleteMeal(meal.id) },
                        {
                          title: 'Minimizar/Expandir',
                          icon: meal.collapsed ? '▶' : '▼',
                          fn: () => toggleMeal(meal.id),
                        },
                      ].map((btn) => (
                        <button
                          key={btn.title}
                          title={btn.title}
                          onClick={btn.fn}
                          style={{
                            background: 'rgba(255,255,255,0.5)',
                            border: 'none',
                            cursor: 'pointer',
                            fontSize: 12,
                            padding: '4px 6px',
                            borderRadius: 6,
                            color: '#718096',
                          }}
                        >
                          {btn.icon}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Meal Body */}
                  {!meal.collapsed && (
                    <div>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
                        <thead>
                          <tr>
                            <th style={thStyle}></th>
                            <th style={thStyle}>ALIMENTO</th>
                            <th style={thStyle}>QUANTIDADE</th>
                            <th style={{ ...thStyle, textAlign: 'right' }}>PROT</th>
                            <th style={{ ...thStyle, textAlign: 'right' }}>CARB</th>
                            <th style={{ ...thStyle, textAlign: 'right' }}>GORD</th>
                            <th style={{ ...thStyle, textAlign: 'right' }}>KCAL</th>
                            <th style={thStyle}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {meal.foods.map((food) => (
                            <FoodRow
                              key={food.id}
                              food={food}
                              foods={foodCatalog}
                              mealId={meal.id}
                              subs={meal.subs[food.id] || []}
                              onUpdateName={(name) => updateFood(meal.id, food.id, { name, forma_preparo: getFoodPreparationForm(name) })}
                              onSelectTBCA={(tbca) => selectFoodFromTBCA(meal.id, food.id, tbca)}
                              onUpdateQty={(qty) => updateFoodQty(meal.id, food.id, qty)}
                              onUpdateUnit={(unit) => updateFoodUnit(meal.id, food.id, unit)}
                              onRemove={() => removeFood(meal.id, food.id)}
                              onAddSub={() => addSub(meal.id, food.id)}
                              onUpdateSub={(subId, updates) => updateSub(meal.id, food.id, subId, updates)}
                              onRemoveSub={(subId) => removeSub(meal.id, food.id, subId)}
                              onAddFood={() => addFood(meal.id)}
                            />
                          ))}
                        </tbody>
                      </table>

                      {/* Meal Totals - simplified inline */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 16,
                          padding: '10px 8px',
                          borderTop: '2px solid #edf2f7',
                          marginTop: 8,
                        }}
                      >
                        <span style={{ fontWeight: 700, color: '#3182ce', fontSize: 12 }}>
                          P{fmtNum(meal.foods.reduce((a, f) => a + f.prot, 0))}g
                        </span>
                        <span style={{ fontWeight: 700, color: '#38a169', fontSize: 12 }}>
                          C{fmtNum(meal.foods.reduce((a, f) => a + f.carb, 0))}g
                        </span>
                        <span style={{ fontWeight: 700, color: '#dd6b20', fontSize: 12 }}>
                          G{fmtNum(meal.foods.reduce((a, f) => a + f.fat, 0))}g
                        </span>
                        <span style={{ fontWeight: 800, color: '#e53e3e', fontSize: 13 }}>
                          {Math.round(meal.foods.reduce((a, f) => a + f.kcal, 0))}kcal
                        </span>
                      </div>

                      {/* Add Meal Button (opens new meal tab) */}
                      <div
                        onClick={() => {
                          const newId = genId()
                          const colorClasses = ['cafe', 'almoco', 'lanche', 'jantar', 'ceia']
                          setMeals((prev) => [
                            ...prev,
                            {
                              id: newId,
                              name: `Refeição ${prev.length + 1}`,
                              icon: '',
                              colorClass: colorClasses[prev.length % colorClasses.length],
                              time: '00:00h',
                              foods: [{ id: genId(), name: '', qty: 0, unit: 'g', prot: 0, carb: 0, fat: 0, kcal: 0, baseGrams: 100 }],
                              subs: {},
                              collapsed: false,
                              editing: false,
                              editingTime: false,
                            },
                          ])
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 4,
                          border: '2px dashed #cbd5e0',
                          borderRadius: 10,
                          padding: 10,
                          color: '#a0aec0',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          marginTop: 10,
                        }}
                      >
                        + Adicionar Refeição
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Right Column */}
          <div>
            {/* Quadro 1 - Distribuição de Macronutrientes */}
            <div style={cardStyle}>
              <div style={cardTitleStyle}>📊 Distribuição de Macronutrientes</div>

              <div style={{ textAlign: 'center', marginBottom: 8 }}>
                <span
                  style={{
                    display: 'inline-block',
                    background: 'linear-gradient(135deg, #ebf8ff, #bee3f8)',
                    color: '#2b6cb0',
                    fontSize: 10,
                    fontWeight: 700,
                    padding: '4px 12px',
                    borderRadius: 20,
                  }}
                >
                  {strat.name}
                </span>
              </div>
              <div style={{ position: 'relative', width: 170, height: 170, margin: '0 auto 10px' }}>
                <PieChart prot={strat.prot} carb={strat.carb} fat={strat.fat} />
                <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center' }}>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#1a365d' }}>{fmtKcalTotal(totalKcal)}</div>
                  <div style={{ fontSize: 9, color: '#a0aec0' }}>kcal totais</div>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 14, fontSize: 10, fontWeight: 500 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#3182ce' }} /> Prot {strat.prot}%
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#38a169' }} /> Carb {strat.carb}%
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#dd6b20' }} /> Gord {strat.fat}%
                </div>
              </div>
            </div>

            {/* Quadro 2 - Progresso vs Estratégia */}
            <div style={cardStyle}>
              <div style={cardTitleStyle}>🎯 Progresso vs Estratégia</div>
              <div style={{ textAlign: 'center', marginBottom: 8 }}>
                <span style={{ display: 'inline-block', background: '#ebf8ff', color: '#2b6cb0', fontSize: 10, fontWeight: 700, padding: '4px 12px', borderRadius: 20 }}>
                  {strat.name} — Meta: {fmtKcalTotal(totalKcal)} kcal
                </span>
              </div>
              {[
                { name: `Proteína (${strat.prot}%)`, current: totals.prot, target: metaProt, color: '#3182ce', gradStart: '#63b3ed', gradEnd: '#3182ce' },
                { name: `Carboidrato (${strat.carb}%)`, current: totals.carb, target: metaCarb, color: '#38a169', gradStart: '#68d391', gradEnd: '#38a169' },
                { name: `Gordura (${strat.fat}%)`, current: totals.fat, target: metaFat, color: '#dd6b20', gradStart: '#f6ad55', gradEnd: '#dd6b20' },
              ].map((macro) => {
                const pct = macro.target > 0 ? Math.round((macro.current / macro.target) * 100) : 0
                const diff = macro.target - macro.current
                return (
                  <div
                    key={macro.name}
                    style={{ marginBottom: 12, padding: '8px 10px', background: '#f7fafc', borderRadius: 10, border: '1px solid #edf2f7' }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#1a365d' }}>
                        <span style={{ color: macro.color }}>●</span> {macro.name}
                      </span>
                      <span style={{ fontSize: 10, color: '#718096', fontWeight: 600 }}>
                        {fmtNum(macro.current)}g / {fmtNum(macro.target)}g
                      </span>
                    </div>
                    <div style={{ height: 10, borderRadius: 5, background: '#edf2f7', overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          borderRadius: 5,
                          width: `${Math.min(pct, 100)}%`,
                          background: `linear-gradient(90deg, ${macro.gradStart}, ${macro.gradEnd})`,
                          transition: 'width 0.4s',
                        }}
                      />
                    </div>
                    <div
                      style={{
                        fontSize: 10,
                        marginTop: 3,
                        fontWeight: 600,
                        color: diff > 0 ? '#e53e3e' : '#38a169',
                      }}
                    >
                      {diff > 0
                        ? `⬇ Faltam ${fmtNum(diff)}g para atingir a meta (${pct}%)`
                        : `⬆ Excedeu ${fmtNum(Math.abs(diff))}g acima da meta (${pct}%)`}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Quadro 3 - Micronutrientes */}
            <div style={cardStyle}>
              <div style={cardTitleStyle}>💊 Micronutrientes</div>
              <div style={{ fontSize: 10, color: '#718096', marginBottom: 8 }}>
                IDR (OMS) baseada no sexo: <strong>{sex}</strong> — barra mostra o quanto falta
              </div>
              {MICRO_IDR.map((micro) => {
                const meta = sex === 'Masculino' ? micro.male : micro.female
                const consumido = Math.round((microTotals[micro.name] || 0) * 10) / 10
                const pct = meta > 0 ? Math.min(Math.round((consumido / meta) * 100), 100) : 0
                const falta = Math.max(meta - consumido, 0)
                return (
                  <div key={micro.name} style={{ padding: '6px 0', borderBottom: '1px solid #f7fafc' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <span style={{ color: '#4a5568', fontWeight: 600, fontSize: 11 }}>{micro.name}</span>
                      <span style={{ fontWeight: 700, color: '#1a365d', fontSize: 10 }}>
                        {fmtNum(consumido)}/{fmtNum(meta)} {micro.unit}
                      </span>
                    </div>
                    <div style={{ height: 8, borderRadius: 4, background: '#edf2f7', overflow: 'hidden' }}>
                      <div
                        style={{
                          height: '100%',
                          width: `${pct}%`,
                          borderRadius: 4,
                          background: 'linear-gradient(90deg, #68d391, #38a169)',
                          transition: 'width 0.4s',
                        }}
                      />
                    </div>
                    <div style={{ fontSize: 9, marginTop: 2, fontWeight: 600, color: falta > 0 ? '#e53e3e' : '#38a169' }}>
                      {falta > 0 ? `Faltam ${fmtNum(falta)} ${micro.unit} (${pct}%)` : `Meta atingida (${pct}%)`}
                    </div>
                  </div>
                )
              })}

              {microExpanded && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ fontSize: 10, fontWeight: 800, color: '#1a365d', margin: '10px 0 6px', textTransform: 'uppercase', letterSpacing: 0.8, paddingBottom: 4, borderBottom: '2px solid #edf2f7' }}>
                    Vitaminas
                  </div>
                  {MICRO_EXPANDED.filter((m) => m.name.startsWith('Vitamina')).map(renderMicroExpandedRow)}
                  <div style={{ fontSize: 10, fontWeight: 800, color: '#1a365d', margin: '10px 0 6px', textTransform: 'uppercase', letterSpacing: 0.8, paddingBottom: 4, borderBottom: '2px solid #edf2f7' }}>
                    Minerais
                  </div>
                  {MICRO_EXPANDED.filter((m) => !m.name.startsWith('Vitamina')).map(renderMicroExpandedRow)}
                </div>
              )}

              <button
                onClick={() => setMicroExpanded(!microExpanded)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  color: '#38a169',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: '8px 0',
                  background: 'none',
                  border: 'none',
                }}
              >
                {microExpanded ? '− Micronutrientes' : '+ Micronutrientes'}
              </button>
            </div>

            {/* Quadro 4 - Cadastrar Alimento */}
            <div style={cardStyle}>
              <div style={cardTitleStyle}>➕ Cadastrar Alimento</div>
              <p style={{ fontSize: 10, color: '#718096', marginBottom: 10, lineHeight: 1.4 }}>
                Os valores nutricionais serão convertidos para <strong>por 100g</strong>. Ao usar o alimento no plano, os
                macros serão calculados proporcionalmente à quantidade escolhida.
              </p>

              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Nome do Alimento</label>
                <input
                  type="text"
                  placeholder="Ex: Arroz integral"
                  value={cadNome}
                  onChange={(e) => setCadNome(e.target.value)}
                  style={inputStyle}
                />
              </div>

              <div style={{ marginBottom: 10 }}>
                <label style={labelStyle}>Forma do alimento</label>
                <select value={cadForma} onChange={(e) => setCadForma(e.target.value)} style={inputStyle}>
                  {FOOD_PREPARATION_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, alignItems: 'end' }}>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <label style={labelStyle}>Quantidade informada</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Ex: 150"
                    value={cadQty}
                    onChange={(e) => setCadQty(e.target.value.replace(/[^\d.,]/g, ''))}
                    style={inputStyle}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <label style={labelStyle}>Unidade</label>
                  <select value={cadUnit} onChange={(e) => setCadUnit(e.target.value)} style={inputStyle}>
                    {UNIT_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8, alignItems: 'end' }}>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <label style={labelStyle}>Proteínas (g)</label>
                  <input type="text" inputMode="numeric" placeholder="0" value={cadProt} onChange={(e) => setCadProt(e.target.value.replace(/[^\d.,]/g, ''))} style={inputStyle} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <label style={labelStyle}>Carboidratos (g)</label>
                  <input type="text" inputMode="numeric" placeholder="0" value={cadCarb} onChange={(e) => setCadCarb(e.target.value.replace(/[^\d.,]/g, ''))} style={inputStyle} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <label style={labelStyle}>Gordura (g)</label>
                  <input type="text" inputMode="numeric" placeholder="0" value={cadFat} onChange={(e) => setCadFat(e.target.value.replace(/[^\d.,]/g, ''))} style={inputStyle} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <label style={labelStyle}>Calorias (kcal)</label>
                  <input type="text" inputMode="numeric" placeholder="0" value={cadKcal} onChange={(e) => setCadKcal(e.target.value.replace(/[^\d.,]/g, ''))} style={inputStyle} />
                </div>
              </div>

              {cadShowPreview && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '6px 10px',
                    background: '#f0fff4',
                    borderRadius: 8,
                    border: '1px solid #c6f6d5',
                    fontSize: 10,
                    color: '#2f855a',
                    fontWeight: 600,
                  }}
                >
                  Valores por 100g: P: {fmtNum(cadProtNum * cadFactor)}g · C:{' '}
                  {fmtNum(cadCarbNum * cadFactor)}g · G: {fmtNum(cadFatNum * cadFactor)}g ·{' '}
                  {fmtNum(cadKcalNum * cadFactor)} kcal
                </div>
              )}

              {cadMicroExpanded && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8, alignItems: 'center' }}>
                  {MICRO_CADASTRO.map((m) => (
                    <div key={m} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <label style={{ fontSize: 9, color: '#a0aec0', minWidth: 70, fontWeight: 600 }}>{m}</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        style={{
                          width: 55,
                          padding: '4px 6px',
                          border: '1.5px solid #e2e8f0',
                          borderRadius: 6,
                          fontSize: 10,
                          textAlign: 'center',
                          background: '#fff',
                        }}
                      />
                    </div>
                  ))}
                </div>
              )}

              <button
                onClick={() => setCadMicroExpanded(!cadMicroExpanded)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  color: '#38a169',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: '8px 0',
                  background: 'none',
                  border: 'none',
                  marginTop: 8,
                }}
              >
                {cadMicroExpanded ? '− Micronutrientes' : '+ Micronutrientes'}
              </button>

              <button onClick={cadastrarAlimento} disabled={cadSaving} style={{ ...btnSaveStyle, opacity: cadSaving ? 0.65 : 1 }}>
                {cadSaving ? 'Salvando...' : 'Adicionar alimento ao sistema'}
              </button>
              {foodCatalogLoading && <p style={{ color: '#718096', fontSize: 10, margin: '7px 0 0' }}>Carregando alimentos salvos...</p>}
              {foodCatalogError && <p role="alert" style={{ color: '#c53030', fontSize: 10, margin: '7px 0 0' }}>{foodCatalogError}</p>}
              {cadMessage && (
                <p role={cadMessageIsError ? 'alert' : 'status'} style={{ color: cadMessageIsError ? '#c53030' : '#2f855a', fontSize: 10, margin: '7px 0 0' }}>
                  {cadMessage}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ==================== FOOD ROW COMPONENT ====================
function FoodRow({
  food,
  foods,
  mealId: _mealId,
  subs,
  onUpdateName,
  onSelectTBCA,
  onUpdateQty,
  onUpdateUnit,
  onRemove,
  onAddSub,
  onUpdateSub,
  onRemoveSub,
  onAddFood,
}: {
  food: FoodItem
  foods: TBCAFood[]
  mealId: string
  subs: SubItem[]
  onUpdateName: (name: string) => void
  onSelectTBCA: (food: TBCAFood) => void
  onUpdateQty: (qty: number) => void
  onUpdateUnit: (unit: string) => void
  onRemove: () => void
  onAddSub: () => void
  onUpdateSub: (subId: string, updates: Partial<SubItem>) => void
  onRemoveSub: (subId: string) => void
  onAddFood: () => void
}) {
  void _mealId
  return (
    <>
      <tr>
        <td style={tdStyle}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
            <span
              onClick={onAddFood}
              title="Adicionar outro alimento principal"
              style={{ cursor: 'pointer', color: '#38a169', fontSize: 11, fontWeight: 800 }}
            >
              +principal
            </span>
            <span
              onClick={onAddSub}
              title="Adicionar substituição"
              style={{ cursor: 'pointer', color: '#38a169', fontSize: 11, fontWeight: 800 }}
            >
              +substituição
            </span>
          </div>
        </td>
        <td style={tdStyle}>
          <TacoAutocomplete
            value={food.name}
            onChange={onUpdateName}
            onSelect={onSelectTBCA}
            foods={foods}
            style={{ minWidth: 130 }}
          />
        </td>
        <td style={tdStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <input
              type="text"
              inputMode="numeric"
              value={food.qty || ''}
              placeholder="0"
              maxLength={4}
              onChange={(e) => {
                const v = e.target.value.replace(/[^\d.,]/g, '')
                const n = parseFloat(v.replace(',', '.')) || 0
                onUpdateQty(Math.min(n, 9999))
              }}
              style={{
                width: 50,
                padding: '5px 6px',
                border: '1.5px solid #e2e8f0',
                borderRadius: 8,
                fontSize: 12,
                textAlign: 'center',
                fontWeight: 600,
              }}
            />
            <select
              value={food.unit}
              onChange={(e) => onUpdateUnit(e.target.value)}
              style={{
                padding: '5px 6px',
                border: '1.5px solid #e2e8f0',
                borderRadius: 8,
                fontSize: 10,
                background: '#fff',
                cursor: 'pointer',
                fontWeight: 500,
              }}
            >
              {UNIT_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </td>
        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: '#4a5568' }}>{fmtNum(food.prot)}g</td>
        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: '#4a5568' }}>{fmtNum(food.carb)}g</td>
        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 600, color: '#4a5568' }}>{fmtNum(food.fat)}g</td>
        <td style={{ ...tdStyle, textAlign: 'right', fontWeight: 800, color: '#1a365d' }}>{fmtNum(food.kcal)}</td>
        <td style={tdStyle}>
          <span onClick={onRemove} style={{ cursor: 'pointer', color: '#cbd5e0', fontSize: 16, padding: '2px 4px' }}>
            ×
          </span>
        </td>
      </tr>

      {/* Blue divider between principal and substitution */}
      {subs.length > 0 && (
        <tr>
          <td colSpan={8} style={{ padding: 0, border: 'none' }}>
            <div style={{ height: 3, background: 'linear-gradient(90deg, #4299e1, #63b3ed)', borderRadius: 2 }} />
          </td>
        </tr>
      )}

      {/* Substitution rows */}
      {subs.map((sub, idx) => (
        <tr key={sub.id} style={{ background: '#edf4fc' }}>
          <td style={{ ...tdStyle, borderBottom: '1px solid #bee3f8', fontSize: 9, color: '#3182ce', fontWeight: 600 }}>
            ↳ SUB {idx + 1}
          </td>
          <td style={{ ...tdStyle, borderBottom: '1px solid #bee3f8' }}>
            <TacoAutocomplete
              value={sub.name}
              onChange={(name) => onUpdateSub(sub.id, { name, forma_preparo: getFoodPreparationForm(name) })}
              foods={foods}
              onSelect={(tbcaFood) => {
                const grams = sub.qty * getUnitFactor(tbcaFood.n, sub.unit)
                const factor = grams / 100
                onUpdateSub(sub.id, {
                  name: tbcaFood.n,
                  forma_preparo: getFoodPreparationForm(tbcaFood.n, tbcaFood.forma_preparo),
                  prot: Math.round(tbcaFood.p * factor * 10) / 10,
                  carb: Math.round(tbcaFood.c * factor * 10) / 10,
                  fat: Math.round(tbcaFood.l * factor * 10) / 10,
                  kcal: Math.round(tbcaFood.k * factor),
                })
              }}
              style={{ minWidth: 120 }}
            />
          </td>
          <td style={{ ...tdStyle, borderBottom: '1px solid #bee3f8' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input
                type="text"
                inputMode="numeric"
                value={sub.qty || ''}
                placeholder="0"
                maxLength={4}
                onChange={(e) => {
                  const v = e.target.value.replace(/[^\d.,]/g, '')
                  const qty = Math.min(parseFloat(v.replace(',', '.')) || 0, 9999)
                  const tbcaFood = foods.find((t) => t.n === sub.name)
                  if (tbcaFood) {
                    const grams = qty * getUnitFactor(tbcaFood.n, sub.unit)
                    const factor = grams / 100
                    onUpdateSub(sub.id, {
                      qty,
                      prot: Math.round(tbcaFood.p * factor * 10) / 10,
                      carb: Math.round(tbcaFood.c * factor * 10) / 10,
                      fat: Math.round(tbcaFood.l * factor * 10) / 10,
                      kcal: Math.round(tbcaFood.k * factor),
                    })
                  } else {
                    onUpdateSub(sub.id, { qty })
                  }
                }}
                style={{
                  width: 50,
                  padding: '5px 6px',
                  border: '1.5px solid #e2e8f0',
                  borderRadius: 8,
                  fontSize: 12,
                  textAlign: 'center',
                  fontWeight: 600,
                }}
              />
              <select
                value={sub.unit}
                onChange={(e) => {
                  const newUnit = e.target.value
                  const tbcaFood = foods.find((t) => t.n === sub.name)
                  if (tbcaFood) {
                    const grams = sub.qty * getUnitFactor(tbcaFood.n, newUnit)
                    const factor = grams / 100
                    onUpdateSub(sub.id, {
                      unit: newUnit,
                      prot: Math.round(tbcaFood.p * factor * 10) / 10,
                      carb: Math.round(tbcaFood.c * factor * 10) / 10,
                      fat: Math.round(tbcaFood.l * factor * 10) / 10,
                      kcal: Math.round(tbcaFood.k * factor),
                    })
                  } else {
                    onUpdateSub(sub.id, { unit: newUnit })
                  }
                }}
                style={{
                  padding: '5px 6px',
                  border: '1.5px solid #e2e8f0',
                  borderRadius: 8,
                  fontSize: 10,
                  background: '#fff',
                  cursor: 'pointer',
                  fontWeight: 500,
                }}
              >
                {UNIT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          </td>
          <td style={{ ...tdStyle, borderBottom: '1px solid #bee3f8', textAlign: 'right', fontWeight: 600, color: '#4a5568', fontSize: 12 }}>{fmtNum(sub.prot)}g</td>
          <td style={{ ...tdStyle, borderBottom: '1px solid #bee3f8', textAlign: 'right', fontWeight: 600, color: '#4a5568', fontSize: 12 }}>{fmtNum(sub.carb)}g</td>
          <td style={{ ...tdStyle, borderBottom: '1px solid #bee3f8', textAlign: 'right', fontWeight: 600, color: '#4a5568', fontSize: 12 }}>{fmtNum(sub.fat)}g</td>
          <td style={{ ...tdStyle, borderBottom: '1px solid #bee3f8', textAlign: 'right', fontWeight: 800, color: '#1a365d', fontSize: 12 }}>{fmtNum(sub.kcal)}</td>
          <td style={{ ...tdStyle, borderBottom: '1px solid #bee3f8' }}>
            <span onClick={() => onRemoveSub(sub.id)} style={{ cursor: 'pointer', color: '#e53e3e', fontSize: 16, padding: '2px 4px', fontWeight: 700 }}>
              ×
            </span>
          </td>
        </tr>
      ))}

      {/* Blue divider after substitutions */}
      <tr>
        <td colSpan={8} style={{ padding: 0, border: 'none' }}>
          <div style={{ height: 3, background: 'linear-gradient(90deg, #4299e1, #63b3ed)', borderRadius: 2 }} />
        </td>
      </tr>
    </>
  )
}

// ==================== SHARED STYLES ====================
const thStyle: React.CSSProperties = {
  textTransform: 'uppercase',
  fontSize: 9,
  color: '#a0aec0',
  fontWeight: 700,
  textAlign: 'left',
  padding: '6px 8px',
  letterSpacing: 0.5,
  borderBottom: '2px solid #edf2f7',
}

const tdStyle: React.CSSProperties = {
  padding: '8px',
  borderBottom: '1px solid #f7fafc',
  verticalAlign: 'middle',
}

const cardStyle: React.CSSProperties = {
  background: '#fff',
  borderRadius: 14,
  boxShadow: '0 2px 12px rgba(0,0,0,0.05)',
  padding: 16,
  marginBottom: 14,
  border: '1px solid rgba(0,0,0,0.03)',
}

const cardTitleStyle: React.CSSProperties = {
  fontSize: 14,
  fontWeight: 700,
  color: '#1a365d',
  marginBottom: 12,
  display: 'flex',
  alignItems: 'center',
  gap: 6,
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 10,
  fontWeight: 700,
  color: '#a0aec0',
  textTransform: 'uppercase',
  marginBottom: 4,
  letterSpacing: 0.5,
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  border: '1.5px solid #e2e8f0',
  borderRadius: 8,
  fontSize: 12,
  background: '#fff',
}

const btnSaveStyle: React.CSSProperties = {
  width: '100%',
  padding: 10,
  background: 'linear-gradient(135deg, #38a169, #2f855a)',
  color: '#fff',
  border: 'none',
  borderRadius: 10,
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  marginTop: 10,
  boxShadow: '0 2px 8px rgba(56,161,105,0.3)',
}
