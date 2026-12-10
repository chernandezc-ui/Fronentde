import { describe, expect, it } from 'vitest'
import type { RegistroCuarentena } from '@/features/cuarentena/types'
import {
  normalizeIncidenciasDatosProyeccion,
  normalizePrecisionProyeccion,
} from './seguimientoApi'
import {
  aggregateDesviosByDimension,
  applySeguimientoParams,
  buildDesviosCsv,
  classifyBiasDirection,
  classifyDeviationSeverity,
  classifyTablaSixWeek,
  computeForecastErrorMetrics,
  filterCuarentenaSixWeek,
  parseProyeccionModoParam,
  parseSeguimientoSubTabParam,
} from './seguimientoUtils'
import type { PrecisionSemanalFila, PrecisionUnidadFila } from './types'

const SAMPLE_SEMANAS: PrecisionSemanalFila[] = [
  {
    semana: 1,
    semana_label: 'W1 (23/11)',
    fecha_semana: '2026-11-23',
    id_tiempo_proy: 20261123,
    kg_proyectados: 1000,
    kg_pesimista: 950,
    kg_optimista: 1050,
    kg_real: 1000,
    error_kg: 0,
    error_abs_kg: 0,
    error_pct: 0,
    dentro_banda: true,
  },
  {
    semana: 2,
    semana_label: 'W2 (30/11)',
    fecha_semana: '2026-11-30',
    id_tiempo_proy: 20261130,
    kg_proyectados: 1300,
    kg_pesimista: 1200,
    kg_optimista: 1400,
    kg_real: 1000,
    error_kg: 300,
    error_abs_kg: 300,
    error_pct: 30,
    dentro_banda: false,
  },
]

const SAMPLE_UNIDADES: PrecisionUnidadFila[] = [
  {
    id_geografia: 1,
    id_variedad: 10,
    fundo: 'ACP NORTE',
    modulo: '1',
    turno: '1',
    valvula: '01',
    variedad: 'Biloxi',
    condicion: 'Suelo - Orgánico',
    semana: 1,
    semana_label: 'W1',
    kg_proyectados: 700,
    kg_pesimista: 650,
    kg_optimista: 750,
    kg_real: 500,
    error_kg: 200,
    error_abs_kg: 200,
    error_pct: 40,
    dentro_banda: false,
    fecha_cutoff: '2026-11-16',
    version_modelo: 'sixweek-manual-ui-v1',
  },
  {
    id_geografia: 2,
    id_variedad: 20,
    fundo: 'SAN CARLOS',
    modulo: '2',
    turno: '1',
    valvula: '04',
    variedad: 'Sekoya',
    condicion: 'Maceta - Convencional',
    semana: 1,
    semana_label: 'W1',
    kg_proyectados: 520,
    kg_pesimista: 490,
    kg_optimista: 550,
    kg_real: 500,
    error_kg: 20,
    error_abs_kg: 20,
    error_pct: 4,
    dentro_banda: true,
    fecha_cutoff: '2026-11-16',
    version_modelo: 'sixweek-manual-ui-v1',
  },
]

