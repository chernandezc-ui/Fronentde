import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Search,
  ServerCog,
  ShieldAlert,
  XCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { API_ENDPOINTS, isEndpointNotImplementedError } from '@/shared/api/endpoints'
import { ApiErrorBanner } from '@/shared/components/ApiErrorBanner'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { formatDateTime } from '@/shared/lib/format'
import {
  buildIncidenciasCoberturaCsv,
  getCategoriaSixWeekLabel,
  getTipoCoberturaLabel,
  type RegistroCuarentenaSixWeek,
} from '../seguimientoUtils'
import type {
  CategoriaInsumoSixWeek,
  IntegridadProyeccion,
  KpisProyeccion,
  RespuestaIncidenciasDatosProyeccion,
  TipoIncidenciaCobertura,
} from '../types'

interface SeguimientoDatosPanelProps {
  integridad: IntegridadProyeccion | undefined
  isLoadingIntegridad: boolean
  activeRunKpis: KpisProyeccion | undefined
  cuarentenaData:
    | {
        totalCuarentenaPendiente: number
        muestraAnalizada: number
        registrosSixWeek: RegistroCuarentenaSixWeek[]
      }
    | undefined
  isLoadingCuarentena: boolean
  isErrorCuarentena: boolean
  errorCuarentena: unknown
  onRetryCuarentena: () => void
  incidenciasData: RespuestaIncidenciasDatosProyeccion | undefined
  isLoadingIncidencias: boolean
  isErrorIncidencias: boolean
  errorIncidencias: unknown
  onRetryIncidencias: () => void
}

const PAGE_SIZE = 8

const CATEGORIAS_ORDEN: readonly CategoriaInsumoSixWeek[] = [
  'conteo',
  'censo',
  'pesos',
  'cosecha',
  'catalogo',
]

function impactoToTone(impacto: 'alto' | 'medio' | 'bajo'): 'error' | 'warning' | 'neutral' {
  if (impacto === 'alto') return 'error'
  if (impacto === 'medio') return 'warning'
  return 'neutral'
}

