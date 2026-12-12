import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Filter, RefreshCw, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiErrorBanner } from '@/shared/components/ApiErrorBanner'
import { notifyApiError } from '@/shared/lib/format'
import { extractUniqueVarieties } from '@/features/analytics/analyticsUtils'
import {
  fetchEvaluacionDetalle,
  fetchEvaluacionesResumen,
} from '@/features/evaluaciones/evaluacionesApi'
import {
  formatEntero,
  formatFechaHumana,
  formatHoraActualizacion,
} from '@/features/evaluaciones/formatters'
import {
  EVALUACIONES_QUERY_KEYS,
  useEvaluacionDetalle,
  useEvaluacionesResumen,
} from '@/features/evaluaciones/useEvaluacionesQueries'
import { AvanceCampoCalendar } from '@/features/evaluaciones/components/AvanceCampoCalendar'
import { EvaluacionesSidebarRail } from '@/features/evaluaciones/components/EvaluacionesSidebarRail'
import { IndicadoresEvaluacionPanel } from '@/features/evaluaciones/components/IndicadoresEvaluacionPanel'
import { PreparacionSixWeekView } from '@/features/evaluaciones/components/PreparacionSixWeekView'
import type { ClaveEvaluacion, VistaEvaluaciones } from '@/features/evaluaciones/types'

function EvaluacionesSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-busy="true" aria-label="Cargando evaluaciones">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  )
}

