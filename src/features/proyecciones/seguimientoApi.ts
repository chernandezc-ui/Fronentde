import { apiRequest } from '@/shared/api/client'
import { API_ENDPOINTS } from '@/shared/api/endpoints'
import {
  asArray,
  asFiniteNumber,
  asOptionalFiniteNumber,
  asRecord,
  asString,
} from '@/shared/api/normalize'
import { parseModuloParam } from './proyeccionesUtils'
import {
  classifyBiasDirection,
  classifyDeviationSeverity,
  computeForecastErrorMetrics,
  isDentroDeBanda,
} from './seguimientoUtils'
import type {
  ErrorEjecucionProyeccion,
  PrecisionSemanalFila,
  PrecisionUnidadFila,
  RespuestaIncidenciasDatosProyeccion,
  RespuestaPrecisionProyeccion,
  ResumenPrecisionProyeccion,
  TipoIncidenciaCobertura,
  UnidadSinCobertura,
} from './types'

const VALID_TIPOS_COBERTURA = new Set<TipoIncidenciaCobertura>([
  'sin_censo',
  'sin_conteo',
  'sin_pesos',
  'fallback_historico',
  'sin_condicion',
])

function asCoercedNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value.trim())
    if (Number.isFinite(parsed)) return parsed
  }
  return asFiniteNumber(value, fallback)
}

function normalizeTipoCobertura(value: unknown): TipoIncidenciaCobertura {
  const raw = asString(value, 'sin_censo').trim().toLowerCase() as TipoIncidenciaCobertura
  return VALID_TIPOS_COBERTURA.has(raw) ? raw : 'sin_censo'
}

function normalizeImpacto(value: unknown): 'alto' | 'medio' | 'bajo' {
  const raw = asString(value, 'medio').trim().toLowerCase()
  if (raw === 'alto' || raw === 'critico' || raw === 'high') return 'alto'
  if (raw === 'bajo' || raw === 'low') return 'bajo'
  return 'medio'
}

function normalizeEstadoEjecucion(value: unknown): 'ERROR' | 'PARCIAL' | 'REVERTIDO' {
  const raw = asString(value, 'ERROR').trim().toUpperCase()
  if (raw === 'PARCIAL' || raw === 'PARTIAL') return 'PARCIAL'
  if (raw === 'REVERTIDO' || raw === 'ROLLBACK') return 'REVERTIDO'
  return 'ERROR'
}

