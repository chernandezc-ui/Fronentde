import { describe, expect, it } from 'vitest'
import type { LogCargaItem } from '@/features/auditoria/types'
import {
  buildDailyEtlSeries,
  buildTopProblemTables,
  computeSuccessRateDelta,
  summarizeFreshness,
} from './dashboardAnalytics'

function makeLog(overrides: Partial<LogCargaItem>): LogCargaItem {
  return {
    id_log: 1,
    nombre_proceso: 'pipeline',
    tabla_destino: 'Silver.Fact_Cosecha_SAP',
    nombre_archivo: null,
    fecha_inicio: '2026-12-11T10:00:00',
    fecha_fin: '2026-12-11T10:00:02',
    estado: 'OK',
    filas_insertadas: 100,
    filas_rechazadas: 0,
    duracion_segundos: 2,
    mensaje_error: null,
    id_corrida: null,
    ...overrides,
  }
}

function formatWithExplicitOffset(instant: Date, offsetHours: number): string {
  const shifted = new Date(instant.getTime() + offsetHours * 60 * 60 * 1000)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const d = String(shifted.getUTCDate()).padStart(2, '0')
  const hh = String(shifted.getUTCHours()).padStart(2, '0')
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0')
  const ss = String(shifted.getUTCSeconds()).padStart(2, '0')
  const sign = offsetHours >= 0 ? '+' : '-'
  const absH = String(Math.abs(offsetHours)).padStart(2, '0')
  return `${y}-${m}-${d}T${hh}:${mm}:${ss}${sign}${absH}:00`
}