export function EvaluacionesPage() {
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [activeView, setActiveView] = useState<VistaEvaluaciones>('pesos')
  const [variedadFilter, setVariedadFilter] = useState<string | null>(null)
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [daysWindow, setDaysWindow] = useState<number>(14)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const moduloParam = searchParams.get('modulo')
  const parsedModulo = moduloParam ? Number.parseInt(moduloParam, 10) : NaN
  const moduloFilter = Number.isFinite(parsedModulo) && parsedModulo > 0 ? parsedModulo : null

  function setModuloFilter(next: number | null) {
    setSearchParams(
      (prev) => {
        const nextParams = new URLSearchParams(prev)
        if (next == null) {
          nextParams.delete('modulo')
        } else {
          nextParams.set('modulo', String(next))
        }
        return nextParams
      },
      { replace: true },
    )
  }

  const resumenQuery = useEvaluacionesResumen()
  const isPrepView = activeView === 'proyeccion'
  const activeEvalKey: ClaveEvaluacion = isPrepView ? 'pesos' : activeView

  const detalleQuery = useEvaluacionDetalle(
    activeEvalKey,
    daysWindow,
    moduloFilter,
    !isPrepView,
  )

  async function handleRefreshLive() {
    setIsRefreshing(true)
    try {
      const freshResumen = await fetchEvaluacionesResumen(true)
      queryClient.setQueryData(EVALUACIONES_QUERY_KEYS.resumen(), freshResumen)
      if (!isPrepView) {
        const freshDetalle = await fetchEvaluacionDetalle({
          clave: activeEvalKey,
          dias: daysWindow,
          modulo: moduloFilter,
          refrescar: true,
        })
        queryClient.setQueryData(
          EVALUACIONES_QUERY_KEYS.detalle(activeEvalKey, daysWindow, moduloFilter),
          freshDetalle,
        )
      }
      void queryClient.invalidateQueries({ queryKey: EVALUACIONES_QUERY_KEYS.all })
      toast.success('Evaluaciones actualizadas desde SQL Server')
    } catch (err) {
      notifyApiError(err, 'No se pudieron actualizar las evaluaciones')
    } finally {
      setIsRefreshing(false)
    }
  }

  const resumen = resumenQuery.data
  const detalle = detalleQuery.data
  const totalModulos = resumen?.total_modulos_censo ?? 14
  const preparacionAll = useMemo(() => resumen?.preparacion ?? [], [resumen?.preparacion])

  const variedades = useMemo(
    () => extractUniqueVarieties(preparacionAll),
    [preparacionAll],
  )

  const modulosParaSelect = useMemo(() => {
    if (!variedadFilter) return preparacionAll
    return preparacionAll.filter(
      (m) => m.variedades.includes(variedadFilter) || m.modulo === moduloFilter,
    )
  }, [preparacionAll, variedadFilter, moduloFilter])

  const pendientesCount = useMemo(
    () =>
      preparacionAll.filter((m) => {
        if (variedadFilter && !m.variedades.includes(variedadFilter)) return false
        return !(m.plantas_censo > 0 && m.tiene_conteo && m.tiene_pesos && m.tiene_peladas)
      }).length,
    [preparacionAll, variedadFilter],
  )

  const filteredPreparacion = useMemo(() => {
    return preparacionAll.filter((m) => {
      if (variedadFilter && !m.variedades.includes(variedadFilter)) return false
      if (
        soloPendientes &&
        m.plantas_censo > 0 &&
        m.tiene_conteo &&
        m.tiene_pesos &&
        m.tiene_peladas
      ) {
        return false
      }
      return true
    })
  }, [preparacionAll, variedadFilter, soloPendientes])

  const hasFilters = moduloFilter != null || variedadFilter != null || soloPendientes

  function handleToggleSoloPendientes() {
    const next = !soloPendientes
    setSoloPendientes(next)
    if (next && !isPrepView) {
      setActiveView('proyeccion')
    }
  }

  function handleClearFilters() {
    setModuloFilter(null)
    setVariedadFilter(null)
    setSoloPendientes(false)
  }

  return (
    <div className="space-y-5">
      {/* Cabecera operativa limpia */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight">Evaluaciones de Campo</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              Datos en vivo · Campaña 25/26
            </span>
          </div>
          <p className="text-xs text-muted-foreground sm:text-sm">
            Avance diario por módulo, cobertura operativa e indicadores esenciales para proyecciones.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5">
            <Filter className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <label htmlFor="eval-modulo-select" className="text-xs text-muted-foreground">
              Módulo
            </label>
            <select
              id="eval-modulo-select"
              value={moduloFilter == null ? 'ALL' : String(moduloFilter)}
              onChange={(e) =>
                setModuloFilter(e.target.value === 'ALL' ? null : Number(e.target.value))
              }
              className="cursor-pointer bg-transparent text-xs font-medium text-foreground focus:outline-none"
            >
              <option value="ALL" className="bg-popover text-popover-foreground">
                Todos ({totalModulos} módulos)
              </option>
              {modulosParaSelect.map((m) => (
                <option
                  key={m.modulo}
                  value={String(m.modulo)}
                  className="bg-popover text-popover-foreground"
                >
                  Módulo {m.modulo}
                  {m.variedades[0] ? ` — ${m.variedades[0]}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 rounded-lg border bg-card px-3 py-1.5">
            <label htmlFor="eval-variedad-select" className="text-xs text-muted-foreground">
              Variedad
            </label>
            <select
              id="eval-variedad-select"
              aria-label="Filtrar por variedad"
              value={variedadFilter ?? 'ALL'}
              onChange={(e) =>
                setVariedadFilter(e.target.value === 'ALL' ? null : e.target.value)
              }
              className="cursor-pointer bg-transparent text-xs font-medium text-foreground focus:outline-none"
            >
              <option value="ALL" className="bg-popover text-popover-foreground">
                Todas ({variedades.length})
              </option>
              {variedades.map((v) => (
                <option
                  key={v}
                  value={v}
                  className="bg-popover text-popover-foreground"
                >
                  {v}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            aria-pressed={soloPendientes}
            onClick={handleToggleSoloPendientes}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
              soloPendientes
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'bg-card text-muted-foreground hover:text-foreground'
            }`}
          >
            <AlertCircle className="size-3.5" aria-hidden="true" />
            <span>Solo pendientes</span>
            <span className="metric-value rounded bg-muted/60 px-1 py-0.2 font-mono text-[11px]">
              {pendientesCount}
            </span>
          </button>

          {hasFilters && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClearFilters}
              className="h-8 gap-1 text-xs"
            >
              <X className="size-3.5" aria-hidden="true" />
              Limpiar
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleRefreshLive()}
            disabled={isRefreshing}
            className="h-8 gap-1.5 text-xs"
          >
            <RefreshCw
              className={`size-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>
              {isRefreshing
                ? 'Actualizando…'
                : resumen
                  ? `Actualizar (${formatHoraActualizacion(resumen.actualizado_en)})`
                  : 'Actualizar'}
            </span>
          </Button>
        </div>
      </div>

      {resumenQuery.isError && (
        <ApiErrorBanner
          error={resumenQuery.error}
          onRetry={() => void resumenQuery.refetch()}
        />
      )}

      {resumenQuery.isLoading || !resumen ? (
        <EvaluacionesSkeleton />
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[232px_minmax(0,1fr)]">
          <EvaluacionesSidebarRail
            evaluaciones={resumen.evaluaciones}
            preparacion={resumen.preparacion}
            totalModulos={totalModulos}
            activeView={activeView}
            onSelectView={setActiveView}
          />

          <div className="min-w-0 space-y-5">
            {isPrepView ? (
              <PreparacionSixWeekView
                preparacion={filteredPreparacion}
                moduloFilter={moduloFilter}
              />
            ) : detalleQuery.isError ? (
              <ApiErrorBanner
                error={detalleQuery.error}
                onRetry={() => void detalleQuery.refetch()}
              />
            ) : detalleQuery.isLoading || !detalle ? (
              <EvaluacionesSkeleton />
            ) : (
              <>
                {/* Cabecera de la evaluación activa + 3 KPIs esenciales */}
                <section className="space-y-4">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {detalle.evaluacion.badge}
                      </span>
                      <h2 className="mt-1 text-lg font-semibold tracking-tight sm:text-xl">
                        {detalle.evaluacion.nombre}
                      </h2>
                      <p className="text-xs text-muted-foreground sm:text-sm">
                        {detalle.evaluacion.subtitulo}
                      </p>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Última lectura en campo:{' '}
                      <strong className="text-foreground">
                        {formatFechaHumana(detalle.evaluacion.fecha_max)}
                      </strong>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    {(() => {
                      const pctCov =
                        detalle.total_modulos_censo > 0
                          ? Math.round(
                              (detalle.evaluacion.modulos_cubiertos / detalle.total_modulos_censo) *
                                100,
                            )
                          : 0
                      const covOk = pctCov >= 90
                      return (
                        <Card>
                          <CardContent className="space-y-2 pt-5">
                            <div className="flex items-center justify-between text-xs text-muted-foreground">
                              <span>Cobertura de la evaluación</span>
                              <span
                                className={`metric-value font-semibold ${
                                  covOk
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {pctCov}%
                              </span>
                            </div>
                            <div className="metric-value text-2xl font-bold">
                              {detalle.evaluacion.modulos_cubiertos} de {detalle.total_modulos_censo}{' '}
                              módulos
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                              <div
                                className={`h-full rounded-full ${
                                  covOk
                                    ? 'bg-emerald-600 dark:bg-emerald-500'
                                    : 'bg-amber-500'
                                }`}
                                style={{ width: `${pctCov}%` }}
                              />
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {detalle.modulos_sin_evaluacion.length === 0
                                ? 'Todos los módulos del censo evaluados'
                                : `Sin evaluación: Módulo ${detalle.modulos_sin_evaluacion.join(', ')}`}
                            </p>
                          </CardContent>
                        </Card>
                      )
                    })()}

                    <Card>
                      <CardContent className="space-y-1.5 pt-5">
                        <p className="text-xs text-muted-foreground">
                          Actividad en últimos {detalle.dias_ventana} días evaluados
                        </p>
                        <div className="metric-value text-2xl font-bold">
                          {detalle.modulos_activos_ventana}{' '}
                          {detalle.modulos_activos_ventana === 1
                            ? 'módulo activo'
                            : 'módulos activos'}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {formatEntero(detalle.volumen_ventana)} {detalle.evaluacion.unidad}{' '}
                          levantadas en el período
                        </p>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardContent className="space-y-1.5 pt-5">
                        <p className="text-xs text-muted-foreground">
                          {detalle.indicador_destacado.etiqueta}
                        </p>
                        <div className="metric-value text-2xl font-bold">
                          {detalle.indicador_destacado.valor}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {detalle.indicador_destacado.detalle}
                        </p>
                      </CardContent>
                    </Card>
                  </div>
                </section>

                {/* Calendario visual Módulo × Día + tabla desplegable */}
                <AvanceCampoCalendar
                  evaluacion={detalle.evaluacion}
                  fechas={detalle.fechas_calendario}
                  celdas={detalle.celdas_calendario}
                  cobertura={detalle.cobertura_modulos}
                  daysWindow={daysWindow}
                  onChangeDaysWindow={setDaysWindow}
                />

                {/* Indicadores propios de la evaluación seleccionada */}
                <IndicadoresEvaluacionPanel
                  clave={activeEvalKey}
                  indicadores={detalle.indicadores}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
