import type { RegistroCuarentena } from '@/features/cuarentena/types'
import type {
  CategoriaInsumoSixWeek,
  DimensionDesvio,
  DireccionSesgo,
  PrecisionSemanalFila,
  PrecisionUnidadFila,
  ProyeccionModo,
  ResumenDesvioDimension,
  ResumenPrecisionProyeccion,
  SeguimientoSubTab,
  SeveridadDesvio,
  TipoIncidenciaCobertura,
  UnidadSinCobertura,
} from './types'

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r]/

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value)
  const safe = CSV_FORMULA_PREFIX.test(raw) ? `'${raw}` : raw
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`
  }
  return safe
}

export function parseProyeccionModoParam(params: URLSearchParams): ProyeccionModo {
  return params.get('modo')?.trim() === 'seguimiento' ? 'seguimiento' : 'proyectar'
}

export function parseSeguimientoSubTabParam(params: URLSearchParams): SeguimientoSubTab {
  return params.get('subvista')?.trim() === 'datos' ? 'datos' : 'precision'
}

export function applySeguimientoParams(
  current: URLSearchParams,
  patch: { modo?: ProyeccionModo; subvista?: SeguimientoSubTab },
): URLSearchParams {
  const next = new URLSearchParams(current)
  if (patch.modo !== undefined) {
    if (patch.modo === 'proyectar') {
      next.delete('modo')
      next.delete('subvista')
    } else {
      next.set('modo', patch.modo)
    }
  }
  if (patch.subvista !== undefined) {
    if (patch.subvista === 'precision') next.delete('subvista')
    else next.set('subvista', patch.subvista)
  }
  return next
}

export function classifyDeviationSeverity(absErrorPct: number | null): SeveridadDesvio {
  if (absErrorPct === null || !Number.isFinite(absErrorPct)) return 'sin_datos'
  const abs = Math.abs(absErrorPct)
  if (abs <= 10) return 'ok'
  if (abs <= 20) return 'warning'
  return 'critical'
}

export function classifyBiasDirection(biasPct: number | null): DireccionSesgo {
  if (biasPct === null || !Number.isFinite(biasPct)) return 'sin_datos'
  if (Math.abs(biasPct) < 2) return 'equilibrado'
  return biasPct > 0 ? 'sobreestimacion' : 'subestimacion'
}

export function formatBiasLabel(dir: DireccionSesgo): string {
  switch (dir) {
    case 'sobreestimacion':
      return 'Sobreestima'
    case 'subestimacion':
      return 'Subestima'
    case 'equilibrado':
      return 'Equilibrado'
    default:
      return 'Sin datos'
  }
}

export function formatSignedPct(value: number | null, digits = 1): string {
  if (value === null || !Number.isFinite(value)) return '—'
  const rounded = Number(value.toFixed(digits))
  const sign = rounded > 0 ? '+' : ''
  return `${sign}${rounded.toFixed(digits)}%`
}

export function formatPct(value: number | null, digits = 1): string {
  if (value === null || !Number.isFinite(value)) return '—'
  return `${value.toFixed(digits)}%`
}

export function isDentroDeBanda(
  kgReal: number,
  kgPesimista: number,
  kgOptimista: number,
): boolean {
  const low = Math.min(kgPesimista, kgOptimista)
  const high = Math.max(kgPesimista, kgOptimista)
  return kgReal >= low && kgReal <= high
}

/**
 * Calcula métricas consolidadas de error de pronóstico (WAPE, MAPE, Bias, MAE, % en banda)
 * a partir de las series semanales y/o unidades evaluadas.
 */
export function computeForecastErrorMetrics(
  semanas: readonly PrecisionSemanalFila[],
  unidades: readonly PrecisionUnidadFila[] = [],
): ResumenPrecisionProyeccion {
  const sourceRows = semanas.length > 0 ? semanas : unidades
  if (sourceRows.length === 0) {
    return {
      total_proyectado_kg: 0,
      total_real_kg: 0,
      delta_kg: 0,
      wape_pct: null,
      mape_pct: null,
      bias_pct: null,
      mae_kg: null,
      pct_dentro_banda: null,
      semanas_evaluadas: 0,
      unidades_evaluadas: 0,
      unidades_fuera_banda: 0,
      estado_calibracion: 'sin_datos',
      direccion_sesgo: 'sin_datos',
    }
  }

  let totalProy = 0
  let totalReal = 0
  let sumAbsError = 0
  let sumPctError = 0
  let validPctCount = 0

  for (const row of sourceRows) {
    totalProy += row.kg_proyectados
    totalReal += row.kg_real
    const absErr = Math.abs(row.kg_proyectados - row.kg_real)
    sumAbsError += absErr
    if (row.kg_real > 0) {
      sumPctError += (absErr / row.kg_real) * 100
      validPctCount += 1
    }
  }

  const deltaKg = totalProy - totalReal
  const wapePct = totalReal > 0 ? (sumAbsError / totalReal) * 100 : null
  const mapePct = validPctCount > 0 ? sumPctError / validPctCount : null
  const biasPct = totalReal > 0 ? (deltaKg / totalReal) * 100 : null
  const maeKg = sumAbsError / sourceRows.length

  const bandRows = unidades.length > 0 ? unidades : semanas
  const dentroCount = bandRows.filter((r) => r.dentro_banda).length
  const fueraCount = bandRows.length - dentroCount
  const pctDentroBanda = bandRows.length > 0 ? (dentroCount / bandRows.length) * 100 : null

  return {
    total_proyectado_kg: totalProy,
    total_real_kg: totalReal,
    delta_kg: deltaKg,
    wape_pct: wapePct,
    mape_pct: mapePct,
    bias_pct: biasPct,
    mae_kg: maeKg,
    pct_dentro_banda: pctDentroBanda,
    semanas_evaluadas: semanas.length,
    unidades_evaluadas: unidades.length,
    unidades_fuera_banda: unidades.length > 0 ? fueraCount : 0,
    estado_calibracion: classifyDeviationSeverity(wapePct),
    direccion_sesgo: classifyBiasDirection(biasPct),
  }
}

/**
 * Agrupa los desvíos por dimensión operativa y ordena por mayor impacto absoluto en kg.
 */
export function aggregateDesviosByDimension(
  unidades: readonly PrecisionUnidadFila[],
  dimension: DimensionDesvio,
): ResumenDesvioDimension[] {
  const buckets = new Map<
    string,
    {
      clave: string
      subtitulo: string
      registros: number
      kg_proyectados: number
      kg_real: number
      abs_error_kg: number
      dentro_banda: number
    }
  >()

  for (const row of unidades) {
    let key: string
    let subtitulo: string
    if (dimension === 'valvula') {
      key = `${row.fundo} · M${row.modulo} · T${row.turno} · V${row.valvula}`
      subtitulo = `${row.variedad} · ${row.condicion}`
    } else if (dimension === 'variedad') {
      key = row.variedad || 'Sin variedad'
      subtitulo = `${row.condicion}`
    } else if (dimension === 'fundo') {
      key = row.fundo || 'Sin fundo'
      subtitulo = 'Fundo completo'
    } else {
      key = `${row.fundo} · Módulo ${row.modulo}`
      subtitulo = row.variedad || 'Múltiples variedades'
    }

    const existing = buckets.get(key)
    const absErr = Math.abs(row.kg_proyectados - row.kg_real)
    if (existing) {
      existing.registros += 1
      existing.kg_proyectados += row.kg_proyectados
      existing.kg_real += row.kg_real
      existing.abs_error_kg += absErr
      if (row.dentro_banda) existing.dentro_banda += 1
    } else {
      buckets.set(key, {
        clave: key,
        subtitulo,
        registros: 1,
        kg_proyectados: row.kg_proyectados,
        kg_real: row.kg_real,
        abs_error_kg: absErr,
        dentro_banda: row.dentro_banda ? 1 : 0,
      })
    }
  }

  return Array.from(buckets.values())
    .map<ResumenDesvioDimension>((b) => {
      const deltaKg = b.kg_proyectados - b.kg_real
      const wapePct = b.kg_real > 0 ? (b.abs_error_kg / b.kg_real) * 100 : null
      const biasPct = b.kg_real > 0 ? (deltaKg / b.kg_real) * 100 : null
      const pctDentroBanda = b.registros > 0 ? (b.dentro_banda / b.registros) * 100 : null
      return {
        clave: b.clave,
        subtitulo: b.subtitulo,
        registros: b.registros,
        kg_proyectados: b.kg_proyectados,
        kg_real: b.kg_real,
        delta_kg: deltaKg,
        abs_error_kg: b.abs_error_kg,
        wape_pct: wapePct,
        bias_pct: biasPct,
        pct_dentro_banda: pctDentroBanda,
        fuera_banda_count: b.registros - b.dentro_banda,
        severidad: classifyDeviationSeverity(wapePct),
      }
    })
    .sort((a, b) => b.abs_error_kg - a.abs_error_kg)
}

export interface RegistroCuarentenaSixWeek extends RegistroCuarentena {
  categoria: CategoriaInsumoSixWeek
}

/**
 * Clasifica una tabla de origen de Cuarentena MDM según su impacto en el pipeline Six-Week.
 * Retorna `null` si la tabla no alimenta directamente las proyecciones Six-Week.
 */
export function classifyTablaSixWeek(tablaOrigen: string): CategoriaInsumoSixWeek | null {
  const norm = tablaOrigen.toLowerCase()
  if (norm.includes('conteo') || norm.includes('fenolog')) return 'conteo'
  if (norm.includes('censo') || norm.includes('pelada') || norm.includes('planta')) return 'censo'
  if (norm.includes('peso') || norm.includes('baya')) return 'pesos'
  if (norm.includes('cosecha')) return 'cosecha'
  if (norm.includes('geograf') || norm.includes('variedad') || norm.includes('condicion')) {
    return 'catalogo'
  }
  return null
}

export function filterCuarentenaSixWeek(
  registros: readonly RegistroCuarentena[],
): RegistroCuarentenaSixWeek[] {
  const out: RegistroCuarentenaSixWeek[] = []
  for (const reg of registros) {
    const categoria = classifyTablaSixWeek(reg.tabla_origen)
    if (categoria !== null) {
      out.push({ ...reg, categoria })
    }
  }
  return out
}

export function getCategoriaSixWeekLabel(cat: CategoriaInsumoSixWeek): string {
  switch (cat) {
    case 'conteo':
      return 'Conteo fenológico'
    case 'censo':
      return 'Censo / Peladas'
    case 'pesos':
      return 'Evaluación de pesos'
    case 'cosecha':
      return 'Cosecha real (SAP)'
    case 'catalogo':
      return 'Geografía / Variedades'
  }
}

export function getTipoCoberturaLabel(tipo: TipoIncidenciaCobertura): string {
  switch (tipo) {
    case 'sin_censo':
      return 'Sin censo de plantas'
    case 'sin_conteo':
      return 'Sin conteo fenológico'
    case 'sin_pesos':
      return 'Sin evaluación de pesos'
    case 'fallback_historico':
      return 'Peso histórico (fallback)'
    case 'sin_condicion':
      return 'Sin condición de cultivo'
  }
}

export function buildDesviosCsv(rows: readonly ResumenDesvioDimension[]): string {
  const headers = [
    'Unidad / Grupo',
    'Detalle',
    'Registros',
    'Proyectado (kg)',
    'Real (kg)',
    'Diferencia (kg)',
    'Error Absoluto (kg)',
    'WAPE (%)',
    'Sesgo (%)',
    'En Banda (%)',
    'Fuera de Banda',
  ]
  const lines = [headers.map(escapeCsvCell).join(',')]
  for (const r of rows) {
    lines.push(
      [
        r.clave,
        r.subtitulo,
        r.registros,
        r.kg_proyectados.toFixed(1),
        r.kg_real.toFixed(1),
        r.delta_kg.toFixed(1),
        r.abs_error_kg.toFixed(1),
        r.wape_pct !== null ? r.wape_pct.toFixed(2) : '',
        r.bias_pct !== null ? r.bias_pct.toFixed(2) : '',
        r.pct_dentro_banda !== null ? r.pct_dentro_banda.toFixed(1) : '',
        r.fuera_banda_count,
      ]
        .map(escapeCsvCell)
        .join(','),
    )
  }
  return `\uFEFF${lines.join('\r\n')}`
}

export function buildIncidenciasCoberturaCsv(rows: readonly UnidadSinCobertura[]): string {
  const headers = ['Fundo', 'Modulo', 'Turno', 'Valvula', 'Variedad', 'Tipo', 'Impacto', 'Detalle']
  const lines = [headers.map(escapeCsvCell).join(',')]
  for (const r of rows) {
    lines.push(
      [
        r.fundo,
        r.modulo,
        r.turno,
        r.valvula,
        r.variedad,
        getTipoCoberturaLabel(r.tipo),
        r.impacto,
        r.detalle,
      ]
        .map(escapeCsvCell)
        .join(','),
    )
  }
  return `\uFEFF${lines.join('\r\n')}`
}
