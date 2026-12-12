import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, ArrowUpRight, BarChart3, ShieldAlert } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { apiRequest } from '@/shared/api/client'
import { API_ENDPOINTS } from '@/shared/api/endpoints'
import { asArray, asRecord } from '@/shared/api/normalize'
import { formatNumber } from '@/shared/lib/format'
import type { LogCargaItem } from '@/features/auditoria/types'
import { useBitacoraWindowQuery } from '@/features/auditoria/useBitacoraWindowQuery'
import type { CuarentenaResumen } from '@/features/dashboard/dashboardApi'
import {
  buildDailyEtlSeries,
  buildTopProblemTables,
  computeSuccessRateDelta,
  summarizeFreshness,
  type DailyEtlPoint,
  type FreshnessTableItem,
} from '@/features/dashboard/dashboardAnalytics'

interface DashboardAnalyticsSectionProps {
  cuarentena: CuarentenaResumen | undefined
}

async function fetchFrescura24h(): Promise<FreshnessTableItem[]> {
  const raw = asRecord(
    await apiRequest<unknown>(API_ENDPOINTS.health.frescuraTablas, {
      query: { ventana_horas: 24 },
    }),
  )
  return asArray<FreshnessTableItem>(raw.tablas)
}

function DailyEtlTrendChart({ points }: { points: DailyEtlPoint[] }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  const maxTotal = Math.max(1, ...points.map((p) => p.total))
  const width = 560
  const height = 210
  const padLeft = 34
  const padRight = 36
  const padTop = 18
  const padBottom = 30
  const plotW = width - padLeft - padRight
  const plotH = height - padTop - padBottom
  const slotW = plotW / Math.max(1, points.length)
  const barW = Math.min(28, Math.max(10, slotW * 0.56))

  const lineCoords = points
    .map((p, idx) => {
      if (p.successRatePct == null) return null
      const x = padLeft + idx * slotW + slotW / 2
      const y = padTop + plotH - (p.successRatePct / 100) * plotH
      return { x, y, pct: p.successRatePct, idx }
    })
    .filter((pt): pt is { x: number; y: number; pct: number; idx: number } => pt !== null)

  const linePath = lineCoords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ')

  const hovered = hoveredIdx != null ? points[hoveredIdx] : null

  return (
    <div className="space-y-2.5">
      <div className="relative overflow-hidden rounded-lg border bg-muted/15 p-2">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-52 w-full select-none"
          role="img"
          aria-label="Evolución diaria de cargas ETL y tasa de éxito"
        >
          {/* Guías horizontales */}
          {[0, 0.5, 1].map((ratio) => {
            const y = padTop + plotH - ratio * plotH
            const val = Math.round(maxTotal * ratio)
            const pctLabel = `${Math.round(ratio * 100)}%`
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="currentColor"
                  strokeOpacity={ratio === 0 ? 0.2 : 0.08}
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-muted-foreground font-mono text-[9px]"
                >
                  {val}
                </text>
                <text
                  x={width - padRight + 6}
                  y={y + 3}
                  textAnchor="start"
                  className="fill-sky-600/80 dark:fill-sky-400/80 font-mono text-[9px]"
                >
                  {pctLabel}
                </text>
              </g>
            )
          })}

          {/* Barras apiladas por día (OK + Errores) */}
          {points.map((p, idx) => {
            const cx = padLeft + idx * slotW + slotW / 2
            const x = cx - barW / 2
            const okH = (p.ok / maxTotal) * plotH
            const errH = (p.errores / maxTotal) * plotH
            const okY = padTop + plotH - okH
            const errY = okY - errH
            const isActive = hoveredIdx === idx

            return (
              <g
                key={p.dateKey}
                tabIndex={0}
                role="button"
                aria-label={`${p.label}: ${p.ok} OK, ${p.errores} errores${
                  p.successRatePct != null ? `, ${p.successRatePct}% éxito` : ''
                }`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx((prev) => (prev === idx ? null : prev))}
                onClick={() => setHoveredIdx((prev) => (prev === idx ? null : idx))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setHoveredIdx((prev) => (prev === idx ? null : idx))
                  }
                }}
                className="cursor-pointer outline-none"
              >
                <rect
                  x={padLeft + idx * slotW}
                  y={padTop}
                  width={slotW}
                  height={plotH}
                  fill="currentColor"
                  fillOpacity={isActive ? 0.08 : 0}
                  stroke={isActive ? 'currentColor' : 'none'}
                  strokeOpacity={isActive ? 0.25 : 0}
                  strokeDasharray={isActive ? '2 2' : undefined}
                />
                {p.ok > 0 && (
                  <rect
                    x={x}
                    y={okY}
                    width={barW}
                    height={Math.max(2, okH)}
                    rx={2}
                    className="fill-emerald-500/85 dark:fill-emerald-400/80"
                  />
                )}
                {p.errores > 0 && (
                  <rect
                    x={x}
                    y={errY}
                    width={barW}
                    height={Math.max(2, errH)}
                    rx={2}
                    className="fill-rose-500/90 dark:fill-rose-400/85"
                  />
                )}
                {/* Mostrar etiqueta de fecha evitando solape en ventana 14d */}
                {(points.length <= 7 || idx % 2 === 0 || idx === points.length - 1) && (
                  <text
                    x={cx}
                    y={height - 8}
                    textAnchor="middle"
                    className={`font-mono text-[9px] ${
                      isActive ? 'fill-foreground font-semibold' : 'fill-muted-foreground'
                    }`}
                  >
                    {p.label}
                  </text>
                )}
              </g>
            )
          })}

          {/* Curva de tasa de éxito (%) */}
          {lineCoords.length >= 2 && (
            <path
              d={linePath}
              fill="none"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stroke-sky-600 dark:stroke-sky-400"
            />
          )}
          {lineCoords.map((c) => (
            <circle
              key={c.idx}
              cx={c.x}
              cy={c.y}
              r={hoveredIdx === c.idx ? 4 : 2.75}
              className="fill-sky-600 stroke-background stroke-[1.5] dark:fill-sky-400"
            />
          ))}
        </svg>
      </div>

      {/* Barra de lectura interactiva + leyenda */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-emerald-500/85" />
            OK
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-rose-500/90" />
            Error / Timeout
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 rounded-full bg-sky-500" />
            Tasa éxito %
          </span>
        </div>

        <div className="metric-value font-mono text-[11px] text-muted-foreground">
          {hovered ? (
            <span className="text-foreground">
              {hovered.label}: {hovered.ok} OK · {hovered.errores} err
              {hovered.successRatePct != null ? ` (${hovered.successRatePct}%)` : ''} ·{' '}
              {formatNumber(hovered.filasInsertadas)} ins. / {formatNumber(hovered.filasRechazadas)} rech.
            </span>
          ) : (
            <span>Pasa el cursor o enfoca un día para ver el detalle</span>
          )}
        </div>
      </div>
    </div>
  )
}

