import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { ECElementEvent, EChartsCoreOption } from 'echarts/core'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Download,
  Filter,
  RefreshCw,
  ShieldAlert,
  Sprout,
  Target,
  TrendingUp,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { isEndpointNotImplementedError } from '@/shared/api/endpoints'
import { ApiErrorBanner } from '@/shared/components/ApiErrorBanner'
import { EChartBox } from '@/shared/components/EChartBox'
import { downloadCsvFile } from '@/shared/lib/download'
import { formatNumber } from '@/shared/lib/format'
import type { LogCargaItem } from '@/features/auditoria/types'
import { useBitacoraWindowQuery } from '@/features/auditoria/useBitacoraWindowQuery'
import { fetchCuarentenaResumen } from '@/features/dashboard/dashboardApi'
import {
  buildDailyEtlSeries,
  buildTopProblemTables,
  computeSuccessRateDelta,
} from '@/features/dashboard/dashboardAnalytics'
import { useEvaluacionesResumen } from '@/features/evaluaciones/useEvaluacionesQueries'
import { formatIdTiempo } from '@/features/proyecciones/proyeccionesUtils'
import {
  formatBiasLabel,
  formatPct,
  formatSignedPct,
} from '@/features/proyecciones/seguimientoUtils'
import { useFechasProyeccion } from '@/features/proyecciones/useProyeccionesQueries'
import { usePrecisionProyeccionQuery } from '@/features/proyecciones/useSeguimientoQueries'
import {
  countSixWeekInputs,
  extractUniqueVarieties,
  filterBitacoraByTable,
  filterModules,
  summarizeModules,
} from '@/features/analytics/analyticsUtils'

const EMPTY_LOGS: LogCargaItem[] = []
const EMPTY_MODULOS: NonNullable<ReturnType<typeof useEvaluacionesResumen>['data']>['preparacion'] = []

