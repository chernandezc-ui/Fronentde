import { describe, expect, it } from 'vitest'
import type { LogCargaItem } from '@/features/auditoria/types'
import {
  buildDailyEtlSeries,
  buildTopProblemTables,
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
