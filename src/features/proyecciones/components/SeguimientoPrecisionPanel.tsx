import { useMemo, useState } from 'react'
import { Download, Search, ServerCog } from 'lucide-react'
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
import { formatKg } from '../proyeccionesUtils'
import {
  aggregateDesviosByDimension,
  buildDesviosCsv,
  formatBiasLabel,
  formatPct,
  formatSignedPct,
} from '../seguimientoUtils'
import type {
  DimensionDesvio,
  RespuestaPrecisionProyeccion,
  SeveridadDesvio,
} from '../types'
import { SeguimientoPrecisionChart } from './SeguimientoPrecisionChart'

interface SeguimientoPrecisionPanelProps {
  data: RespuestaPrecisionProyeccion | undefined
  isLoading: boolean
  isError: boolean
  error: unknown
  onRetry: () => void
}

const PAGE_SIZE = 10

function severityToTone(sev: SeveridadDesvio): 'ok' | 'warning' | 'error' | 'neutral' {
  switch (sev) {
    case 'ok':
      return 'ok'
    case 'warning':
      return 'warning'
    case 'critical':
      return 'error'
    default:
      return 'neutral'
  }
}

function severityLabel(sev: SeveridadDesvio): string {
  switch (sev) {
    case 'ok':
      return 'Preciso (≤10%)'
    case 'warning':
      return 'Atención (10–20%)'
    case 'critical':
      return 'Crítico (>20%)'
    default:
      return 'Sin referencia'
  }
}

