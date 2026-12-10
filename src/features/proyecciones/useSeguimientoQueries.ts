import { useQuery } from '@tanstack/react-query'
import { isEndpointNotImplementedError } from '@/shared/api/endpoints'
import { fetchCuarentenaList } from '@/features/cuarentena/cuarentenaApi'
import {
  fetchIncidenciasDatosProyeccion,
  fetchPrecisionProyeccion,
  type SeguimientoFilterParams,
} from './seguimientoApi'
import { filterCuarentenaSixWeek } from './seguimientoUtils'

export const seguimientoQueryKeys = {
  all: ['proyecciones', 'seguimiento'] as const,
  precision: (params: SeguimientoFilterParams) =>
    [
      ...seguimientoQueryKeys.all,
      'precision',
      params.idTiempo,
      params.fundo ?? '',
      params.modulo ?? '',
      params.variedad ?? '',
      params.condicion ?? '',
    ] as const,
  incidencias: (params: SeguimientoFilterParams) =>
    [
      ...seguimientoQueryKeys.all,
      'incidencias',
      params.idTiempo,
      params.fundo ?? '',
      params.modulo ?? '',
      params.variedad ?? '',
      params.condicion ?? '',
    ] as const,
  cuarentenaSixWeek: () => [...seguimientoQueryKeys.all, 'cuarentena-sixweek'] as const,
}

export function usePrecisionProyeccionQuery(
  params: SeguimientoFilterParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: seguimientoQueryKeys.precision(params),
    queryFn: () => fetchPrecisionProyeccion(params),
    enabled,
    staleTime: 60_000,
    retry: (failureCount, err) => !isEndpointNotImplementedError(err) && failureCount < 1,
  })
}

export function useIncidenciasDatosProyeccionQuery(
  params: SeguimientoFilterParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: seguimientoQueryKeys.incidencias(params),
    queryFn: () => fetchIncidenciasDatosProyeccion(params),
    enabled,
    staleTime: 60_000,
    retry: (failureCount, err) => !isEndpointNotImplementedError(err) && failureCount < 1,
  })
}

export function useCuarentenaSixWeekQuery(enabled: boolean) {
  return useQuery({
    queryKey: seguimientoQueryKeys.cuarentenaSixWeek(),
    queryFn: async () => {
      const page = await fetchCuarentenaList({
        pagina: 1,
        tamano: 100,
        estado_filtro: 'PENDIENTE',
      })
      const impactantes = filterCuarentenaSixWeek(page.datos)
      return {
        totalCuarentenaPendiente: page.total,
        muestraAnalizada: page.datos.length,
        registrosSixWeek: impactantes,
      }
    },
    enabled,
    staleTime: 30_000,
    retry: (failureCount, err) => !isEndpointNotImplementedError(err) && failureCount < 1,
  })
}
