import { useMemo } from 'react'
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Database,
  GitBranch,
  Layers,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import { formatDuration, formatNumber } from '@/shared/lib/format'
import { computeElapsedSeconds, type PasoCorrida } from '../types'

interface VisualPipelineFlowProps {
  pasos: PasoCorrida[]
  runIsActive: boolean
  selectedStepFilter: string | null
  onSelectStepFilter: (stepName: string | null) => void
}

type StageId = 'bronce' | 'dims' | 'facts' | 'gold'

interface StageDef {
  id: StageId
  label: string
  subtitle: string
  icon: typeof Database
}

const STAGES: StageDef[] = [
  { id: 'bronce', label: '1. Inicio y Bronce', subtitle: 'Conexión e ingesta', icon: Database },
  { id: 'dims', label: '2. Dimensiones y SPs', subtitle: 'Maestros y camas', icon: GitBranch },
  { id: 'facts', label: '3. Facts Silver', subtitle: 'Carga en paralelo', icon: Layers },
  { id: 'gold', label: '4. Bridges y Gold', subtitle: 'Publicación analítica', icon: Sparkles },
]

function classifyStepStage(paso: PasoCorrida): StageId {
  const n = paso.nombre_paso.toLowerCase()
  if (n.includes('gold') || n.includes('mart') || n.includes('bridge')) return 'gold'
  if (n.includes('fact_') || n.includes('reprocesando fact')) return 'facts'
  if (
    n.includes('dim_') ||
    n.includes('geograf') ||
    n.includes('personal') ||
    n.includes('cama') ||
    n.includes('campa') ||
    n.includes('dependencia') ||
    n.includes('sp_')
  ) {
    return 'dims'
  }
  return 'bronce'
}

type StageStatus = 'ok' | 'running' | 'error' | 'pending'

function computeStageStatus(pasos: PasoCorrida[]): StageStatus {
  if (pasos.length === 0) return 'pending'
  const estados = pasos.map((p) => p.estado.toUpperCase())
  if (estados.some((e) => e === 'ERROR' || e === 'FALLIDO')) return 'error'
  if (estados.some((e) => e === 'EJECUTANDO' || e === 'EN_PROCESO')) return 'running'
  if (estados.every((e) => e === 'OK' || e === 'COMPLETADO' || e === 'OMITIDO')) return 'ok'
  return 'pending'
}

function shortStepLabel(nombre: string): string {
  return nombre
    .replace(/^Cargando\s+/i, '')
    .replace(/^Reprocesando\s+/i, '')
    .replace(/\s*\(Atomico\)/i, '')
    .replace(/\s*\(Secuencial\)/i, '')
    .replace(/\.\.\.$/, '')
    .trim()
}

