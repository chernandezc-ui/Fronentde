import { useState } from 'react'
import { CalendarClock, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ApiErrorBanner } from '@/shared/components/ApiErrorBanner'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { formatDateTime } from '@/shared/lib/format'
import type { PeticionCrearProgramacion, ProgramacionEtl } from '../etlScheduleApi'
import {
  useCreateScheduleMutation,
  useDeleteScheduleMutation,
  useEtlSchedules,
  useTriggerScheduleMutation,
  useUpdateScheduleMutation,
} from '../useEtlScheduleQueries'
import type { CorridaIniciada, FactDisponible } from '../types'
import { ScheduleFormDialog } from './ScheduleFormDialog'

interface SchedulesTabProps {
  facts: FactDisponible[]
  canOperate: boolean
  onRunTriggered: (corrida: CorridaIniciada) => void
}

function formatFrecuencia(prog: ProgramacionEtl): string {
  if (prog.tipo_frecuencia === 'INTERVALO_HORAS') {
    return `Cada ${prog.intervalo_horas ?? 1}h`
  }
  if (prog.tipo_frecuencia === 'SEMANAL') {
    const dias = prog.dias_semana.length > 0 ? prog.dias_semana.join(', ') : 'Lun'
    return `${dias} · ${prog.hora_ejecucion ?? '06:00'}`
  }
  return `Diario · ${prog.hora_ejecucion ?? '06:00'}`
}

