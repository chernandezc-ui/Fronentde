import { useQuery } from '@tanstack/react-query'
import {
  fetchEvaluacionDetalle,
  fetchEvaluacionesResumen,
} from '@/features/evaluaciones/evaluacionesApi'
import type { ClaveEvaluacion } from '@/features/evaluaciones/types'

export const EVALUACIONES_QUERY_KEYS = {
  all: ['evaluaciones'] as const,
  resumen: () => ['evaluaciones', 'resumen'] as const,
  detalle: (clave: ClaveEvaluacion, dias: number, modulo: number | null) =>
    ['evaluaciones', 'detalle', clave, dias, modulo ?? 'all'] as const,
}

export function useEvaluacionesResumen() {
  return useQuery({
    queryKey: EVALUACIONES_QUERY_KEYS.resumen(),
    queryFn: () => fetchEvaluacionesResumen(false),
    staleTime: 60_000,
    retry: 1,
  })
}

export function useEvaluacionDetalle(
  clave: ClaveEvaluacion,
  dias: number,
  modulo: number | null,
  enabled = true,
) {
  return useQuery({
    queryKey: EVALUACIONES_QUERY_KEYS.detalle(clave, dias, modulo),
    queryFn: () => fetchEvaluacionDetalle({ clave, dias, modulo }),
    enabled,
    staleTime: 60_000,
    retry: 1,
  })
}