export function SeguimientoPrecisionPanel({
  data,
  isLoading,
  isError,
  error,
  onRetry,
}: SeguimientoPrecisionPanelProps) {
  const [dimension, setDimension] = useState<DimensionDesvio>('valvula')
  const [severityFilter, setSeverityFilter] = useState<'all' | 'critical' | 'fuera_banda'>('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const endpointPending = isError && isEndpointNotImplementedError(error)

  const aggregated = useMemo(
    () => (data ? aggregateDesviosByDimension(data.unidades, dimension) : []),
    [data, dimension],
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return aggregated.filter((row) => {
      if (severityFilter === 'critical' && row.severidad !== 'critical') return false
      if (severityFilter === 'fuera_banda' && row.fuera_banda_count === 0) return false
      if (q && !row.clave.toLowerCase().includes(q) && !row.subtitulo.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [aggregated, search, severityFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage],
  )

  const handleExportCsv = () => {
    const csv = buildDesviosCsv(filtered)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `precision_sixweek_${dimension}_${data?.id_tiempo ?? 'corte'}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-72 rounded-xl" />
      </div>
    )
  }

  if (endpointPending) {
    return (
      <section className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <ServerCog className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground">
                  Comparativo Proyectado vs. Cosecha Real pendiente en backend
                </h2>
                <StatusBadge label="Ruta Etapa 2" tone="warning" />
              </div>
              <p className="text-xs text-muted-foreground max-w-2xl">
                El panel de precisión (WAPE, Sesgo, MAE, curva comparativa y ranking de desvíos por válvula/variedad) está listo en el frontend, pero el servidor aún no publica el endpoint{' '}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
                  GET {API_ENDPOINTS.proyecciones.precision}
                </code>
                .
              </p>
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Reintentar conexión
          </Button>
        </div>

        <details className="rounded-lg border border-border bg-card px-3.5 py-2.5 text-xs">
          <summary className="cursor-pointer font-medium text-foreground">
            Ver contrato esperado para conectar desde FastAPI (`Silver.Fact_Proyecciones` vs `Silver.Fact_Cosecha_SAP`)
          </summary>
          <pre className="mt-2 overflow-x-auto font-mono text-[11px] text-muted-foreground">
{`GET ${API_ENDPOINTS.proyecciones.precision}?id_tiempo=YYYYMMDD&fundo=&modulo=&variedad=&condicion=
{
  "id_tiempo": 20261116,
  "fecha_cutoff": "2026-11-16",
  "version_modelo": "sixweek-manual-ui-v1",
  "semanas": [{ "semana": 1, "semana_label": "W1 (23/11)", "fecha_semana": "2026-11-23",
                "kg_proyectados": 12400, "kg_pesimista": 11780, "kg_optimista": 13020, "kg_real": 11950 }],
  "unidades": [{ "id_geografia": 101, "id_variedad": 5, "fundo": "ACP Norte", "modulo": "1",
                 "turno": "1", "valvula": "01", "variedad": "Biloxi", "condicion": "Suelo - Conv.",
                 "semana": 1, "kg_proyectados": 1200, "kg_pesimista": 1140, "kg_optimista": 1260, "kg_real": 980 }]
}`}
          </pre>
        </details>
      </section>
    )
  }

  if (isError) {
    return (
      <ApiErrorBanner
        error={error}
        title="No se pudo cargar el seguimiento de precisión Proyectado vs. Real"
        onRetry={onRetry}
      />
    )
  }

  if (!data || (data.semanas.length === 0 && data.unidades.length === 0)) {
    return (
      <section className="rounded-xl border border-border bg-card p-6 text-center space-y-1.5">
        <p className="text-sm font-medium text-foreground">
          Sin cosecha real registrada para contrastar este corte
        </p>
        <p className="text-xs text-muted-foreground">
          Publica una proyección oficial y espera el cierre de cosecha en SAP (`Silver.Fact_Cosecha_SAP`) para medir WAPE, sesgo y desvíos por válvula.
        </p>
      </section>
    )
  }

  const { resumen } = data

  return (
    <div className="space-y-4">
      {/* KPIs de precisión (Enfoque A) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Error ponderado (WAPE)</span>
            <StatusBadge
              label={severityLabel(resumen.estado_calibracion)}
              tone={severityToTone(resumen.estado_calibracion)}
            />
          </div>
          <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
            {formatPct(resumen.wape_pct)}
          </p>
          <p className="text-[11px] text-muted-foreground font-mono tabular-nums">
            MAPE promedio: {formatPct(resumen.mape_pct)}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">Sesgo (Bias)</span>
            <StatusBadge
              label={formatBiasLabel(resumen.direccion_sesgo)}
              tone={
                resumen.direccion_sesgo === 'equilibrado'
                  ? 'ok'
                  : resumen.direccion_sesgo === 'sin_datos'
                    ? 'neutral'
                    : 'warning'
              }
            />
          </div>
          <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
            {formatSignedPct(resumen.bias_pct)}
          </p>
          <p className="text-[11px] text-muted-foreground font-mono tabular-nums">
            {resumen.delta_kg >= 0 ? '+' : ''}
            {formatKg(resumen.delta_kg, 0)} kg vs. real
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Desviación media (MAE)</span>
          <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
            {resumen.mae_kg !== null ? `${formatKg(resumen.mae_kg, 0)} kg` : '—'}
          </p>
          <p className="text-[11px] text-muted-foreground font-mono tabular-nums">
            Real: {formatKg(resumen.total_real_kg, 0)} kg · Proy.: {formatKg(resumen.total_proyectado_kg, 0)} kg
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">Dentro de banda Pes–Opt</span>
          <p className="font-mono text-2xl font-semibold tabular-nums text-foreground">
            {formatPct(resumen.pct_dentro_banda)}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {resumen.unidades_fuera_banda > 0
              ? `${resumen.unidades_fuera_banda} de ${resumen.unidades_evaluadas} registros fuera de banda`
              : `${resumen.semanas_evaluadas} semanas contrastadas`}
          </p>
        </div>
      </div>

      {/* Gráfico semanal Proyectado vs Real */}
      {data.semanas.length > 0 && <SeguimientoPrecisionChart semanas={data.semanas} />}

      {/* Ranking de mayores desvíos */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-foreground">
              Ranking de desvíos por unidad operativa
            </h3>
            <p className="text-xs text-muted-foreground">
              Ordenado por mayor error absoluto en kilogramos para priorizar calibración de matriz o revisión de campo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Agrupar desvíos por dimensión"
              className="inline-flex rounded-md border border-border bg-muted/40 p-0.5 text-xs"
            >
              {(
                [
                  ['valvula', 'Válvula'],
                  ['variedad', 'Variedad'],
                  ['fundo', 'Fundo'],
                  ['modulo', 'Módulo'],
                ] as const
              ).map(([dim, label]) => (
                <button
                  key={dim}
                  type="button"
                  aria-pressed={dimension === dim}
                  onClick={() => {
                    setDimension(dim)
                    setPage(1)
                  }}
                  className={cn(
                    'rounded-sm px-2.5 py-1 font-medium transition-colors',
                    dimension === dim
                      ? 'bg-background text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
            >
              <Download className="size-3.5" />
              Exportar CSV
            </Button>
          </div>
        </div>

        {/* Barra de búsqueda y filtros de severidad */}
        <div className="flex flex-col gap-2 border-b border-border bg-muted/20 px-5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-xs flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              placeholder="Buscar fundo, válvula o variedad..."
              aria-label="Buscar en ranking de desvíos"
              className="h-8 pl-8 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                ['all', `Todos (${aggregated.length})`],
                [
                  'critical',
                  `Críticos >20% (${aggregated.filter((r) => r.severidad === 'critical').length})`,
                ],
                [
                  'fuera_banda',
                  `Fuera de banda (${aggregated.filter((r) => r.fuera_banda_count > 0).length})`,
                ],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={severityFilter === key}
                onClick={() => {
                  setSeverityFilter(key)
                  setPage(1)
                }}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors',
                  severityFilter === key
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Tabla */}
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Unidad / Grupo</TableHead>
                <TableHead className="text-right">Proyectado</TableHead>
                <TableHead className="text-right">Real (SAP)</TableHead>
                <TableHead className="text-right">Error (kg)</TableHead>
                <TableHead className="text-right">WAPE</TableHead>
                <TableHead className="text-right">Sesgo</TableHead>
                <TableHead className="text-right">Severidad</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginated.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-xs text-muted-foreground">
                    No hay desvíos que coincidan con el filtro aplicado.
                  </TableCell>
                </TableRow>
              ) : (
                paginated.map((row) => (
                  <TableRow key={row.clave}>
                    <TableCell>
                      <div className="font-medium text-foreground">{row.clave}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {row.subtitulo} · {row.registros} sem.
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatKg(row.kg_proyectados, 0)} kg
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums font-semibold">
                      {formatKg(row.kg_real, 0)} kg
                    </TableCell>
                    <TableCell
                      className={cn(
                        'text-right font-mono tabular-nums font-medium',
                        row.severidad === 'critical'
                          ? 'text-destructive'
                          : row.severidad === 'warning'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400',
                      )}
                    >
                      {row.delta_kg >= 0 ? '+' : ''}
                      {formatKg(row.delta_kg, 0)} kg
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatPct(row.wape_pct)}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums text-muted-foreground">
                      {formatSignedPct(row.bias_pct)}
                    </TableCell>
                    <TableCell className="text-right">
                      <StatusBadge
                        label={severityLabel(row.severidad)}
                        tone={severityToTone(row.severidad)}
                      />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Paginación */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-5 py-2.5 text-xs text-muted-foreground">
            <span>
              Mostrando {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filtered.length)} de {filtered.length} grupos
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
              >
                Anterior
              </Button>
              <span className="px-2 font-mono">
                {safePage}/{totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
              >
                Siguiente
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