export function VisualPipelineFlow({
  pasos,
  runIsActive,
  selectedStepFilter,
  onSelectStepFilter,
}: VisualPipelineFlowProps) {
  const grouped = useMemo(() => {
    const map: Record<StageId, PasoCorrida[]> = {
      bronce: [],
      dims: [],
      facts: [],
      gold: [],
    }
    for (const p of pasos) {
      map[classifyStepStage(p)].push(p)
    }
    return map
  }, [pasos])

  const totales = useMemo(() => {
    let ok = 0
    let running = 0
    let error = 0
    let filasOk = 0
    let filasRec = 0
    for (const p of pasos) {
      const e = p.estado.toUpperCase()
      if (e === 'OK' || e === 'COMPLETADO') ok += 1
      else if (e === 'EJECUTANDO' || e === 'EN_PROCESO') running += 1
      else if (e === 'ERROR' || e === 'FALLIDO') error += 1
      filasOk += p.filas_procesadas ?? 0
      filasRec += p.filas_rechazadas ?? 0
    }
    return { total: pasos.length, ok, running, error, filasOk, filasRec }
  }, [pasos])

  return (
    <Card>
      <CardHeader className="border-b py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CardTitle className="text-sm font-semibold">
              Flujo visual paso a paso
            </CardTitle>
            {runIsActive && (
              <Badge
                variant="outline"
                className="gap-1 border-sky-500/40 bg-sky-500/10 font-mono text-[10px] text-sky-600 dark:text-sky-300"
              >
                <span className="size-1.5 animate-pulse rounded-full bg-sky-500" />
                EN VIVO
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
            {totales.total > 0 && (
              <>
                <span className="font-mono tabular-nums">
                  {totales.ok}/{totales.total} OK
                </span>
                {totales.running > 0 && (
                  <span className="font-mono text-sky-600 dark:text-sky-400">
                    · {totales.running} en curso
                  </span>
                )}
                {totales.error > 0 && (
                  <span className="font-mono text-rose-600 dark:text-rose-400">
                    · {totales.error} con error
                  </span>
                )}
                {(totales.filasOk > 0 || totales.filasRec > 0) && (
                  <span className="font-mono tabular-nums">
                    · {formatNumber(totales.filasOk)} filas
                    {totales.filasRec > 0 ? ` (${formatNumber(totales.filasRec)} rech.)` : ''}
                  </span>
                )}
              </>
            )}

            {selectedStepFilter && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-6 gap-1 px-2 text-[11px]"
                onClick={() => onSelectStepFilter(null)}
              >
                Filtrando: {selectedStepFilter}
                <X className="size-3" />
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="pt-4">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-4">
          {STAGES.map((stage, idx) => {
            const stagePasos = grouped[stage.id]
            const status = computeStageStatus(stagePasos)
            const Icon = stage.icon

            return (
              <div key={stage.id} className="relative flex flex-col">
                {/* Conector visual entre etapas en desktop */}
                {idx < STAGES.length - 1 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -right-2.5 top-6 z-10 hidden size-5 items-center justify-center rounded-full border bg-background text-muted-foreground lg:flex"
                  >
                    <ArrowRight
                      className={cn(
                        'size-3',
                        status === 'ok' && 'text-emerald-500',
                        status === 'running' && 'animate-pulse text-sky-500',
                        status === 'error' && 'text-rose-500',
                      )}
                    />
                  </div>
                )}

                <div
                  className={cn(
                    'flex flex-1 flex-col rounded-lg border p-3 transition-colors',
                    status === 'running' && 'border-sky-500/45 bg-sky-500/[0.04]',
                    status === 'ok' && 'border-emerald-500/35 bg-emerald-500/[0.03]',
                    status === 'error' && 'border-rose-500/45 bg-rose-500/[0.04]',
                    status === 'pending' && 'border-dashed bg-muted/15',
                  )}
                >
                  {/* Cabecera de etapa */}
                  <div className="mb-2.5 flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={cn(
                          'flex size-7 shrink-0 items-center justify-center rounded-md border',
                          status === 'running' && 'border-sky-500/40 bg-sky-500/15 text-sky-600 dark:text-sky-300',
                          status === 'ok' && 'border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
                          status === 'error' && 'border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-300',
                          status === 'pending' && 'bg-muted/50 text-muted-foreground',
                        )}
                      >
                        {status === 'running' ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : status === 'ok' ? (
                          <CheckCircle2 className="size-3.5" />
                        ) : status === 'error' ? (
                          <AlertCircle className="size-3.5" />
                        ) : (
                          <Icon className="size-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {stage.label}
                        </p>
                        <p className="truncate text-[10px] text-muted-foreground">
                          {stage.subtitle}
                        </p>
                      </div>
                    </div>

                    {stagePasos.length > 0 && (
                      <Badge variant="secondary" className="h-4 px-1.5 font-mono text-[10px]">
                        {stagePasos.length}
                      </Badge>
                    )}
                  </div>

                  {/* Nodos de pasos dentro de la etapa */}
                  {stagePasos.length === 0 ? (
                    <div className="flex flex-1 items-center justify-center py-4 text-[11px] text-muted-foreground/70">
                      <Clock className="mr-1.5 size-3" />
                      {runIsActive ? 'En espera…' : 'Sin pasos registrados'}
                    </div>
                  ) : (
                    <div className="max-h-[210px] space-y-1.5 overflow-y-auto pr-0.5">
                      {stagePasos.map((paso) => {
                        const e = paso.estado.toUpperCase()
                        const isRunning = e === 'EJECUTANDO' || e === 'EN_PROCESO'
                        const isOk = e === 'OK' || e === 'COMPLETADO'
                        const isErr = e === 'ERROR' || e === 'FALLIDO'
                        const label = shortStepLabel(paso.nombre_paso)
                        const isSelected = selectedStepFilter === label
                        const dur = computeElapsedSeconds(paso.fecha_inicio, paso.fecha_fin)

                        return (
                          <button
                            key={paso.id_paso}
                            type="button"
                            onClick={() => onSelectStepFilter(isSelected ? null : label)}
                            title={`${paso.nombre_paso} · Clic para filtrar la consola SSE`}
                            className={cn(
                              'flex w-full items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left text-[11px] transition-colors',
                              isSelected
                                ? 'border-primary bg-primary/10 ring-1 ring-primary/40'
                                : 'bg-background/80 hover:bg-muted/60',
                              isErr && !isSelected && 'border-rose-500/40',
                              isRunning && !isSelected && 'border-sky-500/40',
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-1.5">
                              {isRunning ? (
                                <Loader2 className="size-3 shrink-0 animate-spin text-sky-500" />
                              ) : isOk ? (
                                <CheckCircle2 className="size-3 shrink-0 text-emerald-500" />
                              ) : isErr ? (
                                <AlertCircle className="size-3 shrink-0 text-rose-500" />
                              ) : (
                                <Clock className="size-3 shrink-0 text-muted-foreground" />
                              )}
                              <span className="truncate font-mono text-[11px] text-foreground">
                                {label}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10px] text-muted-foreground tabular-nums">
                              {(paso.filas_procesadas ?? 0) > 0 && (
                                <span className="text-emerald-600 dark:text-emerald-400">
                                  {formatNumber(paso.filas_procesadas ?? 0)}
                                </span>
                              )}
                              {dur !== null && <span>{formatDuration(dur)}</span>}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