export function SchedulesTab({ facts, canOperate, onRunTriggered }: SchedulesTabProps) {
  const schedulesQuery = useEtlSchedules()
  const createMut = useCreateScheduleMutation()
  const updateMut = useUpdateScheduleMutation()
  const deleteMut = useDeleteScheduleMutation()
  const triggerMut = useTriggerScheduleMutation()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<ProgramacionEtl | null>(null)
  const [deleting, setDeleting] = useState<ProgramacionEtl | null>(null)

  const schedules = schedulesQuery.data ?? []

  const handleOpenCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const handleOpenEdit = (prog: ProgramacionEtl) => {
    setEditing(prog)
    setFormOpen(true)
  }

  const handleSubmitForm = async (payload: PeticionCrearProgramacion) => {
    if (editing) {
      await updateMut.mutateAsync({ id: editing.id_programacion, payload })
    } else {
      await createMut.mutateAsync(payload)
    }
    setFormOpen(false)
    setEditing(null)
  }

  const handleToggleActivo = (prog: ProgramacionEtl, nextActivo: boolean) => {
    updateMut.mutate({ id: prog.id_programacion, payload: { activo: nextActivo } })
  }

  const handleTriggerNow = async (prog: ProgramacionEtl) => {
    const corrida = await triggerMut.mutateAsync(prog.id_programacion)
    onRunTriggered(corrida)
  }

  const handleConfirmDelete = async () => {
    if (!deleting) return
    await deleteMut.mutateAsync(deleting.id_programacion)
    setDeleting(null)
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="size-4 text-primary" />
            Programación automática (Task Scheduler)
          </CardTitle>
          <CardDescription>
            Configura horarios del pipeline ETL sin tocar código. El runner evalúa y dispara cada tarea automáticamente.
          </CardDescription>
        </div>

        {canOperate && (
          <Button size="sm" onClick={handleOpenCreate}>
            <Plus className="size-3.5" />
            Nueva programación
          </Button>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {schedulesQuery.isError && (
          <ApiErrorBanner
            error={schedulesQuery.error}
            title="No se pudo consultar la programación ETL"
            onRetry={() => void schedulesQuery.refetch()}
          />
        )}

        {schedulesQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : schedules.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-10 text-center">
            <CalendarClock className="mb-2 size-8 text-muted-foreground/50" />
            <p className="text-sm font-medium">No hay tareas programadas</p>
            <p className="mt-1 max-w-md text-xs text-muted-foreground">
              Crea una programación diaria, semanal o por intervalos para ejecutar el ETL automáticamente.
            </p>
            {canOperate && (
              <Button size="sm" className="mt-4" onClick={handleOpenCreate}>
                <Plus className="size-3.5" />
                Crear primera programación
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/40 text-[11px] font-medium text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Estado</th>
                  <th className="px-3 py-2">Tarea</th>
                  <th className="px-3 py-2">Horario (Perú)</th>
                  <th className="px-3 py-2">Modo</th>
                  <th className="px-3 py-2">Próxima ejecución</th>
                  <th className="px-3 py-2">Último resultado</th>
                  {canOperate && <th className="px-3 py-2 text-right">Acciones</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {schedules.map((prog) => (
                  <tr key={prog.id_programacion} className="hover:bg-muted/25">
                    <td className="px-3 py-2.5">
                      {canOperate ? (
                        <Switch
                          checked={prog.activo}
                          disabled={updateMut.isPending}
                          aria-label={`Activar o pausar ${prog.nombre}`}
                          onCheckedChange={(checked) => handleToggleActivo(prog, checked)}
                        />
                      ) : (
                        <StatusBadge
                          label={prog.activo ? 'ACTIVA' : 'PAUSADA'}
                          tone={prog.activo ? 'ok' : 'neutral'}
                        />
                      )}
                    </td>
                    <td className="max-w-[220px] px-3 py-2.5">
                      <p className="truncate font-medium text-foreground">{prog.nombre}</p>
                      {prog.descripcion && (
                        <p className="truncate text-[11px] text-muted-foreground">
                          {prog.descripcion}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono">
                      {formatFrecuencia(prog)}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {prog.modo_ejecucion === 'completo'
                          ? 'COMPLETO'
                          : `${prog.facts.length} FACT(S)`}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[11px]">
                      {prog.activo && prog.proxima_ejecucion_utc
                        ? formatDateTime(prog.proxima_ejecucion_utc)
                        : '—'}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {prog.ultimo_estado ? (
                        <div className="space-y-0.5">
                          <StatusBadge
                            label={prog.ultimo_estado}
                            tone={
                              prog.ultimo_estado === 'ENCOLADO' || prog.ultimo_estado === 'MANUAL'
                                ? 'ok'
                                : 'warning'
                            }
                          />
                          {prog.ultima_ejecucion_utc && (
                            <p className="font-mono text-[10px] text-muted-foreground">
                              {formatDateTime(prog.ultima_ejecucion_utc)}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">Sin ejecuciones</span>
                      )}
                    </td>
                    {canOperate && (
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`Ejecutar ahora ${prog.nombre}`}
                            title="Ejecutar ahora"
                            disabled={triggerMut.isPending}
                            onClick={() => void handleTriggerNow(prog)}
                          >
                            <Play className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`Editar ${prog.nombre}`}
                            title="Editar"
                            onClick={() => handleOpenEdit(prog)}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`Eliminar ${prog.nombre}`}
                            title="Eliminar"
                            className="text-destructive hover:text-destructive"
                            onClick={() => setDeleting(prog)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <ScheduleFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          initial={editing}
          facts={facts}
          isSubmitting={createMut.isPending || updateMut.isPending}
          onSubmit={handleSubmitForm}
        />

        <Dialog open={Boolean(deleting)} onOpenChange={(o) => !o && setDeleting(null)}>
          <DialogContent className="sm:max-w-[420px]">
            <DialogHeader>
              <DialogTitle>Eliminar programación</DialogTitle>
              <DialogDescription>
                ¿Seguro que deseas eliminar la tarea programada{' '}
                <span className="font-semibold text-foreground">{deleting?.nombre}</span>?
                Esta acción no afecta corridas ya ejecutadas.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleting(null)}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                disabled={deleteMut.isPending}
                onClick={() => void handleConfirmDelete()}
              >
                Eliminar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  )
}
