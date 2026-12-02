import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { notifyApiError } from '@/shared/lib/format'
import {
  createEtlSchedule,
  deleteEtlSchedule,
  fetchEtlSchedules,
  triggerEtlScheduleNow,
  updateEtlSchedule,
  type PeticionActualizarProgramacion,
  type PeticionCrearProgramacion,
} from './etlScheduleApi'
import { etlQueryKeys } from './useEtlQueries'

export const etlScheduleQueryKeys = {
  list: () => [...etlQueryKeys.all, 'schedules'] as const,
}

export function useEtlSchedules() {
  return useQuery({
    queryKey: etlScheduleQueryKeys.list(),
    queryFn: fetchEtlSchedules,
    refetchInterval: 30_000,
  })
}

export function useCreateScheduleMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: PeticionCrearProgramacion) => createEtlSchedule(payload),
    onSuccess: (created) => {
      toast.success(`Programación "${created.nombre}" creada.`)
      void queryClient.invalidateQueries({ queryKey: etlScheduleQueryKeys.list() })
    },
    onError: (err) => notifyApiError(err, 'No se pudo crear la programación'),
  })
}

export function useUpdateScheduleMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: PeticionActualizarProgramacion }) =>
      updateEtlSchedule(id, payload),
    onSuccess: (updated) => {
      toast.success(`Programación "${updated.nombre}" actualizada.`)
      void queryClient.invalidateQueries({ queryKey: etlScheduleQueryKeys.list() })
    },
    onError: (err) => notifyApiError(err, 'No se pudo actualizar la programación'),
  })
}

export function useDeleteScheduleMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => deleteEtlSchedule(id),
    onSuccess: () => {
      toast.success('Programación eliminada.')
      void queryClient.invalidateQueries({ queryKey: etlScheduleQueryKeys.list() })
    },
    onError: (err) => notifyApiError(err, 'No se pudo eliminar la programación'),
  })
}

export function useTriggerScheduleMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => triggerEtlScheduleNow(id),
    onSuccess: (corrida) => {
      toast.success(`Corrida programada encolada (${corrida.id_corrida.slice(0, 8)}).`)
      void queryClient.invalidateQueries({ queryKey: etlScheduleQueryKeys.list() })
      void queryClient.invalidateQueries({ queryKey: etlQueryKeys.summary() })
      void queryClient.invalidateQueries({ queryKey: etlQueryKeys.activeRuns(50) })
      void queryClient.invalidateQueries({ queryKey: etlQueryKeys.history(50) })
    },
    onError: (err) => notifyApiError(err, 'No se pudo ejecutar la programación'),
  })
}