const BI_PALETTE = ['#0ea5e9', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#64748b']

type AnalyticsWindowDays = 7 | 14 | 30

function parseWindowDays(raw: string | null): AnalyticsWindowDays {
  if (raw === '7') return 7
  if (raw === '30') return 30
  return 14
}

function parseModuloSearchParam(raw: string | null): number | null {
  if (!raw) return null
  const parsed = Number.parseInt(raw, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function wapeBadgeClass(estado: 'ok' | 'warning' | 'critical' | 'sin_datos'): string {
  switch (estado) {
    case 'ok':
      return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    case 'warning':
      return 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
    case 'critical':
      return 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
    default:
      return 'border-border bg-muted/40 text-muted-foreground'
  }
}

export function AnalyticsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [isRefreshing, setIsRefreshing] = useState(false)

  const windowDays = parseWindowDays(searchParams.get('ventana'))
  const selectedModulo = parseModuloSearchParam(searchParams.get('modulo'))
  const selectedVariedad = searchParams.get('variedad')?.trim() || null
  const selectedTabla = searchParams.get('tabla')?.trim() || null

  function updateSearchParam(key: 'ventana' | 'modulo' | 'variedad' | 'tabla', value: string | null) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value === null || value === '') {
          next.delete(key)
        } else {
          next.set(key, value)
        }
        return next
      },
      { replace: true },
    )
  }

  function setWindowDays(days: AnalyticsWindowDays) {
    updateSearchParam('ventana', days === 14 ? null : String(days))
  }

  function setSelectedModulo(modulo: number | null) {
    updateSearchParam('modulo', modulo == null ? null : String(modulo))
  }

  function setSelectedVariedad(variedad: string | null) {
    updateSearchParam('variedad', variedad)
  }

  function setSelectedTabla(tabla: string | null) {
    updateSearchParam('tabla', tabla)
  }

  function clearFilters() {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('modulo')
        next.delete('variedad')
        next.delete('tabla')
        return next
      },
      { replace: true },
    )
  }

  const evaluacionesQuery = useEvaluacionesResumen()
  const bitacoraQuery = useBitacoraWindowQuery(windowDays)
  const cuarentenaQuery = useQuery({
    queryKey: ['cuarentena', 'resumen'],
    queryFn: fetchCuarentenaResumen,
    refetchInterval: 30_000,
  })

  const fechasProyeccionQuery = useFechasProyeccion()
  const latestFecha = fechasProyeccionQuery.data?.[0] ?? null

  const precisionParams = useMemo(
    () => ({
      idTiempo: latestFecha,
      modulo: selectedModulo != null ? String(selectedModulo) : undefined,
      variedad: selectedVariedad ?? undefined,
    }),
    [latestFecha, selectedModulo, selectedVariedad],
  )
  const precisionQuery = usePrecisionProyeccionQuery(precisionParams, latestFecha !== null)

  const allModulos = evaluacionesQuery.data?.preparacion ?? EMPTY_MODULOS
  const allLogs = bitacoraQuery.data?.items ?? EMPTY_LOGS
  const isBitacoraTruncated = (bitacoraQuery.data?.total ?? 0) > allLogs.length

  const variedades = useMemo(() => extractUniqueVarieties(allModulos), [allModulos])

  // Para cross-highlighting estilo Power BI: gráficos de módulos mantienen todos los
  // módulos filtrados por variedad visibles (atenuando los no seleccionados), mientras
  // los KPIs y la exportación CSV se acotan al módulo elegido.
  const modulosByVariedad = useMemo(
    () => filterModules(allModulos, { modulo: null, variedad: selectedVariedad }),
    [allModulos, selectedVariedad],
  )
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
  const successDelta = useMemo(() => computeSuccessRateDelta(dailySeries), [dailySeries])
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

  async function handleRefresh() {
    setIsRefreshing(true)
    try {
      await Promise.all([
        evaluacionesQuery.refetch(),
        bitacoraQuery.refetch(),
        cuarentenaQuery.refetch(),
        fechasProyeccionQuery.refetch(),
        ...(latestFecha !== null ? [precisionQuery.refetch()] : []),
      ])
      toast.success('Tablero BI actualizado')
    } finally {
      setIsRefreshing(false)
    }
  }

  function handleExportCsv() {
    const sorted = [...filteredModulos].sort((a, b) => a.modulo - b.modulo)
    if (sorted.length === 0) return

    downloadCsvFile(
      `acp_analytics_modulos_${windowDays}d.csv`,
      [
        'Módulo',
        'Variedades',
        'Plantas Censo',
        'Cosecha (t)',
        'Peso Promedio (g)',
        'Insumos Six-Week (/4)',
      ],
      sorted.map((m) => [
        `Módulo ${m.modulo}`,
        m.variedades.join('; '),
        m.plantas_censo,
        Number(m.cosecha_toneladas.toFixed(2)),
        m.peso_promedio_g != null ? Number(m.peso_promedio_g.toFixed(2)) : '',
        `${countSixWeekInputs(m)}/4`,
      ]),
    )
    toast.success(`Exportados ${sorted.length} módulos a CSV`)
  }

  // ── Opción 1: Cosecha (t) y Peso de Baya (g) por Módulo (Combo Bar + Line con Cross-Highlighting) ──
  const harvestOption = useMemo<EChartsCoreOption>(() => {
    const sorted = [...modulosByVariedad].sort((a, b) => a.modulo - b.modulo)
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
        {
          type: 'value',
          name: 'Ton',
          nameTextStyle: { fontSize: 10 },
          splitLine: { lineStyle: { opacity: 0.15 } },
        },
        {
          type: 'value',
          name: 'Peso (g)',
          nameTextStyle: { fontSize: 10 },
          splitLine: { show: false },
        },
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
            itemStyle: {
              color: '#10b981',
              borderRadius: [4, 4, 0, 0],
              opacity: selectedModulo != null && selectedModulo !== m.modulo ? 0.3 : 1,
            },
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
          data: sorted.map((m) => ({
            value: m.peso_promedio_g != null ? Number(m.peso_promedio_g.toFixed(2)) : null,
            modulo: m.modulo,
            itemStyle: {
              color: '#0ea5e9',
              opacity: selectedModulo != null && selectedModulo !== m.modulo ? 0.3 : 1,
            },
          })),
        },
      ],
    }
  }, [modulosByVariedad, selectedModulo])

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
        {
          type: 'value',
          name: 'Cargas',
          nameTextStyle: { fontSize: 10 },
          splitLine: { lineStyle: { opacity: 0.15 } },
        },
        {
          type: 'value',
          name: '% OK',
          min: 0,
          max: 100,
          nameTextStyle: { fontSize: 10 },
          splitLine: { show: false },
        },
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

  // ── Opción 3: Preparación Six-Week por Módulo (4/4 con Censo + Cross-Highlighting) ──
  const readinessOption = useMemo<EChartsCoreOption>(() => {
    const sorted = [...modulosByVariedad].sort(
      (a, b) => countSixWeekInputs(a) - countSixWeekInputs(b) || a.modulo - b.modulo,
    )
    const opacityFor = (modulo: number) =>
      selectedModulo != null && selectedModulo !== modulo ? 0.3 : 1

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
        max: 4,
        interval: 1,
        axisLabel: { formatter: '{value}/4', fontSize: 11 },
        splitLine: { lineStyle: { opacity: 0.15 } },
      },
      yAxis: {
        type: 'category',
        data: sorted.map((m) => `Mód. ${m.modulo}`),
        axisLabel: { fontSize: 11 },
      },
      series: [
        {
          name: 'Censo',
          type: 'bar',
          stack: 'insumos',
          itemStyle: { color: '#8b5cf6' },
          data: sorted.map((m) => ({
            value: m.plantas_censo > 0 ? 1 : 0,
            modulo: m.modulo,
            itemStyle: { color: '#8b5cf6', opacity: opacityFor(m.modulo) },
          })),
        },
        {
          name: 'Conteo',
          type: 'bar',
          stack: 'insumos',
          itemStyle: { color: '#0ea5e9' },
          data: sorted.map((m) => ({
            value: m.tiene_conteo ? 1 : 0,
            modulo: m.modulo,
            itemStyle: { color: '#0ea5e9', opacity: opacityFor(m.modulo) },
          })),
        },
        {
          name: 'Peladas',
          type: 'bar',
          stack: 'insumos',
          itemStyle: { color: '#10b981' },
          data: sorted.map((m) => ({
            value: m.tiene_peladas ? 1 : 0,
            modulo: m.modulo,
            itemStyle: { color: '#10b981', opacity: opacityFor(m.modulo) },
          })),
        },
        {
          name: 'Pesos',
          type: 'bar',
          stack: 'insumos',
          itemStyle: { borderRadius: [0, 3, 3, 0], color: '#f59e0b' },
          data: sorted.map((m) => ({
            value: m.tiene_pesos ? 1 : 0,
            modulo: m.modulo,
            itemStyle: {
              color: '#f59e0b',
              borderRadius: [0, 3, 3, 0],
              opacity: opacityFor(m.modulo),
            },
          })),
        },
      ],
    }
  }, [modulosByVariedad, selectedModulo])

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

  // ── Opción 5: Precisión Six-Week (Proyectado vs. Cosecha Real semanal) ──
  const precisionSemanas = useMemo(
    () => precisionQuery.data?.semanas ?? [],
    [precisionQuery.data?.semanas],
  )
  const precisionResumen = precisionQuery.data?.resumen
  const precisionEndpointPending =
    precisionQuery.isError && isEndpointNotImplementedError(precisionQuery.error)

  const precisionOption = useMemo<EChartsCoreOption>(() => {
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      toolbox: {
        right: 8,
        top: 0,
        feature: { saveAsImage: { title: 'Exportar PNG', name: 'acp_precision_sixweek' } },
      },
      legend: { bottom: 0, textStyle: { fontSize: 11 } },
      grid: { left: 52, right: 24, top: 32, bottom: 38 },
      xAxis: {
        type: 'category',
        data: precisionSemanas.map((s) => s.semana_label || `W${s.semana}`),
        axisLabel: { fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        name: 'Ton',
        nameTextStyle: { fontSize: 10 },
        splitLine: { lineStyle: { opacity: 0.15 } },
      },
      series: [
        {
          name: 'Proyectado (t)',
          type: 'bar',
          barMaxWidth: 24,
          itemStyle: { borderRadius: [4, 4, 0, 0], color: '#0ea5e9' },
          data: precisionSemanas.map((s) => Number((s.kg_proyectados / 1000).toFixed(2))),
        },
        {
          name: 'Cosecha real (t)',
          type: 'bar',
          barMaxWidth: 24,
          itemStyle: { borderRadius: [4, 4, 0, 0], color: '#10b981' },
          data: precisionSemanas.map((s) => Number((s.kg_real / 1000).toFixed(2))),
        },
      ],
    }
  }, [precisionSemanas])

  function handleModuleBarClick(params: ECElementEvent) {
    const raw = params.data as { modulo?: number } | undefined
    if (typeof raw?.modulo === 'number') {
      setSelectedModulo(selectedModulo === raw.modulo ? null : raw.modulo)
    }
  }

  function handleTableDonutClick(params: ECElementEvent) {
    const raw = params.data as { tabla?: string } | undefined
    if (typeof raw?.tabla === 'string') {
      setSelectedTabla(selectedTabla === raw.tabla ? null : raw.tabla)
    }
  }

  const readinessPct =
    moduleSummary.totalModulos > 0
      ? Math.round((moduleSummary.listosSixWeek / moduleSummary.totalModulos) * 100)
      : 0

  const activeFiltersAnnouncement = useMemo(() => {
    const parts: string[] = [`Ventana ETL de ${windowDays} días`]
    if (selectedModulo != null) parts.push(`Módulo ${selectedModulo}`)
    if (selectedVariedad) parts.push(`Variedad ${selectedVariedad}`)
    if (selectedTabla) parts.push(`Tabla ${selectedTabla}`)
    parts.push(`${moduleSummary.totalModulos} módulos en resumen`)
    return `Filtros activos en Analytics BI: ${parts.join(', ')}.`
  }, [windowDays, selectedModulo, selectedVariedad, selectedTabla, moduleSummary.totalModulos])

  return (
    <div className="space-y-5">
      {/* Región accesible para lectores de pantalla */}
      <div className="sr-only" aria-live="polite">
        {activeFiltersAnnouncement}
      </div>

      {/* Cabecera ejecutiva */}
      <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight sm:text-2xl">
            <BarChart3 className="size-5 text-sky-500" />
            Analytics BI
          </h1>
          <p className="text-sm text-muted-foreground">
            Tablero interactivo estilo Power BI: haz clic en cualquier módulo o tabla para resaltar y filtrar en cruzado.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={filteredModulos.length === 0}
          >
            <Download className="size-3.5" />
            Exportar CSV
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleRefresh()}
            disabled={isRefreshing}
          >
            <RefreshCw className={`size-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            {isRefreshing ? 'Actualizando…' : 'Actualizar'}
          </Button>
        </div>
      </div>

      {/* Barra global de Slicers estilo Power BI */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border bg-card p-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Filter className="size-3.5" />
          Slicers
        </span>

        {/* Slicer Ventana ETL */}
        <div
          role="group"
          aria-label="Ventana de días ETL"
          className="inline-flex rounded-lg border bg-muted/40 p-0.5 text-xs"
        >
          {([7, 14, 30] as const).map((d) => (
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

        {/* Pills de filtros cruzados + enlaces Drill-Through directos */}
        {selectedModulo != null && (
          <div className="inline-flex flex-wrap items-center gap-1.5">
            <Link
              to={`/evaluaciones?modulo=${selectedModulo}`}
              className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 transition-colors hover:bg-emerald-500/20 dark:text-emerald-300"
            >
              Evaluaciones M{selectedModulo}
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </Link>
            <Link
              to={`/proyecciones?modulo=${selectedModulo}`}
              className="inline-flex items-center gap-1 rounded-full border border-violet-500/40 bg-violet-500/10 px-2.5 py-1 text-[11px] font-medium text-violet-700 transition-colors hover:bg-violet-500/20 dark:text-violet-300"
            >
              Proyecciones M{selectedModulo}
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </Link>
          </div>
        )}

        {selectedTabla && (
          <div className="inline-flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedTabla(null)}
              className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-sky-700 dark:text-sky-300"
            >
              Tabla: {selectedTabla.split('.').pop()}
              <X className="size-3" />
            </button>
            <Link
              to={`/cuarentena?tabla_filtro=${encodeURIComponent(selectedTabla)}`}
              className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700 transition-colors hover:bg-amber-500/20 dark:text-amber-300"
            >
              Cuarentena
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </Link>
          </div>
        )}

        {hasFilters && (
          <Button variant="ghost" size="xs" onClick={clearFilters} className="ml-auto text-xs">
            <X className="size-3.5" />
            Limpiar filtros
          </Button>
        )}
      </div>

      {/* Aviso de truncado (>200 registros de bitácora) */}
      {isBitacoraTruncated && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200"
        >
          <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>
            Muestra ETL truncada: se muestran las últimas{' '}
            <strong className="font-mono">{formatNumber(allLogs.length)}</strong> de{' '}
            <strong className="font-mono">{formatNumber(bitacoraQuery.data?.total)}</strong> cargas en
            la ventana de {windowDays} días (límite de 200 por consulta).
          </span>
        </div>
      )}

      {/* Banners de error por fuente */}
      {evaluacionesQuery.isError && (
        <ApiErrorBanner
          error={evaluacionesQuery.error}
          title="No se pudieron cargar los indicadores de campo (/api/v1/evaluaciones/resumen)"
          onRetry={() => void evaluacionesQuery.refetch()}
        />
      )}
      {bitacoraQuery.isError && (
        <ApiErrorBanner
          error={bitacoraQuery.error}
          title="No se pudo cargar la bitácora ETL (/api/v1/auditoria/bitacora)"
          onRetry={() => void bitacoraQuery.refetch()}
        />
      )}
      {cuarentenaQuery.isError && (
        <ApiErrorBanner
          error={cuarentenaQuery.error}
          title="No se pudo cargar el resumen de cuarentena (/api/v1/cuarentena/resumen)"
          onRetry={() => void cuarentenaQuery.refetch()}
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
            {evaluacionesQuery.isLoading ? (
              <>
                <Skeleton className="h-8 w-28" />
                <Skeleton className="h-4 w-36" />
              </>
            ) : (
              <>
                <p className="metric-value text-2xl font-semibold tracking-tight">
                  {formatNumber(moduleSummary.cosechaTotalTon)}{' '}
                  <span className="text-sm font-normal text-muted-foreground">t</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  Peso medio baya:{' '}
                  <span className="font-mono font-medium text-foreground">
                    {moduleSummary.pesoPromedioG != null ? `${moduleSummary.pesoPromedioG} g` : '—'}
                  </span>
                </p>
              </>
            )}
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
            {evaluacionesQuery.isLoading ? (
              <>
                <Skeleton className="h-8 w-28" />
                <Skeleton className="h-4 w-36" />
              </>
            ) : (
              <>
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
              </>
            )}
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
            {bitacoraQuery.isLoading ? (
              <>
                <Skeleton className="h-8 w-28" />
                <Skeleton className="h-4 w-40" />
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-baseline gap-2">
                  <p className="metric-value text-2xl font-semibold tracking-tight">
                    {etlSummary.successPct != null ? `${etlSummary.successPct.toFixed(1)}%` : '—'}
                  </p>
                  {successDelta != null && (
                    <span
                      className={`font-mono text-xs font-medium ${
                        successDelta > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : successDelta < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-muted-foreground'
                      }`}
                      title="Variación en puntos porcentuales (segunda mitad vs. primera mitad de la ventana)"
                    >
                      Δ {successDelta > 0 ? '+' : ''}
                      {successDelta.toFixed(1)} pp
                    </span>
                  )}
                </div>
                <p className="font-mono text-xs text-muted-foreground">
                  {etlSummary.ok} OK · {etlSummary.err} err · {etlSummary.rejPct.toFixed(2)}% rech.
                </p>
              </>
            )}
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
            {cuarentenaQuery.isLoading ? (
              <>
                <Skeleton className="h-8 w-20" />
                <Skeleton className="h-4 w-32" />
              </>
            ) : (
              <>
                <p className="metric-value text-2xl font-semibold tracking-tight text-amber-600 dark:text-amber-400">
                  {formatNumber(cuarentenaQuery.data?.pendientes ?? 0)}
                </p>
                <p className="font-mono text-xs text-muted-foreground">
                  Resueltos: {formatNumber(cuarentenaQuery.data?.resueltos ?? 0)} /{' '}
                  {formatNumber(cuarentenaQuery.data?.total ?? 0)}
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Rejilla 2x2 de Visuales Apache ECharts */}
      <section aria-label="Gráficos interactivos BI" className="grid gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Cosecha (t) y Peso de Baya (g) por Módulo</CardTitle>
            <CardDescription>
              Clic en cualquier barra para resaltar el módulo y acotar KPIs
            </CardDescription>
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
            <CardDescription>
              Censo, Conteo, Peladas y Pesos completos (4/4 = listo para proyectar) · Clic para resaltar
            </CardDescription>
          </CardHeader>
          <CardContent>
            {evaluacionesQuery.isLoading ? (
              <Skeleton className="h-[310px] w-full rounded-lg" />
            ) : (
              <EChartBox
                option={readinessOption}
                height={310}
                ariaLabel="Cobertura de los 4 insumos Six-Week por módulo"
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

        {/* Bloque compacto de Precisión Six-Week (Proyectado vs. Cosecha Real) */}
        <Card className="lg:col-span-12">
          <CardHeader className="pb-2">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Target className="size-4 text-sky-500" />
                  Precisión Six-Week (Proyectado vs. Cosecha Real)
                </CardTitle>
                <CardDescription>
                  {latestFecha != null
                    ? `Último corte disponible: ${formatIdTiempo(latestFecha)}`
                    : 'Seguimiento semanal de calibración del modelo Six-Week'}
                  {selectedModulo != null ? ` · Módulo ${selectedModulo}` : ''}
                  {selectedVariedad ? ` · ${selectedVariedad}` : ''}
                </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {precisionResumen && precisionSemanas.length > 0 && (
                  <>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${wapeBadgeClass(
                        precisionResumen.estado_calibracion,
                      )}`}
                    >
                      WAPE: {formatPct(precisionResumen.wape_pct)}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-border bg-muted/40 px-2.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
                      Sesgo: {formatSignedPct(precisionResumen.bias_pct)} ·{' '}
                      {formatBiasLabel(precisionResumen.direccion_sesgo)}
                    </span>
                  </>
                )}
                <Link
                  to="/proyecciones?modo=seguimiento&subvista=precision"
                  className="inline-flex items-center gap-1 rounded-md border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Ver seguimiento
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {fechasProyeccionQuery.isLoading || (latestFecha !== null && precisionQuery.isLoading) ? (
              <Skeleton className="h-[250px] w-full rounded-lg" />
            ) : precisionEndpointPending ? (
              <div className="rounded-lg border border-dashed bg-muted/15 px-4 py-6 text-center text-xs text-muted-foreground">
                El comparativo Proyectado vs. Cosecha Real aún no está publicado en el backend. Puedes consultar el detalle en la vista de Seguimiento.
              </div>
            ) : fechasProyeccionQuery.isError || precisionQuery.isError ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed bg-muted/15 px-4 py-5 text-xs text-muted-foreground">
                <span>No se pudo cargar el comparativo de precisión Six-Week.</span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    void fechasProyeccionQuery.refetch()
                    if (latestFecha !== null) void precisionQuery.refetch()
                  }}
                >
                  Reintentar
                </Button>
              </div>
            ) : latestFecha === null || precisionSemanas.length === 0 ? (
              <div className="rounded-lg border border-dashed bg-muted/15 px-4 py-6 text-center text-xs text-muted-foreground">
                Sin semanas evaluadas de Proyectado vs. Cosecha Real para el corte y filtros actuales.
              </div>
            ) : (
              <EChartBox
                option={precisionOption}
                height={250}
                ariaLabel="Gráfico comparativo semanal de proyección Six-Week frente a cosecha real en toneladas"
              />
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
