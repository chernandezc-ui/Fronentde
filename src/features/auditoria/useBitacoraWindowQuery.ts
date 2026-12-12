import { useQuery } from '@tanstack/react-query'
import { fetchBitacora } from './auditoriaApi'

export const bitacoraWindowQueryKey = (windowDays: number) =>
  ['auditoria', 'bitacora-window', windowDays] as const

export function useBitacoraWindowQuery(windowDays: 7 | 14 | 30) {
  return useQuery({
    queryKey: bitacoraWindowQueryKey(windowDays),
    queryFn: () => {
      const d = new Date()
      d.setDate(d.getDate() - windowDays)
      d.setHours(0, 0, 0, 0)
      return fetchBitacora({
        pagina: 1,
        tamano: 200,
        desde: d.toISOString(),
      })
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  })
}
