import { apiRequest } from '@/shared/api/client'
import { API_ENDPOINTS } from '@/shared/api/endpoints'
import { asArray, asFiniteNumber, asOptionalFiniteNumber, asRecord, asString } from '@/shared/api/normalize'
import type { CorridaIniciada, ModoEjecucionEtl } from './types'

export type TipoFrecuenciaEtl = 'DIARIO' | 'SEMANAL' | 'INTERVALO_HORAS'

export interface ProgramacionEtl {
  id_programacion: number
  nombre: string
  descripcion: string | null
  activo: boolean
  tipo_frecuencia: TipoFrecuenciaEtl | string
  zona_horaria: string
  hora_ejecucion: string | null
  dias_semana: string[]
  intervalo_horas: number | null
  modo_ejecucion: ModoEjecucionEtl
  facts: string[]
  incluir_dependencias: boolean
  refrescar_gold: boolean
  forzar_relectura: boolean
  max_reintentos: number
  timeout_seg: number
  evitar_solapamiento: boolean
  ultima_ejecucion_utc: string | null
  proxima_ejecucion_utc: string | null
  ultima_corrida_id: string | null
  ultimo_estado: string | null
  creado_por: string
  actualizado_por: string
}

export interface PeticionCrearProgramacion {
  nombre: string
  descripcion?: string | null
  activo: boolean
  tipo_frecuencia: TipoFrecuenciaEtl
  zona_horaria?: string
  hora_ejecucion?: string | null
  dias_semana?: string[] | null
  intervalo_horas?: number | null
  modo_ejecucion: ModoEjecucionEtl
  facts?: string[] | null
  incluir_dependencias: boolean
  refrescar_gold: boolean
  forzar_relectura: boolean
  max_reintentos: number
  timeout_seg: number
  evitar_solapamiento: boolean
}

export type PeticionActualizarProgramacion = Partial<PeticionCrearProgramacion>

function normalizeProgramacion(raw: unknown): ProgramacionEtl {
  const obj = asRecord(raw)
  const modo = asString(obj.modo_ejecucion, 'completo')
  return {
    id_programacion: asFiniteNumber(obj.id_programacion, 0),
    nombre: asString(obj.nombre, 'Sin nombre'),
    descripcion: typeof obj.descripcion === 'string' ? obj.descripcion : null,
    activo: Boolean(obj.activo),
    tipo_frecuencia: asString(obj.tipo_frecuencia, 'DIARIO'),
    zona_horaria: asString(obj.zona_horaria, 'America/Lima'),
    hora_ejecucion: typeof obj.hora_ejecucion === 'string' ? obj.hora_ejecucion : null,
    dias_semana: asArray<unknown>(obj.dias_semana).map((d) => asString(d)).filter(Boolean),
    intervalo_horas: asOptionalFiniteNumber(obj.intervalo_horas) ?? null,
    modo_ejecucion: modo === 'facts' ? 'facts' : 'completo',
    facts: asArray<unknown>(obj.facts).map((f) => asString(f)).filter(Boolean),
    incluir_dependencias: obj.incluir_dependencias !== false,
    refrescar_gold: obj.refrescar_gold !== false,
    forzar_relectura: Boolean(obj.forzar_relectura),
    max_reintentos: asFiniteNumber(obj.max_reintentos, 1),
    timeout_seg: asFiniteNumber(obj.timeout_seg, 3600),
    evitar_solapamiento: obj.evitar_solapamiento !== false,
    ultima_ejecucion_utc: typeof obj.ultima_ejecucion_utc === 'string' ? obj.ultima_ejecucion_utc : null,
    proxima_ejecucion_utc: typeof obj.proxima_ejecucion_utc === 'string' ? obj.proxima_ejecucion_utc : null,
    ultima_corrida_id: typeof obj.ultima_corrida_id === 'string' ? obj.ultima_corrida_id : null,
    ultimo_estado: typeof obj.ultimo_estado === 'string' ? obj.ultimo_estado : null,
    creado_por: asString(obj.creado_por, '—'),
    actualizado_por: asString(obj.actualizado_por, '—'),
  }
}

export async function fetchEtlSchedules(): Promise<ProgramacionEtl[]> {
  const raw = await apiRequest<unknown>(API_ENDPOINTS.etl.programacionesBase)
  return asArray<unknown>(raw).map(normalizeProgramacion)
}

export async function createEtlSchedule(
  payload: PeticionCrearProgramacion,
): Promise<ProgramacionEtl> {
  const raw = await apiRequest<unknown>(API_ENDPOINTS.etl.programacionesBase, {
    method: 'POST',
    body: payload,
  })
  return normalizeProgramacion(raw)
}

export async function updateEtlSchedule(
  id: number,
  payload: PeticionActualizarProgramacion,
): Promise<ProgramacionEtl> {
  const raw = await apiRequest<unknown>(API_ENDPOINTS.etl.programacionItem(id), {
    method: 'PATCH',
    body: payload,
  })
  return normalizeProgramacion(raw)
}

export async function deleteEtlSchedule(id: number): Promise<void> {
  await apiRequest<unknown>(API_ENDPOINTS.etl.programacionItem(id), {
    method: 'DELETE',
  })
}

export async function triggerEtlScheduleNow(id: number): Promise<CorridaIniciada> {
  const raw = asRecord(
    await apiRequest<unknown>(API_ENDPOINTS.etl.programacionEjecutar(id), {
      method: 'POST',
    }),
  )
  return {
    id_corrida: asString(raw.id_corrida),
    id_log: asOptionalFiniteNumber(raw.id_log) ?? null,
    iniciado_por: asString(raw.iniciado_por),
    fecha_inicio: asString(raw.fecha_inicio),
    url_stream: asString(raw.url_stream),
    estado: asString(raw.estado, 'PENDIENTE'),
  }
}
