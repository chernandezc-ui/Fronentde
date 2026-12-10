import type {
  BiologiaConstantes,
  MatrizBiologicaCompleta,
} from '@/features/configuracion/types'

export type ProyeccionesTab = 'resumen' | 'detalle' | 'supuestos'

export type ProyeccionModo = 'proyectar' | 'seguimiento'

export type SeguimientoSubTab = 'precision' | 'datos'

export type ProyeccionStepId = 'corte' | 'supuestos' | 'inspeccion' | 'publicar'

export type InspeccionSubTab = 'curva' | 'detalle' | 'comparar'

export type ProyeccionLifecycle = 'borrador' | 'simulado' | 'desactualizado' | 'publicado'

export type OrigenMatrizProyeccion = 'backend' | 'defaults' | 'override'

export interface CombinacionProyeccion {
  fundo: string
  modulo: string
  variedad: string
  condicion: string
}

export interface IntegridadProyeccion {
  conteo: boolean
  peladas: boolean
  pesos: boolean
}

export interface FilaSemanalProyeccion {
  semana: number
  semana_label: string
  fecha_semana: string
  kg_proyectados: number
  kg_pesimista: number
  kg_optimista: number
  kg_anterior: number
  pct_variacion: number
  tendencia: string
}

export interface DetalleUnidadProyeccion {
  id_geografia: number
  id_variedad: number
  id_fundo: number
  fundo: string
  condicion: string
  certificacion: string
  modulo: string
  turno: string
  valvula: string
  variedad: string
  semana: number
  id_tiempo_proy: number
  semana_label: string
  fecha_semana: string
  kg_base: number
  kg_pesimista: number
  kg_optimista: number
}

export interface KpisProyeccion {
  total_base: number | null
  total_opt: number | null
  total_pes: number | null
  variedad_top: string
  total_plantas: number | null
  kg_por_planta: number | null
  unidades_cubiertas: number | null
  unidades_totales: number | null
}

export interface RespuestaProyeccion {
  df_semanal: FilaSemanalProyeccion[]
  kpis: KpisProyeccion
  df_detalle: DetalleUnidadProyeccion[]
}

export interface PeticionEjecutarProyeccion {
  id_tiempo: number
  matriz_inputs: Record<string, Record<string, number | null>>
  margen_pesimista: number
  margen_optimista: number
  modulo?: number | null
  variedad?: string | null
  condicion?: string | null
  fundo?: string | null
  constantes?: Pick<BiologiaConstantes, 'plantas_por_punto' | 'decay_factor' | 'delta_productivas'>
}

export interface FiltrosProyeccionUrl {
  fecha: number | null
  fundo: string
  modulo: string
  variedad: string
  condicion: string
  tab: ProyeccionesTab
}

export interface EscenarioEjecutadoMeta {
  id_tiempo: number
  fundo: string
  modulo: string
  variedad: string
  condicion: string
  margen_pesimista: number
  margen_optimista: number
  origen_matriz: OrigenMatrizProyeccion
  matriz_snapshot: MatrizBiologicaCompleta
  ejecutado_en: string
  modo: 'ejecutar' | 'simular'
}

export interface ResumenAgregadoDimension {
  clave: string
  unidades: number
  kg_base: number
  kg_pesimista: number
  kg_optimista: number
  participacion_pct: number
}

export interface EscenarioSnapshot {
  id: string
  label: string
  fingerprint: string
  meta: EscenarioEjecutadoMeta
  result: RespuestaProyeccion
}

export interface StepVisualState {
  id: ProyeccionStepId
  numero: number
  titulo: string
  descripcionCorta: string
  enabled: boolean
  completed: boolean
  active: boolean
  disabledReason?: string
}

export interface FilaComparacionSemanal {
  semana: number
  semana_label: string
  kg_base_a: number
  kg_base_b: number
  delta_kg: number
  delta_pct: number | null
}