export function normalizePrecisionProyeccion(raw: unknown): RespuestaPrecisionProyeccion {
  const rec = asRecord(raw)

  const semanas: PrecisionSemanalFila[] = asArray<unknown>(rec.semanas ?? rec.df_semanal)
    .map((item) => {
      const r = asRecord(item)
      const semana = Math.trunc(asFiniteNumber(r.semana, 0))
      const kgProy = asFiniteNumber(r.kg_proyectados ?? r.kg_base, 0)
      const kgPes = asFiniteNumber(r.kg_pesimista, kgProy)
      const kgOpt = asFiniteNumber(r.kg_optimista, kgProy)
      const kgReal = asFiniteNumber(r.kg_real ?? r.kg_cosecha ?? r.kg_neto_mp, 0)
      const errorKg = asOptionalFiniteNumber(r.error_kg) ?? kgProy - kgReal
      const errorAbsKg = asOptionalFiniteNumber(r.error_abs_kg) ?? Math.abs(errorKg)
      const errorPct =
        asOptionalFiniteNumber(r.error_pct) ??
        (kgReal > 0 ? ((kgProy - kgReal) / kgReal) * 100 : null)
      const dentroBanda =
        typeof r.dentro_banda === 'boolean'
          ? r.dentro_banda
          : isDentroDeBanda(kgReal, kgPes, kgOpt)

      return {
        semana,
        semana_label: asString(r.semana_label, semana > 0 ? `W${semana}` : '—'),
        fecha_semana: asString(r.fecha_semana, ''),
        id_tiempo_proy: Math.trunc(asFiniteNumber(r.id_tiempo_proy ?? r.id_tiempo, 0)),
        kg_proyectados: kgProy,
        kg_pesimista: kgPes,
        kg_optimista: kgOpt,
        kg_real: kgReal,
        error_kg: errorKg,
        error_abs_kg: errorAbsKg,
        error_pct: errorPct,
        dentro_banda: dentroBanda,
      }
    })
    .filter((row) => row.semana >= 1)
    .sort((a, b) => a.semana - b.semana)

  const unidades: PrecisionUnidadFila[] = asArray<unknown>(rec.unidades ?? rec.df_unidades).map(
    (item) => {
      const r = asRecord(item)
      const semana = Math.trunc(asFiniteNumber(r.semana, 0))
      const kgProy = asFiniteNumber(r.kg_proyectados ?? r.kg_base, 0)
      const kgPes = asFiniteNumber(r.kg_pesimista, kgProy)
      const kgOpt = asFiniteNumber(r.kg_optimista, kgProy)
      const kgReal = asFiniteNumber(r.kg_real ?? r.kg_cosecha ?? r.kg_neto_mp, 0)
      const errorKg = asOptionalFiniteNumber(r.error_kg) ?? kgProy - kgReal
      const errorAbsKg = asOptionalFiniteNumber(r.error_abs_kg) ?? Math.abs(errorKg)
      const errorPct =
        asOptionalFiniteNumber(r.error_pct) ??
        (kgReal > 0 ? ((kgProy - kgReal) / kgReal) * 100 : null)
      const dentroBanda =
        typeof r.dentro_banda === 'boolean'
          ? r.dentro_banda
          : isDentroDeBanda(kgReal, kgPes, kgOpt)

      return {
        id_geografia: Math.trunc(asFiniteNumber(r.id_geografia, 0)),
        id_variedad: Math.trunc(asFiniteNumber(r.id_variedad, 0)),
        fundo: asString(r.fundo, '—') || '—',
        modulo: String(r.modulo ?? '—'),
        turno: String(r.turno ?? '—'),
        valvula: String(r.valvula ?? '—'),
        variedad: asString(r.variedad, '—') || '—',
        condicion: asString(r.condicion, 'Sin condición') || 'Sin condición',
        semana,
        semana_label: asString(r.semana_label, semana > 0 ? `W${semana}` : '—'),
        kg_proyectados: kgProy,
        kg_pesimista: kgPes,
        kg_optimista: kgOpt,
        kg_real: kgReal,
        error_kg: errorKg,
        error_abs_kg: errorAbsKg,
        error_pct: errorPct,
        dentro_banda: dentroBanda,
        fecha_cutoff: typeof r.fecha_cutoff === 'string' ? r.fecha_cutoff : null,
        version_modelo: typeof r.version_modelo === 'string' ? r.version_modelo : null,
      }
    },
  )

  const computed = computeForecastErrorMetrics(semanas, unidades)
  const rawResumen = asRecord(rec.resumen)
  const wapePct = asOptionalFiniteNumber(rawResumen.wape_pct) ?? computed.wape_pct
  const biasPct = asOptionalFiniteNumber(rawResumen.bias_pct) ?? computed.bias_pct

  const resumen: ResumenPrecisionProyeccion = {
    total_proyectado_kg:
      asOptionalFiniteNumber(rawResumen.total_proyectado_kg) ?? computed.total_proyectado_kg,
    total_real_kg: asOptionalFiniteNumber(rawResumen.total_real_kg) ?? computed.total_real_kg,
    delta_kg: asOptionalFiniteNumber(rawResumen.delta_kg) ?? computed.delta_kg,
    wape_pct: wapePct,
    mape_pct: asOptionalFiniteNumber(rawResumen.mape_pct) ?? computed.mape_pct,
    bias_pct: biasPct,
    mae_kg: asOptionalFiniteNumber(rawResumen.mae_kg) ?? computed.mae_kg,
    pct_dentro_banda:
      asOptionalFiniteNumber(rawResumen.pct_dentro_banda) ?? computed.pct_dentro_banda,
    semanas_evaluadas: Math.trunc(
      asOptionalFiniteNumber(rawResumen.semanas_evaluadas) ?? computed.semanas_evaluadas,
    ),
    unidades_evaluadas: Math.trunc(
      asOptionalFiniteNumber(rawResumen.unidades_evaluadas) ?? computed.unidades_evaluadas,
    ),
    unidades_fuera_banda: Math.trunc(
      asOptionalFiniteNumber(rawResumen.unidades_fuera_banda) ?? computed.unidades_fuera_banda,
    ),
    estado_calibracion: classifyDeviationSeverity(wapePct),
    direccion_sesgo: classifyBiasDirection(biasPct),
  }

  return {
    id_tiempo: asOptionalFiniteNumber(rec.id_tiempo),
    fecha_cutoff: typeof rec.fecha_cutoff === 'string' ? rec.fecha_cutoff : null,
    version_modelo: typeof rec.version_modelo === 'string' ? rec.version_modelo : null,
    resumen,
    semanas,
    unidades,
  }
}

