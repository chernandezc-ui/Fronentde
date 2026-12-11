import { describe, expect, it } from 'vitest'
import type { PreparacionModuloItem } from '@/features/evaluaciones/types'
import {
  countSixWeekInputs,
  extractUniqueVarieties,
  filterBitacoraByTable,
  filterModules,
  summarizeModules,
} from './analyticsUtils'

const SAMPLE_MODULOS: PreparacionModuloItem[] = [
  {
    modulo: 1,
    variedades: ['Biloxi', 'Ventura'],
    plantas_censo: 12000,
    tiene_conteo: true,
    ultima_conteo: '2026-12-10',
    tiene_pesos: true,
    peso_promedio_g: 2.8,
    ultima_pesos: '2026-12-10',
    tiene_peladas: true,
    ultima_peladas: '2026-12-10',
    cosecha_toneladas: 42.5,
    ultima_cosecha: '2026-12-10',
  },
  {
    modulo: 2,
    variedades: ['Sekoya Pop'],
    plantas_censo: 8500,
    tiene_conteo: true,
    ultima_conteo: '2026-12-09',
    tiene_pesos: false,
    peso_promedio_g: null,
    ultima_pesos: null,
    tiene_peladas: true,
    ultima_peladas: '2026-12-09',
    cosecha_toneladas: 18.25,
    ultima_cosecha: '2026-12-09',
  },
]

describe('analyticsUtils', () => {
  it('extrae variedades únicas ordenadas y filtra por módulo/variedad', () => {
    expect(extractUniqueVarieties(SAMPLE_MODULOS)).toEqual(['Biloxi', 'Sekoya Pop', 'Ventura'])
    expect(filterModules(SAMPLE_MODULOS, { modulo: 2, variedad: null })).toHaveLength(1)
    expect(filterModules(SAMPLE_MODULOS, { modulo: null, variedad: 'Biloxi' })).toHaveLength(1)
    expect(filterModules(SAMPLE_MODULOS, { modulo: 2, variedad: 'Biloxi' })).toHaveLength(0)
  })

  it('calcula preparación Six-Week, cosecha total y peso promedio', () => {
    expect(countSixWeekInputs(SAMPLE_MODULOS[0])).toBe(3)
    expect(countSixWeekInputs(SAMPLE_MODULOS[1])).toBe(2)

    const summary = summarizeModules(SAMPLE_MODULOS)
    expect(summary).toEqual({
      totalModulos: 2,
      listosSixWeek: 1,
      cosechaTotalTon: 60.75,
      pesoPromedioG: 2.8,
      plantasTotal: 20500,
    })
  })

  it('filtra bitácora por tabla para cross-filtering', () => {
    const logs = [
      { id_log: 1, tabla_destino: 'Silver.Fact_A' },
      { id_log: 2, tabla_destino: 'Silver.Fact_B' },
    ] as never[]
    expect(filterBitacoraByTable(logs, null)).toHaveLength(2)
    expect(filterBitacoraByTable(logs, 'Silver.Fact_A')).toHaveLength(1)
  })
})