describe('dashboardAnalytics', () => {
  it('construye serie diaria continua con tasa de éxito y filas', () => {
    const now = new Date(2026, 11, 11, 15, 0, 0) // 2026-12-11
    const items: LogCargaItem[] = [
      makeLog({ fecha_inicio: '2026-12-11T08:00:00', estado: 'OK', filas_insertadas: 500 }),
      makeLog({
        fecha_inicio: '2026-12-11T09:00:00',
        estado: 'ERROR',
        filas_insertadas: 0,
        filas_rechazadas: 60,
      }),
      makeLog({ fecha_inicio: '2026-12-09T11:00:00', estado: 'OK', filas_insertadas: 200 }),
      // Fuera de ventana de 7 días -> se ignora
      makeLog({ fecha_inicio: '2026-11-01T10:00:00', estado: 'ERROR' }),
    ]

    const series = buildDailyEtlSeries(items, 7, now)
    expect(series).toHaveLength(7)
    expect(series[0].dateKey).toBe('2026-12-05')
    expect(series[6].dateKey).toBe('2026-12-11')
    expect(series[6].ok).toBe(1)
    expect(series[6].errores).toBe(1)
    expect(series[6].successRatePct).toBe(50)
    expect(series[6].filasInsertadas).toBe(500)
    expect(series[6].filasRechazadas).toBe(60)
    expect(series[4].dateKey).toBe('2026-12-09')
    expect(series[4].successRatePct).toBe(100)
    expect(series[0].successRatePct).toBeNull()
  })

  it('clasifica CB_CRITICO y TIMEOUT como fallo en serie diaria y tablas problemáticas', () => {
    const now = new Date(2026, 11, 11, 15, 0, 0)
    const items: LogCargaItem[] = [
      makeLog({
        fecha_inicio: '2026-12-11T08:00:00',
        tabla_destino: 'Silver.Fact_Critica',
        estado: 'CB_CRITICO',
        filas_rechazadas: 0,
      }),
      makeLog({
        fecha_inicio: '2026-12-11T09:00:00',
        tabla_destino: 'Silver.Fact_Critica',
        estado: 'TIMEOUT',
        filas_rechazadas: 15,
      }),
      makeLog({
        fecha_inicio: '2026-12-11T10:00:00',
        tabla_destino: 'Silver.Fact_Critica',
        estado: 'OK',
        filas_rechazadas: 0,
      }),
    ]

    const series = buildDailyEtlSeries(items, 3, now)
    expect(series[2].ok).toBe(1)
    expect(series[2].errores).toBe(2)
    expect(series[2].otros).toBe(0)
    expect(series[2].successRatePct).toBe(33.3)

    const top = buildTopProblemTables(items, 5)
    expect(top).toHaveLength(1)
    expect(top[0].corto).toBe('Fact_Critica')
    expect(top[0].cargasError).toBe(2)
    expect(top[0].rechazadas).toBe(15)
  })

  it('convierte timestamps con zona horaria (Z y ±HH:MM) a fecha local y preserva strings sin TZ', () => {
    const now = new Date(2026, 11, 11, 15, 0, 0)
    // Instante local 2026-12-10 23:30:00 convertido a UTC (Z)
    const localLateNight = new Date(2026, 11, 10, 23, 30, 0)
    const utcIso = localLateNight.toISOString()

    // Instante local 2026-12-10 01:00:00 expresado en offset -12:00 (cambia el prefijo de fecha a 2026-12-09 en casi todas las zonas)
    const localEarlyMorning = new Date(2026, 11, 10, 1, 0, 0)
    const shiftedOffsetIso = formatWithExplicitOffset(localEarlyMorning, -12)

    const items: LogCargaItem[] = [
      makeLog({ fecha_inicio: utcIso, estado: 'OK' }),
      makeLog({ fecha_inicio: shiftedOffsetIso, estado: 'OK' }),
      // Sin zona horaria: conserva literalmente el prefijo YYYY-MM-DD
      makeLog({ fecha_inicio: '2026-12-09T23:55:00', estado: 'ERROR' }),
    ]

    const series = buildDailyEtlSeries(items, 4, now)
    const day09 = series.find((p) => p.dateKey === '2026-12-09')
    const day10 = series.find((p) => p.dateKey === '2026-12-10')
    expect(day09?.errores).toBe(1)
    expect(day09?.ok).toBe(0)
    expect(day10?.ok).toBe(2)
    expect(day10?.errores).toBe(0)
  })

  it('calcula computeSuccessRateDelta comparando segunda mitad vs primera mitad', () => {
    const now = new Date(2026, 11, 11, 15, 0, 0)
    // Ventana de 6 días: primera mitad = 06,07,08 (1 OK, 1 ERROR -> 50%); segunda mitad = 09,10,11 (3 OK, 1 ERROR -> 75%)
    const improving = buildDailyEtlSeries(
      [
        makeLog({ fecha_inicio: '2026-12-06T10:00:00', estado: 'OK' }),
        makeLog({ fecha_inicio: '2026-12-07T10:00:00', estado: 'ERROR' }),
        makeLog({ fecha_inicio: '2026-12-09T10:00:00', estado: 'OK' }),
        makeLog({ fecha_inicio: '2026-12-10T10:00:00', estado: 'OK' }),
        makeLog({ fecha_inicio: '2026-12-11T09:00:00', estado: 'OK' }),
        makeLog({ fecha_inicio: '2026-12-11T10:00:00', estado: 'CB_CRITICO' }),
      ],
      6,
      now,
    )
    expect(computeSuccessRateDelta(improving)).toBe(25)

    // Empeora: primera mitad 100% (2 OK), segunda mitad 66.666...% (2 OK, 1 ERROR) -> -33.3 pp
    const degrading = buildDailyEtlSeries(
      [
        makeLog({ fecha_inicio: '2026-12-06T10:00:00', estado: 'OK' }),
        makeLog({ fecha_inicio: '2026-12-07T10:00:00', estado: 'OK' }),
        makeLog({ fecha_inicio: '2026-12-09T10:00:00', estado: 'OK' }),
        makeLog({ fecha_inicio: '2026-12-10T10:00:00', estado: 'OK' }),
        makeLog({ fecha_inicio: '2026-12-11T10:00:00', estado: 'ERROR' }),
      ],
      6,
      now,
    )
    expect(computeSuccessRateDelta(degrading)).toBe(-33.3)

    // Si una mitad no tiene evaluables (solo SKIPPED o vacía) devuelve null
    const missingFirstHalf = buildDailyEtlSeries(
      [
        makeLog({ fecha_inicio: '2026-12-06T10:00:00', estado: 'SKIPPED' }),
        makeLog({ fecha_inicio: '2026-12-11T10:00:00', estado: 'OK' }),
      ],
      6,
      now,
    )
    expect(computeSuccessRateDelta(missingFirstHalf)).toBeNull()
    expect(computeSuccessRateDelta([])).toBeNull()
  })

  it('ordena tablas problemáticas por rechazadas y excluye tablas limpias', () => {
    const items: LogCargaItem[] = [
      makeLog({ tabla_destino: 'Silver.Fact_Limpia', filas_rechazadas: 0 }),
      makeLog({ tabla_destino: 'Silver.Fact_A', filas_rechazadas: 100, estado: 'ERROR' }),
      makeLog({ tabla_destino: 'Silver.Fact_B', filas_rechazadas: 450, estado: 'OK' }),
      makeLog({ tabla_destino: 'Silver.Fact_A', filas_rechazadas: 50, estado: 'OK' }),
    ]
    const top = buildTopProblemTables(items, 5)
    expect(top.map((t) => t.corto)).toEqual(['Fact_B', 'Fact_A'])
    expect(top[0].rechazadas).toBe(450)
    expect(top[1].rechazadas).toBe(150)
    expect(top[1].cargasError).toBe(1)
  })

  it('resume frescura por estado', () => {
    const summary = summarizeFreshness([
      { tabla: 'A', ultima_carga: null, filas: 10, estado: 'OK', atraso_horas: 1 },
      { tabla: 'B', ultima_carga: null, filas: 10, estado: 'DEGRADADO', atraso_horas: 30 },
      { tabla: 'C', ultima_carga: null, filas: 0, estado: 'ERROR', atraso_horas: 2 },
    ])
    expect(summary).toEqual({ total: 3, ok: 1, degradadas: 1, error: 1 })
  })
})