export interface ComparacionEscenarios {
  totalBaseA: number
  totalBaseB: number
  deltaBaseKg: number
  deltaBasePct: number | null
  totalPesA: number
  totalPesB: number
  totalOptA: number
  totalOptB: number
  semanas: FilaComparacionSemanal[]
}

// ── Seguimiento de errores: Enfoque A (Precisión Proyectado vs. Real) ────────

export type SeveridadDesvio = 'ok' | 'warning' | 'critical' | 'sin_datos'

export type DireccionSesgo = 'sobreestimacion' | 'subestimacion' | 'equilibrado' | 'sin_datos'

export interface PrecisionSemanalFila {
  semana: number
  semana_label: string
  fecha_semana: string
  id_tiempo_proy: number
  kg_proyectados: number
  kg_pesimista: number
  kg_optimista: number
  kg_real: number
  error_kg: number
  error_abs_kg: number
  error_pct: number | null
  dentro_banda: boolean
}

export interface PrecisionUnidadFila {
  id_geografia: number
  id_variedad: number
  fundo: string
  modulo: string
  turno: string
  valvula: string
  variedad: string
  condicion: string
  semana: number
  semana_label: string
  kg_proyectados: number
  kg_pesimista: number
  kg_optimista: number
  kg_real: number
  error_kg: number
  error_abs_kg: number
  error_pct: number | null
  dentro_banda: boolean
  fecha_cutoff: string | null
  version_modelo: string | null
}

export interface ResumenPrecisionProyeccion {
  total_proyectado_kg: number
  total_real_kg: number
  delta_kg: number
  wape_pct: number | null
  mape_pct: number | null
  bias_pct: number | null
  mae_kg: number | null
  pct_dentro_banda: number | null
  semanas_evaluadas: number
  unidades_evaluadas: number
  unidades_fuera_banda: number
  estado_calibracion: SeveridadDesvio
  direccion_sesgo: DireccionSesgo
}

export interface RespuestaPrecisionProyeccion {
  id_tiempo: number | null
  fecha_cutoff: string | null
  version_modelo: string | null
  resumen: ResumenPrecisionProyeccion
  semanas: PrecisionSemanalFila[]
  unidades: PrecisionUnidadFila[]
}

export type DimensionDesvio = 'valvula' | 'variedad' | 'fundo' | 'modulo'

export interface ResumenDesvioDimension {
  clave: string
  subtitulo: string
  registros: number
  kg_proyectados: number
  kg_real: number
  delta_kg: number
  abs_error_kg: number
  wape_pct: number | null
  bias_pct: number | null
  pct_dentro_banda: number | null
  fuera_banda_count: number
  severidad: SeveridadDesvio
}

// ── Seguimiento de errores: Enfoque B (Salud de datos, cobertura y ejecución) ─

export type CategoriaInsumoSixWeek = 'conteo' | 'censo' | 'pesos' | 'cosecha' | 'catalogo'

export type TipoIncidenciaCobertura =
  | 'sin_censo'
  | 'sin_conteo'
  | 'sin_pesos'
  | 'fallback_historico'
  | 'sin_condicion'

export interface UnidadSinCobertura {
  id_geografia: number | null
  fundo: string
  modulo: string
  turno: string
  valvula: string
  variedad: string
  tipo: TipoIncidenciaCobertura
  detalle: string
  impacto: 'alto' | 'medio' | 'bajo'
}

export interface ErrorEjecucionProyeccion {
  id: string
  fecha_hora: string
  id_tiempo: number | null
  usuario: string | null
  estado: 'ERROR' | 'PARCIAL' | 'REVERTIDO'
  insertados: number
  saltados: number
  mensaje: string
  detalle: string | null
}

export interface RespuestaIncidenciasDatosProyeccion {
  id_tiempo: number | null
  unidades_totales: number | null
  unidades_cubiertas: number | null
  unidades_sin_cobertura: UnidadSinCobertura[]
  errores_ejecucion: ErrorEjecucionProyeccion[]
}