describe('seguimientoUtils', () => {
  it('computes WAPE, MAPE, Bias, MAE and band adherence accurately', () => {
    const res = computeForecastErrorMetrics(SAMPLE_SEMANAS, SAMPLE_UNIDADES)
    // totalProy=2300, totalReal=2000, sumAbs=300 => WAPE=15%, Bias=+15%, MAE=150, MAPE=(0+30)/2=15%
    expect(res.total_proyectado_kg).toBe(2300)
    expect(res.total_real_kg).toBe(2000)
    expect(res.delta_kg).toBe(300)
    expect(res.wape_pct).toBeCloseTo(15, 4)
    expect(res.mape_pct).toBeCloseTo(15, 4)
    expect(res.bias_pct).toBeCloseTo(15, 4)
    expect(res.mae_kg).toBeCloseTo(150, 4)
    expect(res.pct_dentro_banda).toBeCloseTo(50, 4)
    expect(res.unidades_fuera_banda).toBe(1)
    expect(res.estado_calibracion).toBe('warning')
    expect(res.direccion_sesgo).toBe('sobreestimacion')
  })

  it('handles empty or zero-real datasets safely without NaN', () => {
    const empty = computeForecastErrorMetrics([])
    expect(empty.wape_pct).toBeNull()
    expect(empty.estado_calibracion).toBe('sin_datos')

    const zeroReal = computeForecastErrorMetrics([
      { ...SAMPLE_SEMANAS[0], kg_proyectados: 500, kg_real: 0, error_kg: 500, error_abs_kg: 500 },
    ])
    expect(zeroReal.wape_pct).toBeNull()
    expect(zeroReal.bias_pct).toBeNull()
    expect(zeroReal.mae_kg).toBe(500)
  })

  it('classifies deviation severity and bias direction correctly', () => {
    expect(classifyDeviationSeverity(8.5)).toBe('ok')
    expect(classifyDeviationSeverity(15)).toBe('warning')
    expect(classifyDeviationSeverity(25)).toBe('critical')
    expect(classifyDeviationSeverity(null)).toBe('sin_datos')

    expect(classifyBiasDirection(1.2)).toBe('equilibrado')
    expect(classifyBiasDirection(-5.4)).toBe('subestimacion')
    expect(classifyBiasDirection(6.1)).toBe('sobreestimacion')
  })

  it('aggregates unit deviations by dimension ordered by largest absolute kg error', () => {
    const byValvula = aggregateDesviosByDimension(SAMPLE_UNIDADES, 'valvula')
    expect(byValvula).toHaveLength(2)
    expect(byValvula[0].clave).toContain('ACP NORTE')
    expect(byValvula[0].abs_error_kg).toBe(200)
    expect(byValvula[0].severidad).toBe('critical')
    expect(byValvula[1].severidad).toBe('ok')

    const byVariedad = aggregateDesviosByDimension(SAMPLE_UNIDADES, 'variedad')
    expect(byVariedad[0].clave).toBe('Biloxi')
  })

  it('filters and classifies Six-Week quarantine records while excluding unrelated tables', () => {
    expect(classifyTablaSixWeek('Silver.Fact_Conteo_Fenologico')).toBe('conteo')
    expect(classifyTablaSixWeek('Silver.Fact_Censo_Plantas')).toBe('censo')
    expect(classifyTablaSixWeek('Silver.Fact_Evaluacion_Pesos')).toBe('pesos')
    expect(classifyTablaSixWeek('Silver.Fact_Cosecha_SAP')).toBe('cosecha')
    expect(classifyTablaSixWeek('Silver.Dim_Geografia')).toBe('catalogo')
    expect(classifyTablaSixWeek('Silver.Fact_Clima_Meteorologia')).toBeNull()

    const records: RegistroCuarentena[] = [
      {
        tabla_origen: 'Fact_Conteo_Fenologico',
        id_registro: '1',
        columna_origen: 'Variedad',
        valor_raw: 'BILOX',
        nombre_archivo: 'conteo.xlsx',
        fecha_ingreso: '2026-11-24',
        estado: 'PENDIENTE',
        motivo: 'Variedad no homologada',
        valor_corregido: null,
        id_registro_origen: 10,
      },
      {
        tabla_origen: 'Fact_Clima',
        id_registro: '2',
        columna_origen: 'Estacion',
        valor_raw: 'EST-99',
        nombre_archivo: 'clima.xlsx',
        fecha_ingreso: '2026-11-24',
        estado: 'PENDIENTE',
        motivo: 'Estación desconocida',
        valor_corregido: null,
        id_registro_origen: 11,
      },
    ]

    const filtered = filterCuarentenaSixWeek(records)
    expect(filtered).toHaveLength(1)
    expect(filtered[0].categoria).toBe('conteo')
  })

  it('parses and updates seguimiento URL params cleanly', () => {
    const base = new URLSearchParams('fecha=20261123')
    expect(parseProyeccionModoParam(base)).toBe('proyectar')
    expect(parseSeguimientoSubTabParam(base)).toBe('precision')

    const seg = applySeguimientoParams(base, { modo: 'seguimiento', subvista: 'datos' })
    expect(seg.get('modo')).toBe('seguimiento')
    expect(seg.get('subvista')).toBe('datos')
    expect(seg.get('fecha')).toBe('20261123')

    const back = applySeguimientoParams(seg, { modo: 'proyectar' })
    expect(back.get('modo')).toBeNull()
    expect(back.get('subvista')).toBeNull()
  })

  it('sanitizes formula-injection cells in desvios CSV export with UTF-8 BOM', () => {
    const rows = aggregateDesviosByDimension(
      [{ ...SAMPLE_UNIDADES[0], fundo: '=CMD()' }],
      'fundo',
    )
    const csv = buildDesviosCsv(rows)
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain("'=CMD()")
  })
})

describe('seguimientoApi normalizers', () => {
  it('normalizes partial/snake_case precision payloads and computes missing metrics', () => {
    const normalized = normalizePrecisionProyeccion({
      id_tiempo: 20261116,
      semanas: [
        {
          semana: 1,
          kg_proyectados: 1000,
          kg_pesimista: 900,
          kg_optimista: 1100,
          kg_real: 950,
        },
      ],
      unidades: [
        {
          id_geografia: 101,
          id_variedad: 5,
          fundo: 'ACP NORTE',
          modulo: 1,
          turno: 2,
          valvula: '03',
          variedad: 'Biloxi',
          semana: 1,
          kg_proyectados: 1000,
          kg_pesimista: 900,
          kg_optimista: 1100,
          kg_real: 950,
        },
      ],
    })

    expect(normalized.semanas).toHaveLength(1)
    expect(normalized.semanas[0].dentro_banda).toBe(true)
    expect(normalized.resumen.wape_pct).toBeCloseTo((50 / 950) * 100, 3)
    expect(normalized.resumen.estado_calibracion).toBe('ok')
  })

  it('handles malformed incidencias payloads gracefully without throwing', () => {
    const normalized = normalizeIncidenciasDatosProyeccion({
      unidades_sin_cobertura: [{ fundo: 'ACP', tipo: 'unknown_type', impacto: 'critico' }],
      errores_ejecucion: [{ estado: 'rollback', saltados: '4', mensaje: 'Dim_Tiempo faltante' }],
    })
    expect(normalized.unidades_sin_cobertura[0].tipo).toBe('sin_censo')
    expect(normalized.unidades_sin_cobertura[0].impacto).toBe('alto')
    expect(normalized.errores_ejecucion[0].estado).toBe('REVERTIDO')
    expect(normalized.errores_ejecucion[0].saltados).toBe(4)
  })
})
