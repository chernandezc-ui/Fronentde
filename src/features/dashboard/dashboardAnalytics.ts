import type { LogCargaItem } from '@/features/auditoria/types'

export interface DailyEtlPoint {
  dateKey: string // YYYY-MM-DD
  label: string // DD/MM
  ok: number
  errores: number
  otros: number
  total: number
  successRatePct: number | null
  filasInsertadas: number
  filasRechazadas: number
}

export interface TableRejectionRank {
  tabla: string
  corto: string
  rechazadas: number
  cargasError: number
}

export interface FreshnessTableItem {
  tabla: string
  ultima_carga: string | null
  filas: number
  estado: string
  atraso_horas: number
}

export interface FreshnessSummary {
  total: number
  ok: number
  degradadas: number
  error: number
}

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatShortDay(dateKey: string): string {
  const parts = dateKey.split('-')
  if (parts.length !== 3) return dateKey
  return `${parts[2]}/${parts[1]}`
}

const HAS_TIMEZONE_RE = /(?:[zZ]|[+-]\d{2}:?\d{2})$/

function isFailureStatus(estado: string | null | undefined): boolean {
  const upper = (estado || '').toUpperCase()
  return upper === 'ERROR' || upper === 'TIMEOUT' || upper === 'CB_CRITICO'
}

function extractDateKey(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (HAS_TIMEZONE_RE.test(trimmed)) {
    const parsed = new Date(trimmed)
    if (!Number.isNaN(parsed.getTime())) {
      return toLocalDateKey(parsed)
    }
  }
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})/)
  return match ? match[1] : null
}

/**
 * Construye una serie diaria continua de `days` días terminando en `now`
 * a partir de los registros de `Auditoria.Log_Carga`.
 */
export function buildDailyEtlSeries(
  items: LogCargaItem[],
  days: number,
  now: Date = new Date(),
): DailyEtlPoint[] {
  const windowDays = Math.max(1, Math.min(30, Math.round(days)))
  const buckets = new Map<string, DailyEtlPoint>()

  for (let offset = windowDays - 1; offset >= 0; offset--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset)
    const key = toLocalDateKey(d)
    buckets.set(key, {
      dateKey: key,
      label: formatShortDay(key),
      ok: 0,
      errores: 0,
      otros: 0,
      total: 0,
      successRatePct: null,
      filasInsertadas: 0,
      filasRechazadas: 0,
    })
  }

  for (const item of items) {
    const key = extractDateKey(item.fecha_inicio)
    if (!key) continue
    const bucket = buckets.get(key)
    if (!bucket) continue

    const estado = (item.estado || '').toUpperCase()
    if (estado === 'OK') {
      bucket.ok += 1
    } else if (isFailureStatus(estado)) {
      bucket.errores += 1
    } else {
      bucket.otros += 1
    }
    bucket.total += 1
    bucket.filasInsertadas += Math.max(0, Number(item.filas_insertadas) || 0)
    bucket.filasRechazadas += Math.max(0, Number(item.filas_rechazadas) || 0)
  }

  return Array.from(buckets.values()).map((point) => {
    const evaluables = point.ok + point.errores
    return {
      ...point,
      successRatePct:
        evaluables > 0 ? Math.round((point.ok / evaluables) * 1000) / 10 : null,
    }
  })
}

/**
 * Compara la tasa de éxito de la segunda mitad de la ventana vs la primera mitad.
 * Devuelve la diferencia en puntos porcentuales (pp) redondeada a 1 decimal, o
 * `null` si alguna mitad no tiene cargas evaluables.
 */
export function computeSuccessRateDelta(series: DailyEtlPoint[]): number | null {
  if (series.length < 2) return null
  const mid = Math.floor(series.length / 2)
  const firstHalf = series.slice(0, mid)
  const secondHalf = series.slice(mid)

  const rateFor = (points: DailyEtlPoint[]): number | null => {
    let ok = 0
    let errores = 0
    for (const point of points) {
      ok += point.ok
      errores += point.errores
    }
    const evaluables = ok + errores
    if (evaluables === 0) return null
    return (ok / evaluables) * 100
  }

  const firstRate = rateFor(firstHalf)
  const secondRate = rateFor(secondHalf)
  if (firstRate === null || secondRate === null) return null

  const delta = Math.round((secondRate - firstRate) * 10) / 10
  return delta === 0 ? 0 : delta
}

/**
 * Top tablas con mayor volumen de filas rechazadas/cuarentena o cargas fallidas.
 */
export function buildTopProblemTables(
  items: LogCargaItem[],
  limit = 6,
): TableRejectionRank[] {
  const map = new Map<string, TableRejectionRank>()

  for (const item of items) {
    const tabla = (item.tabla_destino || '').trim()
    if (!tabla) continue
    const rej = Math.max(0, Number(item.filas_rechazadas) || 0)
    const isErr = isFailureStatus(item.estado)
    if (rej === 0 && !isErr) continue

    const existing = map.get(tabla) ?? {
      tabla,
      corto: tabla.includes('.') ? tabla.split('.').slice(1).join('.') : tabla,
      rechazadas: 0,
      cargasError: 0,
    }
    existing.rechazadas += rej
    if (isErr) existing.cargasError += 1
    map.set(tabla, existing)
  }

  return Array.from(map.values())
    .sort((a, b) => b.rechazadas - a.rechazadas || b.cargasError - a.cargasError)
    .slice(0, limit)
}

export function summarizeFreshness(tablas: FreshnessTableItem[]): FreshnessSummary {
  let ok = 0
  let degradadas = 0
  let error = 0
  for (const t of tablas) {
    const st = (t.estado || '').toUpperCase()
    if (st === 'OK') ok += 1
    else if (isFailureStatus(st)) error += 1
    else degradadas += 1
  }
  return { total: tablas.length, ok, degradadas, error }
}
