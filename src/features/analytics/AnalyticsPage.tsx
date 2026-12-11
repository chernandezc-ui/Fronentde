import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ECElementEvent, EChartsCoreOption } from 'echarts/core'
import {
  Activity,
  BarChart3,
  Filter,
  RefreshCw,
  ShieldAlert,
  Sprout,
  TrendingUp,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiErrorBanner } from '@/shared/components/ApiErrorBanner'
import { EChartBox } from '@/shared/components/EChartBox'
import { formatNumber } from '@/shared/lib/format'
import { fetchBitacora } from '@/features/auditoria/auditoriaApi'
import { fetchCuarentenaResumen } from '@/features/dashboard/dashboardApi'
import {
  buildDailyEtlSeries,
  buildTopProblemTables,
} from '@/features/dashboard/dashboardAnalytics'
import { useEvaluacionesResumen } from '@/features/evaluaciones/useEvaluacionesQueries'
import {
  countSixWeekInputs,
  extractUniqueVarieties,
  filterBitacoraByTable,
  filterModules,
  summarizeModules,
} from '@/features/analytics/analyticsUtils'

const EMPTY_LOGS: Awaited<ReturnType<typeof fetchBitacora>>['items'] = []
const EMPTY_MODULOS: NonNullable<ReturnType<typeof useEvaluacionesResumen>['data']>['preparacion'] = []

const BI_PALETTE = ['#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#64748b']