export function SeguimientoDatosPanel({
  integridad,
  isLoadingIntegridad,
  activeRunKpis,
  cuarentenaData,
  isLoadingCuarentena,
  isErrorCuarentena,
  errorCuarentena,
  onRetryCuarentena,
  incidenciasData,
  isLoadingIncidencias,
  isErrorIncidencias,
  errorIncidencias,
  onRetryIncidencias,
}: SeguimientoDatosPanelProps) {
  const [categoriaFiltro, setCategoriaFiltro] = useState<'all' | CategoriaInsumoSixWeek>('all')
  const [cuarentenaPage, setCuarentenaPage] = useState(1)

  const [tipoCoberturaFiltro, setTipoCoberturaFiltro] = useState<'all' | TipoIncidenciaCobertura>(
    'all',
  )
  const [coberturaSearch, setCoberturaSearch] = useState('')
  const [coberturaPage, setCoberturaPage] = useState(1)

  const incidenciasEndpointPending =
    isErrorIncidencias && isEndpointNotImplementedError(errorIncidencias)

  const fuentes = useMemo(
    () => [
      {
        key: 'conteo',
        label: 'Conteo fenológico',
        ok: integridad?.conteo ?? false,
        tabla: 'Silver.Fact_Conteo_Fenologico',
      },
      {
        key: 'peladas',
        label: 'Censo de plantas',
        ok: integridad?.peladas ?? false,
        tabla: 'Silver.Fact_Censo_Plantas',
      },
      {
        key: 'pesos',
        label: 'Evaluación de pesos',
        ok: integridad?.pesos ?? false,
        tabla: 'Silver.Fact_Evaluacion_Pesos',
      },
    ],
    [integridad],
  )

  const registrosSixWeek = useMemo(
    () => cuarentenaData?.registrosSixWeek ?? [],
    [cuarentenaData],
  )

  const conteosPorCategoria = useMemo(() => {
    const counts: Record<CategoriaInsumoSixWeek, number> = {
      conteo: 0,
      censo: 0,
      pesos: 0,
      cosecha: 0,
      catalogo: 0,
    }
    for (const r of registrosSixWeek) {
      counts[r.categoria] += 1
    }
    return counts
  }, [registrosSixWeek])

  const cuarentenaFiltrada = useMemo(() => {
    if (categoriaFiltro === 'all') return registrosSixWeek
    return registrosSixWeek.filter((r) => r.categoria === categoriaFiltro)
  }, [categoriaFiltro, registrosSixWeek])

  const cuarentenaTotalPages = Math.max(1, Math.ceil(cuarentenaFiltrada.length / PAGE_SIZE))
  const safeCuarentenaPage = Math.min(cuarentenaPage, cuarentenaTotalPages)
  const cuarentenaPaginada = useMemo(
    () =>
      cuarentenaFiltrada.slice(
        (safeCuarentenaPage - 1) * PAGE_SIZE,
        safeCuarentenaPage * PAGE_SIZE,
      ),
    [cuarentenaFiltrada, safeCuarentenaPage],
  )

  const unidadesSinCobertura = useMemo(
    () => incidenciasData?.unidades_sin_cobertura ?? [],
    [incidenciasData],
  )

  const coberturaFiltrada = useMemo(() => {
    const q = coberturaSearch.trim().toLowerCase()
    return unidadesSinCobertura.filter((row) => {
      if (tipoCoberturaFiltro !== 'all' && row.tipo !== tipoCoberturaFiltro) return false
      if (
        q &&
        !`${row.fundo} ${row.modulo} ${row.valvula} ${row.variedad} ${row.detalle}`
          .toLowerCase()
          .includes(q)
      ) {
        return false
      }
      return true
    })
  }, [coberturaSearch, tipoCoberturaFiltro, unidadesSinCobertura])

  const coberturaTotalPages = Math.max(1, Math.ceil(coberturaFiltrada.length / PAGE_SIZE))
  const safeCoberturaPage = Math.min(coberturaPage, coberturaTotalPages)
  const coberturaPaginada = useMemo(
    () =>
      coberturaFiltrada.slice(
        (safeCoberturaPage - 1) * PAGE_SIZE,
        safeCoberturaPage * PAGE_SIZE,
      ),
    [coberturaFiltrada, safeCoberturaPage],
  )

  const cubiertas =
    incidenciasData?.unidades_cubiertas ?? activeRunKpis?.unidades_cubiertas ?? null
  const totales = incidenciasData?.unidades_totales ?? activeRunKpis?.unidades_totales ?? null
  const sinCensoCount =
    cubiertas !== null && totales !== null && totales > 0 ? Math.max(0, totales - cubiertas) : null

  const handleExportCoberturaCsv = () => {
    const csv = buildIncidenciasCoberturaCsv(coberturaFiltrada)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `incidencias_cobertura_sixweek_${incidenciasData?.id_tiempo ?? 'corte'}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      {/* Bloque 1: Semáforo en vivo de las 3 fuentes + cobertura de censo */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Integridad de fuentes del corte (en vivo)
            </h3>
            <p className="text-xs text-muted-foreground">
              Verifica si las 3 tablas fuente del cálculo Six-Week tienen registros disponibles para el alcance filtrado.
            </p>
          </div>
          {cubiertas !== null && totales !== null && totales > 0 && (
            <StatusBadge
              label={
                sinCensoCount && sinCensoCount > 0
                  ? `Cobertura censo: ${cubiertas}/${totales} (${sinCensoCount} con fallback)`
                  : `Cobertura censo: ${cubiertas}/${totales} (100%)`
              }
              tone={sinCensoCount && sinCensoCount > 0 ? 'warning' : 'ok'}
            />
          )}
        </div>

        {isLoadingIntegridad ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 rounded-lg" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {fuentes.map((f) => (
              <div
                key={f.key}
                className={cn(
                  'flex items-start justify-between gap-2 rounded-lg border p-3.5',
                  f.ok
                    ? 'border-emerald-500/25 bg-emerald-500/5'
                    : 'border-destructive/30 bg-destructive/5',
                )}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    {f.ok ? (
                      <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <XCircle className="size-3.5 shrink-0 text-destructive" />
                    )}
                    <span className="truncate">{f.label}</span>
                  </div>
                  <p className="truncate font-mono text-[10.5px] text-muted-foreground">{f.tabla}</p>
                </div>
                <StatusBadge label={f.ok ? 'Disponible' : 'Faltante'} tone={f.ok ? 'ok' : 'error'} />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bloque 2: Cuarentena MDM que impacta Six-Week (en vivo hoy) */}
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldAlert className="size-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-sm font-semibold text-foreground">
                Registros en Cuarentena MDM que afectan proyecciones (en vivo)
              </h3>
              {!isLoadingCuarentena && !isErrorCuarentena && (
                <StatusBadge
                  label={`${registrosSixWeek.length} pendientes`}
                  tone={registrosSixWeek.length > 0 ? 'warning' : 'ok'}
                />
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Filtra la cola de Cuarentena por tablas fuente Six-Week (conteo, censo, pesos, cosecha y catálogos) que pueden sesgar o excluir unidades.
            </p>
          </div>

          <Link
            to="/cuarentena?estado=PENDIENTE"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            Ir a Cuarentena MDM
            <ExternalLink className="size-3.5" />
          </Link>
        </div>

        {isLoadingCuarentena ? (
          <div className="p-5 space-y-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : isErrorCuarentena ? (
          <div className="p-4">
            <ApiErrorBanner
              error={errorCuarentena}
              title="No se pudo consultar la Cuarentena MDM para Six-Week"
              onRetry={onRetryCuarentena}
            />
          </div>
        ) : (
          <>
            {/* Filtros por categoría */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-muted/20 px-5 py-2.5 text-xs">
              <button
                type="button"
                aria-pressed={categoriaFiltro === 'all'}
                onClick={() => {
                  setCategoriaFiltro('all')
                  setCuarentenaPage(1)
                }}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors',
                  categoriaFiltro === 'all'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                Todas ({registrosSixWeek.length})
              </button>
              {CATEGORIAS_ORDEN.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  aria-pressed={categoriaFiltro === cat}
                  onClick={() => {
                    setCategoriaFiltro(cat)
                    setCuarentenaPage(1)
                  }}
                  className={cn(
                    'rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors',
                    categoriaFiltro === cat
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:text-foreground',
                  )}
                >
                  {getCategoriaSixWeekLabel(cat)} ({conteosPorCategoria[cat]})
                </button>
              ))}
            </div>

            {cuarentenaFiltrada.length === 0 ? (
              <div className="px-5 py-7 text-center text-xs text-muted-foreground">
                No hay registros pendientes en Cuarentena MDM que afecten las tablas fuente de proyecciones para este filtro.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Insumo</TableHead>
                        <TableHead>Tabla / Columna</TableHead>
                        <TableHead>Valor rechazado</TableHead>
                        <TableHead>Motivo</TableHead>
                        <TableHead className="text-right">Acción</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {cuarentenaPaginada.map((reg) => (
                        <TableRow key={`${reg.tabla_origen}-${reg.id_registro}`}>
                          <TableCell>
                            <StatusBadge
                              label={getCategoriaSixWeekLabel(reg.categoria)}
                              tone="warning"
                            />
                          </TableCell>
                          <TableCell>
                            <div className="font-mono text-xs text-foreground">
                              {reg.tabla_origen}
                            </div>
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {reg.columna_origen}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs font-medium text-foreground">
                            {reg.valor_raw || '—'}
                          </TableCell>
                          <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                            {reg.motivo || 'Sin motivo especificado'}
                          </TableCell>
                          <TableCell className="text-right">
                            <Link
                              to={`/cuarentena?estado=PENDIENTE&tabla=${encodeURIComponent(reg.tabla_origen)}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                            >
                              Resolver
                              <ExternalLink className="size-3" />
                            </Link>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>

                {cuarentenaTotalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-border px-5 py-2.5 text-xs text-muted-foreground">
                    <span>
                      Mostrando {(safeCuarentenaPage - 1) * PAGE_SIZE + 1}–
                      {Math.min(safeCuarentenaPage * PAGE_SIZE, cuarentenaFiltrada.length)} de{' '}
                      {cuarentenaFiltrada.length} registros
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setCuarentenaPage((p) => Math.max(1, p - 1))}
                        disabled={safeCuarentenaPage <= 1}
                      >
                        Anterior
                      </Button>
                      <span className="px-2 font-mono">
                        {safeCuarentenaPage}/{cuarentenaTotalPages}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setCuarentenaPage((p) => Math.min(cuarentenaTotalPages, p + 1))
                        }
                        disabled={safeCuarentenaPage >= cuarentenaTotalPages}
                      >
                        Siguiente
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </section>

      {/* Bloque 3: Cobertura granular faltante y errores de ejecución (Etapa 2) */}
      {isLoadingIncidencias ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : incidenciasEndpointPending ? (
        <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <ServerCog className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    Detalle granular de válvulas sin cobertura y log de ejecución pendiente en backend
                  </h3>
                  <StatusBadge label="Ruta Etapa 2" tone="warning" />
                </div>
                <p className="text-xs text-muted-foreground max-w-2xl">
                  La integridad de fuentes y la Cuarentena MDM ya se muestran en vivo arriba. Para listar válvula por válvula qué unidades cayeron en fallback y auditar errores de{' '}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
                    guardar_proyeccion
                  </code>
                  , habilita{' '}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
                    GET {API_ENDPOINTS.proyecciones.incidenciasDatos}
                  </code>
                  .
                </p>
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={onRetryIncidencias}>
              Reintentar conexión
            </Button>
          </div>
        </section>
      ) : isErrorIncidencias ? (
        <ApiErrorBanner
          error={errorIncidencias}
          title="No se pudo cargar el detalle de incidencias de cobertura y ejecución"
          onRetry={onRetryIncidencias}
        />
      ) : (
        <div className="space-y-4">
          {/* Unidades sin cobertura / fallback */}
          <section className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-col gap-3 border-b border-border px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    Unidades con datos faltantes o fallback histórico
                  </h3>
                  <StatusBadge
                    label={`${unidadesSinCobertura.length} incidencias`}
                    tone={unidadesSinCobertura.length > 0 ? 'warning' : 'ok'}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Válvulas/variedades del corte sin censo de plantas, sin pesos actuales o excluidas del cálculo.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportCoberturaCsv}
                disabled={coberturaFiltrada.length === 0}
              >
                <Download className="size-3.5" />
                Exportar CSV
              </Button>
            </div>

            <div className="flex flex-col gap-2 border-b border-border bg-muted/20 px-5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative max-w-xs flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={coberturaSearch}
                  onChange={(e) => {
                    setCoberturaSearch(e.target.value)
                    setCoberturaPage(1)
                  }}
                  placeholder="Filtrar por fundo, válvula o detalle..."
                  aria-label="Filtrar unidades sin cobertura"
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    ['all', 'Todos'],
                    ['sin_censo', 'Sin censo'],
                    ['sin_pesos', 'Sin pesos'],
                    ['fallback_historico', 'Fallback'],
                    ['sin_conteo', 'Sin conteo'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={tipoCoberturaFiltro === key}
                    onClick={() => {
                      setTipoCoberturaFiltro(key)
                      setCoberturaPage(1)
                    }}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors',
                      tipoCoberturaFiltro === key
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Unidad</TableHead>
                    <TableHead>Variedad</TableHead>
                    <TableHead>Tipo de incidencia</TableHead>
                    <TableHead>Detalle</TableHead>
                    <TableHead className="text-right">Impacto</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {coberturaPaginada.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={5}
                        className="py-7 text-center text-xs text-muted-foreground"
                      >
                        No se registran unidades con cobertura faltante para el filtro seleccionado.
                      </TableCell>
                    </TableRow>
                  ) : (
                    coberturaPaginada.map((row, idx) => (
                      <TableRow key={`${row.id_geografia ?? idx}-${row.valvula}-${row.tipo}`}>
                        <TableCell className="font-medium text-foreground">
                          {row.fundo} · M{row.modulo} · T{row.turno} · V{row.valvula}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {row.variedad}
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            label={getTipoCoberturaLabel(row.tipo)}
                            tone={impactoToTone(row.impacto)}
                          />
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {row.detalle}
                        </TableCell>
                        <TableCell className="text-right">
                          <StatusBadge
                            label={row.impacto.toUpperCase()}
                            tone={impactoToTone(row.impacto)}
                          />
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {coberturaTotalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border px-5 py-2.5 text-xs text-muted-foreground">
                <span>
                  Mostrando {(safeCoberturaPage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safeCoberturaPage * PAGE_SIZE, coberturaFiltrada.length)} de{' '}
                  {coberturaFiltrada.length} incidencias
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCoberturaPage((p) => Math.max(1, p - 1))}
                    disabled={safeCoberturaPage <= 1}
                  >
                    Anterior
                  </Button>
                  <span className="px-2 font-mono">
                    {safeCoberturaPage}/{coberturaTotalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCoberturaPage((p) => Math.min(coberturaTotalPages, p + 1))}
                    disabled={safeCoberturaPage >= coberturaTotalPages}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            )}
          </section>

          {/* Errores de ejecución / publicación */}
          <section className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-3.5">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-4 text-destructive" />
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    Historial de errores de cálculo y publicación
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Registra filas saltadas (ej. fechas ausentes en `Dim_Tiempo`) y transacciones revertidas al publicar.
                  </p>
                </div>
              </div>
              <StatusBadge
                label={`${incidenciasData?.errores_ejecucion.length ?? 0} eventos`}
                tone={(incidenciasData?.errores_ejecucion.length ?? 0) > 0 ? 'error' : 'ok'}
              />
            </div>

            {(incidenciasData?.errores_ejecucion.length ?? 0) === 0 ? (
              <div className="px-5 py-6 text-center text-xs text-muted-foreground">
                Sin errores ni reversiones registradas en las publicaciones de este corte.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha / Hora</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Mensaje</TableHead>
                      <TableHead className="text-right">Insertados / Saltados</TableHead>
                      <TableHead>Usuario</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {incidenciasData?.errores_ejecucion.map((ev) => (
                      <TableRow key={ev.id}>
                        <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                          {ev.fecha_hora ? formatDateTime(ev.fecha_hora) : '—'}
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            label={ev.estado}
                            tone={ev.estado === 'PARCIAL' ? 'warning' : 'error'}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="text-xs font-medium text-foreground">{ev.mensaje}</div>
                          {ev.detalle && (
                            <div className="font-mono text-[11px] text-muted-foreground">
                              {ev.detalle}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {ev.insertados} / <span className="text-destructive">{ev.saltados}</span>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {ev.usuario ?? '—'}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