const EMPTY_ITEMS: LogCargaItem[] = []

export function DashboardAnalyticsSection({ cuarentena }: DashboardAnalyticsSectionProps) {
  const [windowDays, setWindowDays] = useState<7 | 14>(7)

  const bitacoraQuery = useBitacoraWindowQuery(windowDays)

  const frescuraQuery = useQuery({
    queryKey: ['dashboard', 'frescura-24h'],
    queryFn: fetchFrescura24h,
    refetchInterval: 60_000,
    retry: 0,
  })

  const items = bitacoraQuery.data?.items ?? EMPTY_ITEMS
  const isTruncated = (bitacoraQuery.data?.total ?? 0) > items.length
  const dailySeries = useMemo(
    () => buildDailyEtlSeries(items, windowDays),
    [items, windowDays],
  )
  const successDelta = useMemo(() => computeSuccessRateDelta(dailySeries), [dailySeries])
  const topTables = useMemo(() => buildTopProblemTables(items, 5), [items])
  const freshness = useMemo(
    () => summarizeFreshness(frescuraQuery.data ?? []),
    [frescuraQuery.data],
  )

  const totals = useMemo(() => {
    const ok = dailySeries.reduce((s, p) => s + p.ok, 0)
    const err = dailySeries.reduce((s, p) => s + p.errores, 0)
    const ins = dailySeries.reduce((s, p) => s + p.filasInsertadas, 0)
    const rech = dailySeries.reduce((s, p) => s + p.filasRechazadas, 0)
    const evalTotal = ok + err
    const successPct = evalTotal > 0 ? (ok / evalTotal) * 100 : null
    const rejPct = ins + rech > 0 ? (rech / (ins + rech)) * 100 : 0
    return { ok, err, ins, rech, successPct, rejPct }
  }, [dailySeries])

  const quarantineTotal = cuarentena?.total ?? 0
  const pendPct = quarantineTotal > 0 ? Math.round(((cuarentena?.pendientes ?? 0) / quarantineTotal) * 100) : 0
  const resPct = quarantineTotal > 0 ? Math.round(((cuarentena?.resueltos ?? 0) / quarantineTotal) * 100) : 0
  const descPct = Math.max(0, 100 - pendPct - resPct)

  return (
    <section aria-label="Tendencias y KPIs ejecutivos" className="grid gap-6 lg:grid-cols-12">
      {/* Gráfico principal: Evolución diaria ETL + KPIs de ventana */}
      <Card className="lg:col-span-7">
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <BarChart3 className="size-4 text-muted-foreground" />
                Evolución diaria del Pipeline ETL
              </CardTitle>
              <CardDescription>
                Cargas exitosas vs. errores y tasa de éxito diaria ({windowDays} días)
              </CardDescription>
            </div>
            <div
              role="group"
              aria-label="Ventana de días para tendencia ETL"
              className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs"
            >
              {([7, 14] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={windowDays === d}
                  onClick={() => setWindowDays(d)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    windowDays === d
                      ? 'bg-background text-foreground shadow-2xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {d} días
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {bitacoraQuery.isError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                No se pudo cargar la bitácora ETL de los últimos {windowDays} días.
              </span>
              <button
                type="button"
                onClick={() => void bitacoraQuery.refetch()}
                className="font-medium underline underline-offset-2 hover:opacity-80"
              >
                Reintentar
              </button>
            </div>
          )}

          {isTruncated && (
            <div className="flex items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Muestra truncada: analizando las últimas {formatNumber(items.length)} de{' '}
                {formatNumber(bitacoraQuery.data?.total)} cargas de la ventana.
              </span>
            </div>
          )}

          {/* Mini KPIs ejecutivos de la ventana */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-lg border bg-muted/20 px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Tasa de éxito</p>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-1.5">
                <p
                  className={`metric-value font-mono text-lg font-semibold ${
                    totals.successPct == null
                      ? 'text-muted-foreground'
                      : totals.successPct >= 95
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : totals.successPct >= 80
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {totals.successPct != null ? `${totals.successPct.toFixed(1)}%` : '—'}
                </p>
                {successDelta != null && (
                  <span
                    className={`font-mono text-[11px] font-medium ${
                      successDelta > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : successDelta < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-muted-foreground'
                    }`}
                    title="Variación en puntos porcentuales (mitad reciente vs. mitad previa)"
                  >
                    Δ {successDelta > 0 ? '+' : ''}
                    {successDelta.toFixed(1)} pp
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-lg border bg-muted/20 px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Filas insertadas</p>
              <p className="metric-value mt-0.5 font-mono text-lg font-semibold">
                {formatNumber(totals.ins)}
              </p>
            </div>
            <div className="rounded-lg border bg-muted/20 px-3 py-2">
              <p className="text-[11px] text-muted-foreground">Tasa rechazo</p>
              <p
                className={`metric-value mt-0.5 font-mono text-lg font-semibold ${
                  totals.rejPct >= 5
                    ? 'text-rose-600 dark:text-rose-400'
                    : totals.rejPct > 0
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {totals.rejPct.toFixed(2)}%
              </p>
            </div>
          </div>

          {bitacoraQuery.isLoading ? (
            <Skeleton className="h-56 w-full rounded-lg" />
          ) : (
            <DailyEtlTrendChart points={dailySeries} />
          )}
        </CardContent>
      </Card>

      {/* Panel derecho: Ranking de rechazos por tabla + Frescura + Distribución Cuarentena */}
      <Card className="lg:col-span-5">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldAlert className="size-4 text-muted-foreground" />
                Rechazos por tabla y Cuarentena
              </CardTitle>
              <CardDescription>
                Tablas con mayor impacto en los últimos {windowDays} días
              </CardDescription>
            </div>
            <Link
              to="/cuarentena"
              className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-foreground hover:underline"
            >
              Resolver
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Top tablas con rechazos/cuarentena */}
          {bitacoraQuery.isLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-7 w-full rounded-md" />
              ))}
            </div>
          ) : topTables.length === 0 ? (
            <div className="rounded-lg border border-dashed bg-muted/15 px-3.5 py-6 text-center text-xs text-muted-foreground">
              Sin filas rechazadas ni cargas con error en los últimos {windowDays} días.
            </div>
          ) : (
            <div className="space-y-2.5">
              {topTables.map((row) => {
                const maxRej = Math.max(1, topTables[0].rechazadas)
                const barPct = row.rechazadas > 0 ? Math.max(6, Math.round((row.rechazadas / maxRej) * 100)) : 8
                return (
                  <div key={row.tabla} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <Link
                          to={`/cuarentena?tabla_filtro=${encodeURIComponent(row.tabla)}`}
                          className="inline-flex min-w-0 items-center gap-0.5 truncate font-mono text-foreground hover:text-sky-600 hover:underline dark:hover:text-sky-400"
                          title={`Ver cuarentena de ${row.tabla}`}
                        >
                          <span className="truncate">{row.corto}</span>
                          <ArrowUpRight className="size-3 shrink-0 opacity-60" aria-hidden="true" />
                        </Link>
                        <Link
                          to={`/analytics?tabla=${encodeURIComponent(row.tabla)}`}
                          className="shrink-0 rounded bg-muted px-1 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground"
                          title={`Analizar ${row.tabla} en Analytics BI`}
                        >
                          BI
                        </Link>
                      </div>
                      <span className="metric-value shrink-0 font-mono text-[11px] text-muted-foreground">
                        {formatNumber(row.rechazadas)} filas
                        {row.cargasError > 0 ? ` · ${row.cargasError} err` : ''}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-rose-500/80 dark:bg-rose-400/80"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Barra apilada de Cuarentena MDM */}
          <div className="space-y-2 rounded-lg border bg-muted/15 p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-foreground">Composición Cuarentena MDM</span>
              <span className="metric-value font-mono text-[11px] text-muted-foreground">
                {formatNumber(quarantineTotal)} total
              </span>
            </div>
            {quarantineTotal > 0 ? (
              <>
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                  {pendPct > 0 && (
                    <div
                      className="h-full bg-amber-500"
                      style={{ width: `${pendPct}%` }}
                      title={`Pendientes: ${pendPct}%`}
                    />
                  )}
                  {resPct > 0 && (
                    <div
                      className="h-full bg-emerald-500"
                      style={{ width: `${resPct}%` }}
                      title={`Resueltos: ${resPct}%`}
                    />
                  )}
                  {descPct > 0 && (
                    <div
                      className="h-full bg-slate-400 dark:bg-slate-600"
                      style={{ width: `${descPct}%` }}
                      title={`Descartados: ${descPct}%`}
                    />
                  )}
                </div>
                <div className="flex flex-wrap justify-between gap-2 font-mono text-[11px] text-muted-foreground">
                  <span className="text-amber-600 dark:text-amber-400">
                    Pend. {formatNumber(cuarentena?.pendientes)} ({pendPct}%)
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    Res. {formatNumber(cuarentena?.resueltos)} ({resPct}%)
                  </span>
                  <span>Desc. {formatNumber(cuarentena?.descartados)} ({descPct}%)</span>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">Sin registros en MDM.Cuarentena.</p>
            )}
          </div>

          {/* Indicador compacto de frescura 24h */}
          {freshness.total > 0 && (
            <div className="flex items-center justify-between rounded-lg border bg-muted/15 px-3 py-2 text-xs">
              <span className="text-muted-foreground">Frescura de tablas (24h)</span>
              <span className="metric-value font-mono">
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  {freshness.ok}/{freshness.total} OK
                </span>
                {freshness.degradadas > 0 ? ` · ${freshness.degradadas} atras.` : ''}
                {freshness.error > 0 ? ` · ${freshness.error} err` : ''}
              </span>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  )
}