export function AnalyticsPage() {
  const queryClient = useQueryClient()
  const [windowDays, setWindowDays] = useState<7 | 14 | 30>(14)
  const [selectedModulo, setSelectedModulo] = useState<number | null>(null)
  const [selectedVariedad, setSelectedVariedad] = useState<string | null>(null)
  const [selectedTabla, setSelectedTabla] = useState<string | null>(null)

  const evaluacionesQuery = useEvaluacionesResumen()

  const bitacoraQuery = useQuery({
    queryKey: ['analytics', 'bitacora', windowDays],
    queryFn: () => {
      const d = new Date()
      d.setDate(d.getDate() - (windowDays - 1))
      d.setHours(0, 0, 0, 0)
      return fetchBitacora({ pagina: 1, tamano: 200, desde: d.toISOString() })
    },
    refetchInterval: 60_000,
  })

  const cuarentenaQuery = useQuery({
    queryKey: ['cuarentena', 'resumen'],
    queryFn: fetchCuarentenaResumen,
    refetchInterval: 30_000,
  })

  const allModulos = evaluacionesQuery.data?.preparacion ?? EMPTY_MODULOS
  const allLogs = bitacoraQuery.data?.items ?? EMPTY_LOGS

  const variedades = useMemo(() => extractUniqueVarieties(allModulos), [allModulos])
  const filteredModulos = useMemo(
    () => filterModules(allModulos, { modulo: selectedModulo, variedad: selectedVariedad }),
    [allModulos, selectedModulo, selectedVariedad],
  )
  const moduleSummary = useMemo(() => summarizeModules(filteredModulos), [filteredModulos])

  const filteredLogs = useMemo(
    () => filterBitacoraByTable(allLogs, selectedTabla),
    [allLogs, selectedTabla],
  )
  const dailySeries = useMemo(
    () => buildDailyEtlSeries(filteredLogs, windowDays),
    [filteredLogs, windowDays],
  )
  const topTables = useMemo(() => buildTopProblemTables(allLogs, 6), [allLogs])

  const etlSummary = useMemo(() => {
    const ok = dailySeries.reduce((s, p) => s + p.ok, 0)
    const err = dailySeries.reduce((s, p) => s + p.errores, 0)
    const ins = dailySeries.reduce((s, p) => s + p.filasInsertadas, 0)
    const rech = dailySeries.reduce((s, p) => s + p.filasRechazadas, 0)
    const evals = ok + err
    return {
      ok,
      err,
      ins,
      rech,
      successPct: evals > 0 ? (ok / evals) * 100 : null,
      rejPct: ins + rech > 0 ? (rech / (ins + rech)) * 100 : 0,
    }
  }, [dailySeries])

  const hasFilters = selectedModulo != null || selectedVariedad != null || selectedTabla != null

  function clearFilters() {
    setSelectedModulo(null)
    setSelectedVariedad(null)
    setSelectedTabla(null)
  }

  function handleRefresh() {
    void queryClient.invalidateQueries({ queryKey: ['analytics'] })
    void queryClient.invalidateQueries({ queryKey: ['evaluaciones'] })
    void queryClient.invalidateQueries({ queryKey: ['cuarentena', 'resumen'] })
    toast.success('Tablero BI actualizado')
  }

  // ── Opción 1: Cosecha (t) y Peso de Baya (g) por Módulo (Combo Bar + Line) ──
  const harvestOption = useMemo<EChartsCoreOption>(() => {
    const sorted = [...filteredModulos].sort((a, b) => a.modulo - b.modulo)
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
      toolbox: {
        right: 8,
        top: 0,
        feature: { saveAsImage: { title: 'Exportar PNG', name: 'acp_cosecha_peso_modulo' } },
      },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { left: 48, right: 48, top: 34, bottom: 38 },
      xAxis: {
        type: 'category',
        data: sorted.map((m) => `M${m.modulo}`),
        axisLabel: { fontSize: 11 },
      },
      yAxis: [
        { type: 'value', name: 'Ton', nameTextStyle: { fontSize: 10 }, splitLine: { lineStyle: { opacity: 0.15 } } },
        { type: 'value', name: 'Peso (g)', nameTextStyle: { fontSize: 10 }, splitLine: { show: false } },
      ],
      series: [
        {
          name: 'Cosecha (t)',
          type: 'bar',
          barMaxWidth: 26,
          itemStyle: { borderRadius: [4, 4, 0, 0], color: '#10b981' },
          data: sorted.map((m) => ({
            value: Number(m.cosecha_toneladas.toFixed(2)),
            modulo: m.modulo,
          })),
        },
        {
          name: 'Peso baya (g)',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 7,
          itemStyle: { color: '#0ea5e9' },
          lineStyle: { width: 2.5 },
          data: sorted.map((m) =>
            m.peso_promedio_g != null ? Number(m.peso_promedio_g.toFixed(2)) : null,
          ),
        },
      ],
    }
  }, [filteredModulos])

  // ── Opción 2: Evolución Diaria ETL (Stacked Bar + Line + DataZoom) ──
  const etlTrendOption = useMemo<EChartsCoreOption>(() => {
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      toolbox: {
        right: 8,
        top: 0,
        feature: { saveAsImage: { title: 'Exportar PNG', name: 'acp_evolucion_etl' } },
      },
      legend: { bottom: 26, textStyle: { fontSize: 11 } },
      grid: { left: 42, right: 46, top: 34, bottom: 68 },
      dataZoom: [
        { type: 'inside' },
        { type: 'slider', height: 16, bottom: 4 },
      ],
      xAxis: {
        type: 'category',
        data: dailySeries.map((p) => p.label),
        axisLabel: { fontSize: 11 },
      },
      yAxis: [
        { type: 'value', name: 'Cargas', nameTextStyle: { fontSize: 10 }, splitLine: { lineStyle: { opacity: 0.15 } } },
        { type: 'value', name: '% OK', min: 0, max: 100, nameTextStyle: { fontSize: 10 }, splitLine: { show: false } },
      ],
      series: [
        {
          name: 'Cargas OK',
          type: 'bar',
          stack: 'cargas',
          barMaxWidth: 22,
          itemStyle: { color: '#10b981' },
          data: dailySeries.map((p) => p.ok),
        },
        {
          name: 'Error / Timeout',
          type: 'bar',
          stack: 'cargas',
          barMaxWidth: 22,
          itemStyle: { borderRadius: [3, 3, 0, 0], color: '#f43f5e' },
          data: dailySeries.map((p) => p.errores),
        },
        {
          name: 'Tasa éxito %',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 6,
          itemStyle: { color: '#0ea5e9' },
          lineStyle: { width: 2 },
          data: dailySeries.map((p) => p.successRatePct),
        },
      ],
    }
  }, [dailySeries])

  // ── Opción 3: Preparación Six-Week por Módulo (Barras horizontales) ──
  const readinessOption = useMemo<EChartsCoreOption>(() => {
    const sorted = [...filteredModulos].sort(
      (a, b) => countSixWeekInputs(a) - countSixWeekInputs(b) || a.modulo - b.modulo,
    )
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      toolbox: {
        right: 8,
        top: 0,
        feature: { saveAsImage: { title: 'Exportar PNG', name: 'acp_cobertura_sixweek' } },
      },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { left: 52, right: 24, top: 28, bottom: 36 },
      xAxis: {
        type: 'value',
        max: 3,
        interval: 1,
        axisLabel: { formatter: '{value}/3', fontSize: 11 },
        splitLine: { lineStyle: { opacity: 0.15 } },
      },
      yAxis: {
        type: 'category',
        data: sorted.map((m) => `Mód. ${m.modulo}`),
        axisLabel: { fontSize: 11 },
      },
      series: [
        {
          name: 'Conteo',
          type: 'bar',
          stack: 'insumos',
          itemStyle: { color: '#0ea5e9' },
          data: sorted.map((m) => ({ value: m.tiene_conteo ? 1 : 0, modulo: m.modulo })),
        },
        {
          name: 'Peladas',
          type: 'bar',
          stack: 'insumos',
          itemStyle: { color: '#10b981' },
          data: sorted.map((m) => ({ value: m.tiene_peladas ? 1 : 0, modulo: m.modulo })),
        },
        {
          name: 'Pesos',
          type: 'bar',
          stack: 'insumos',
          itemStyle: { borderRadius: [0, 3, 3, 0], color: '#f59e0b' },
          data: sorted.map((m) => ({ value: m.tiene_pesos ? 1 : 0, modulo: m.modulo })),
        },
      ],
    }
  }, [filteredModulos])

  // ── Opción 4: Dona Interactiva — Rechazos por Tabla o Composición Cuarentena ──
  const donutOption = useMemo<EChartsCoreOption>(() => {
    const hasRejects = topTables.length > 0
    const data = hasRejects
      ? topTables.map((t, idx) => ({
          name: t.corto,
          value: Math.max(t.rechazadas, t.cargasError),
          tabla: t.tabla,
          itemStyle: {
            color: BI_PALETTE[idx % BI_PALETTE.length],
            opacity: selectedTabla && selectedTabla !== t.tabla ? 0.35 : 1,
          },
        }))
      : [
          { name: 'Pendientes', value: cuarentenaQuery.data?.pendientes ?? 0, itemStyle: { color: '#f59e0b' } },
          { name: 'Resueltos', value: cuarentenaQuery.data?.resueltos ?? 0, itemStyle: { color: '#10b981' } },
          { name: 'Descartados', value: cuarentenaQuery.data?.descartados ?? 0, itemStyle: { color: '#64748b' } },
        ].filter((d) => d.value > 0)

    return {
      tooltip: { trigger: 'item', formatter: '{b}: {c} ({d}%)' },
      toolbox: {
        right: 8,
        top: 0,
        feature: { saveAsImage: { title: 'Exportar PNG', name: 'acp_distribucion_rechazos' } },
      },
      legend: { bottom: 0, type: 'scroll', textStyle: { fontSize: 11 } },
      series: [
        {
          name: hasRejects ? 'Rechazos por tabla' : 'Cuarentena MDM',
          type: 'pie',
          radius: ['46%', '72%'],
          center: ['50%', '46%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 5, borderWidth: 2, borderColor: 'transparent' },
          label: { show: true, formatter: '{b}\n{d}%', fontSize: 10 },
          data,
        },
      ],
    }
  }, [cuarentenaQuery.data, selectedTabla, topTables])

  function handleModuleBarClick(params: ECElementEvent) {
    const raw = params.data as { modulo?: number } | undefined
    if (typeof raw?.modulo === 'number') {
      setSelectedModulo((prev) => (prev === raw.modulo ? null : raw.modulo!))
    }
  }

  function handleTableDonutClick(params: ECElementEvent) {
    const raw = params.data as { tabla?: string } | undefined
    if (typeof raw?.tabla === 'string') {
      setSelectedTabla((prev) => (prev === raw.tabla ? null : raw.tabla!))
    }
  }

  const readinessPct =
    moduleSummary.totalModulos > 0
      ? Math.round((moduleSummary.listosSixWeek / moduleSummary.totalModulos) * 100)
      : 0

  return (
    <div className="space-y-5">
      {/* Cabecera ejecutiva */}
      <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight sm:text-2xl">
            <BarChart3 className="size-5 text-sky-500" />
            Analytics BI
          </h1>
          <p className="text-sm text-muted-foreground">
            Tablero interactivo estilo Power BI: haz clic en cualquier módulo o tabla para filtrar en cruzado.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={handleRefresh}>
          <RefreshCw className="size-3.5" />
          Actualizar
        </Button>
      </div>

      {/* Barra global de Slicers estilo Power BI */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border bg-card p-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Filter className="size-3.5" />
          Slicers
        </span>

        {/* Slicer Ventana ETL */}
        <div className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs">
          {([7, 14, 30] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setWindowDays(d)}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                windowDays === d
                  ? 'bg-background text-foreground shadow-2xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {d}d
            </button>
          ))}
        </div>

        {/* Slicer Módulo */}
        <select
          aria-label="Filtrar por módulo"
          value={selectedModulo == null ? 'ALL' : String(selectedModulo)}
          onChange={(e) => setSelectedModulo(e.target.value === 'ALL' ? null : Number(e.target.value))}
          className="h-8 cursor-pointer rounded-lg border bg-background px-2.5 text-xs font-medium text-foreground focus:outline-none"
        >
          <option value="ALL">Todos los módulos ({allModulos.length})</option>
          {allModulos.map((m) => (
            <option key={m.modulo} value={String(m.modulo)}>
              Módulo {m.modulo}
            </option>
          ))}
        </select>

        {/* Slicer Variedad */}
        <select
          aria-label="Filtrar por variedad"
          value={selectedVariedad ?? 'ALL'}
          onChange={(e) => setSelectedVariedad(e.target.value === 'ALL' ? null : e.target.value)}
          className="h-8 cursor-pointer rounded-lg border bg-background px-2.5 text-xs font-medium text-foreground focus:outline-none"
        >
          <option value="ALL">Todas las variedades ({variedades.length})</option>
          {variedades.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>

        {/* Pills de filtros cruzados activos */}
        {selectedTabla && (
          <button
            type="button"
            onClick={() => setSelectedTabla(null)}
            className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-sky-700 dark:text-sky-300"
          >
            Tabla: {selectedTabla.split('.').pop()}
            <X className="size-3" />
          </button>
        )}

        {hasFilters && (
          <Button variant="ghost" size="xs" onClick={clearFilters} className="ml-auto text-xs">
            <X className="size-3.5" />
            Limpiar filtros
          </Button>
        )}
      </div>

      {evaluacionesQuery.isError && (
        <ApiErrorBanner
          error={evaluacionesQuery.error}
          title="No se pudieron cargar los indicadores de campo (/api/v1/evaluaciones/resumen)"
          onRetry={() => void evaluacionesQuery.refetch()}
        />
      )}

      {/* 4 Tarjetas KPI ejecutivas */}
      <section aria-label="KPIs ejecutivos BI" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-t-2 border-t-emerald-500">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <Sprout className="size-3.5 text-emerald-500" />
              Cosecha campaña
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="metric-value text-2xl font-semibold tracking-tight">
              {formatNumber(moduleSummary.cosechaTotalTon)} <span className="text-sm font-normal text-muted-foreground">t</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Peso medio baya:{' '}
              <span className="font-mono font-medium text-foreground">
                {moduleSummary.pesoPromedioG != null ? `${moduleSummary.pesoPromedioG} g` : '—'}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-sky-500">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <TrendingUp className="size-3.5 text-sky-500" />
              Listos Six-Week
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="metric-value text-2xl font-semibold tracking-tight">
              {moduleSummary.listosSixWeek}/{moduleSummary.totalModulos}{' '}
              <span className="text-sm font-normal text-muted-foreground">({readinessPct}%)</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Plantas censo:{' '}
              <span className="font-mono font-medium text-foreground">
                {formatNumber(moduleSummary.plantasTotal)}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-violet-500">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <Activity className="size-3.5 text-violet-500" />
              Éxito ETL ({windowDays}d)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="metric-value text-2xl font-semibold tracking-tight">
              {etlSummary.successPct != null ? `${etlSummary.successPct.toFixed(1)}%` : '—'}
            </p>
            <p className="font-mono text-xs text-muted-foreground">
              {etlSummary.ok} OK · {etlSummary.err} err · {etlSummary.rejPct.toFixed(2)}% rech.
            </p>
          </CardContent>
        </Card>

        <Card className="border-t-2 border-t-amber-500">
          <CardHeader className="pb-1">
            <CardDescription className="flex items-center gap-1.5 text-xs font-medium">
              <ShieldAlert className="size-3.5 text-amber-500" />
              Cuarentena pendiente
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="metric-value text-2xl font-semibold tracking-tight text-amber-600 dark:text-amber-400">
              {formatNumber(cuarentenaQuery.data?.pendientes ?? 0)}
            </p>
            <p className="font-mono text-xs text-muted-foreground">
              Resueltos: {formatNumber(cuarentenaQuery.data?.resueltos ?? 0)} /{' '}
              {formatNumber(cuarentenaQuery.data?.total ?? 0)}
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Rejilla 2x2 de Visuales Apache ECharts */}
      <section aria-label="Gráficos interactivos BI" className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Cosecha (t) y Peso de Baya (g) por Módulo</CardTitle>
            <CardDescription>Clic en cualquier barra para filtrar por módulo</CardDescription>
          </CardHeader>
          <CardContent>
            {evaluacionesQuery.isLoading ? (
              <Skeleton className="h-[290px] w-full rounded-lg" />
            ) : (
              <EChartBox
                option={harvestOption}
                ariaLabel="Gráfico combinado de cosecha en toneladas y peso promedio de baya por módulo"
                onChartClick={handleModuleBarClick}
              />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Evolución diaria ETL ({windowDays} días)
              {selectedTabla ? ` · ${selectedTabla.split('.').pop()}` : ''}
            </CardTitle>
            <CardDescription>Usa la barra inferior o la rueda del ratón para hacer zoom</CardDescription>
          </CardHeader>
          <CardContent>
            {bitacoraQuery.isLoading ? (
              <Skeleton className="h-[290px] w-full rounded-lg" />
            ) : (
              <EChartBox
                option={etlTrendOption}
                ariaLabel="Gráfico diario de cargas ETL exitosas, fallidas y tasa de éxito"
              />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Cobertura de Insumos Six-Week por Módulo</CardTitle>
            <CardDescription>Conteo, Peladas y Pesos completos (3/3 = listo para proyectar) · Clic para filtrar</CardDescription>
          </CardHeader>
          <CardContent>
            {evaluacionesQuery.isLoading ? (
              <Skeleton className="h-[310px] w-full rounded-lg" />
            ) : (
              <EChartBox
                option={readinessOption}
                height={310}
                ariaLabel="Cobertura de insumos Six-Week por módulo"
                onChartClick={handleModuleBarClick}
              />
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              {topTables.length > 0 ? 'Rechazos por Tabla Destino' : 'Composición de Cuarentena MDM'}
            </CardTitle>
            <CardDescription>
              {topTables.length > 0
                ? 'Clic en un segmento para filtrar la evolución diaria ETL'
                : 'Distribución acumulada de registros en cuarentena'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {bitacoraQuery.isLoading ? (
              <Skeleton className="h-[310px] w-full rounded-lg" />
            ) : (
              <EChartBox
                option={donutOption}
                height={310}
                ariaLabel="Distribución de rechazos por tabla o cuarentena MDM"
                onChartClick={handleTableDonutClick}
              />
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
