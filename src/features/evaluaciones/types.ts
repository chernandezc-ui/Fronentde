export type ClaveEvaluacion = 'pesos' | 'conteo' | 'peladas' | 'ciclos' | 'brotes' | 'poda'

export type VistaEvaluaciones = ClaveEvaluacion | 'proyeccion'

export interface EvaluacionResumenItem {
  key: ClaveEvaluacion
  group: 'core' | 'support'
  nombre: string
  subtitulo: string
  unidad: string
  unidad_singular: string
  badge: string
  total_campana: number
  fecha_min: string | null
  fecha_max: string | null
  modulos_cubiertos: number
  modulos_activos_21d: number
}

export interface PreparacionModuloItem {
  modulo: number
  variedades: string[]
  plantas_censo: number
  tiene_conteo: boolean
  ultima_conteo: string | null
  tiene_pesos: boolean
  peso_promedio_g: number | null
  ultima_pesos: string | null
  tiene_peladas: boolean
  ultima_peladas: string | null
  cosecha_toneladas: number
  ultima_cosecha: string | null
}

export interface EvaluacionesResumenResponse {
  actualizado_en: string
  total_modulos_censo: number
  evaluaciones: EvaluacionResumenItem[]
  preparacion: PreparacionModuloItem[]
}

export interface CeldaCalendario {
  modulo: number
  fecha: string
  semana: number
  cantidad: number
}

export interface CoberturaModuloFila {
  modulo: number
  variedades: string[]
  ultima_semana: number | null
  ultima_fecha: string | null
  total_campana: number
  estado: 'activo' | 'sin_visita_reciente' | 'sin_evaluacion'
}

export interface IndicadorDestacado {
  etiqueta: string
  valor: string
  detalle: string
}

export interface SeriePesoBayaLote {
  lote: string
  modulo: number
  variedad: string
  puntos: Array<{
    anio: number
    semana: number
    peso_real_g: number
    bayas_medidas: number
  }>
}

export interface ReferenciaPesoBayaExcel {
  modulo: string
  variedad: string
  real_referencia_g: number | null
  promedio_proyectado_g: number
  tendencia_pct: number | null
  serie: Array<{ semana: string; peso_g: number }>
}

export interface IndicadoresPesos {
  series: SeriePesoBayaLote[]
  referencia_excel: ReferenciaPesoBayaExcel[]
}

export interface IndicadoresConteo {
  estados: Array<{ estado: string; total_organos: number; promedio_por_punto: number }>
  lotes: Array<{ modulo: number; variedad: string; promedio_por_punto: number; total_organos: number }>
}

export interface IndicadoresPeladas {
  lotes: Array<{ modulo: number; variedad: string; muestras: number; promedio_remanente: number }>
}

export interface IndicadoresCiclos {
  estados: Array<{ estado: string; observaciones: number; modulos: number }>
}

export interface IndicadoresBrotes {
  pisos: Array<{
    piso: string
    tipo_tallo: string
    plantas_evaluadas: number
    promedio_brotes: number
    total_brotes: number
  }>
}

export interface IndicadoresPoda {
  lotes: Array<{
    modulo: number
    variedad: string
    plantas_evaluadas: number
    tallos_planta: number
    longitud_cm: number
    diametro_mm: number
    ramillas_planta: number
    altura_cm: number
  }>
}

export type IndicadoresPayload =
  | IndicadoresPesos
  | IndicadoresConteo
  | IndicadoresPeladas
  | IndicadoresCiclos
  | IndicadoresBrotes
  | IndicadoresPoda

export interface EvaluacionDetalleResponse {
  actualizado_en: string
  evaluacion: EvaluacionResumenItem
  total_modulos_censo: number
  modulos_sin_evaluacion: number[]
  dias_ventana: number
  modulos_activos_ventana: number
  volumen_ventana: number
  fechas_calendario: string[]
  celdas_calendario: CeldaCalendario[]
  cobertura_modulos: CoberturaModuloFila[]
  indicador_destacado: IndicadorDestacado
  indicadores: IndicadoresPayload
}