export function normalizeIncidenciasDatosProyeccion(
  raw: unknown,
): RespuestaIncidenciasDatosProyeccion {
  const rec = asRecord(raw)

  const unidades_sin_cobertura: UnidadSinCobertura[] = asArray<unknown>(
    rec.unidades_sin_cobertura ?? rec.cobertura_faltante,
  ).map((item) => {
    const r = asRecord(item)
    return {
      id_geografia: asOptionalFiniteNumber(r.id_geografia),
      fundo: asString(r.fundo, '—') || '—',
      modulo: String(r.modulo ?? '—'),
      turno: String(r.turno ?? '—'),
      valvula: String(r.valvula ?? '—'),
      variedad: asString(r.variedad, '—') || '—',
      tipo: normalizeTipoCobertura(r.tipo),
      detalle: asString(r.detalle ?? r.motivo, 'Dato faltante para el corte seleccionado'),
      impacto: normalizeImpacto(r.impacto),
    }
  })

  const errores_ejecucion: ErrorEjecucionProyeccion[] = asArray<unknown>(
    rec.errores_ejecucion ?? rec.errores,
  ).map((item, idx) => {
    const r = asRecord(item)
    return {
      id: asString(r.id, `err-${idx + 1}`),
      fecha_hora: asString(r.fecha_hora ?? r.fecha_sistema ?? r.timestamp, ''),
      id_tiempo: asOptionalFiniteNumber(r.id_tiempo),
      usuario: typeof r.usuario === 'string' ? r.usuario : null,
      estado: normalizeEstadoEjecucion(r.estado),
      insertados: Math.trunc(asCoercedNumber(r.insertados, 0)),
      saltados: Math.trunc(asCoercedNumber(r.saltados, 0)),
      mensaje: asString(r.mensaje ?? r.error, 'Error durante la ejecución de proyección'),
      detalle: typeof r.detalle === 'string' ? r.detalle : null,
    }
  })

  return {
    id_tiempo: asOptionalFiniteNumber(rec.id_tiempo),
    unidades_totales: asOptionalFiniteNumber(rec.unidades_totales),
    unidades_cubiertas: asOptionalFiniteNumber(rec.unidades_cubiertas),
    unidades_sin_cobertura,
    errores_ejecucion,
  }
}

export interface SeguimientoFilterParams {
  idTiempo: number | null
  fundo?: string
  modulo?: string
  variedad?: string
  condicion?: string
}

export async function fetchPrecisionProyeccion(
  params: SeguimientoFilterParams,
): Promise<RespuestaPrecisionProyeccion> {
  const moduloInt = params.modulo ? parseModuloParam(params.modulo) : null
  const raw = await apiRequest<unknown>(API_ENDPOINTS.proyecciones.precision, {
    query: {
      id_tiempo: params.idTiempo ?? undefined,
      fundo: params.fundo?.trim() || undefined,
      modulo: moduloInt ?? undefined,
      variedad: params.variedad?.trim() || undefined,
      condicion: params.condicion?.trim() || undefined,
    },
  })
  return normalizePrecisionProyeccion(raw)
}

export async function fetchIncidenciasDatosProyeccion(
  params: SeguimientoFilterParams,
): Promise<RespuestaIncidenciasDatosProyeccion> {
  const moduloInt = params.modulo ? parseModuloParam(params.modulo) : null
  const raw = await apiRequest<unknown>(API_ENDPOINTS.proyecciones.incidenciasDatos, {
    query: {
      id_tiempo: params.idTiempo ?? undefined,
      fundo: params.fundo?.trim() || undefined,
      modulo: moduloInt ?? undefined,
      variedad: params.variedad?.trim() || undefined,
      condicion: params.condicion?.trim() || undefined,
    },
  })
  return normalizeIncidenciasDatosProyeccion(raw)
}
