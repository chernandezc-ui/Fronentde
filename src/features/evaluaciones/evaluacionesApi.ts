import { apiRequest } from '@/shared/api/client'
import { API_ENDPOINTS } from '@/shared/api/endpoints'
import type {
  ClaveEvaluacion,
  EvaluacionDetalleResponse,
  EvaluacionesResumenResponse,
} from '@/features/evaluaciones/types'

export async function fetchEvaluacionesResumen(
  refrescar = false,
): Promise<EvaluacionesResumenResponse> {
  return apiRequest<EvaluacionesResumenResponse>(API_ENDPOINTS.evaluaciones.resumen, {
    query: refrescar ? { refrescar: true } : undefined,
  })
}

export async function fetchEvaluacionDetalle(params: {
  clave: ClaveEvaluacion
  dias: number
  modulo?: number | null
  refrescar?: boolean
}): Promise<EvaluacionDetalleResponse> {
  return apiRequest<EvaluacionDetalleResponse>(
    API_ENDPOINTS.evaluaciones.detalle(params.clave),
    {
      query: {
        dias: params.dias,
        modulo: params.modulo ?? undefined,
        refrescar: params.refrescar ? true : undefined,
      },
    },
  )
}
