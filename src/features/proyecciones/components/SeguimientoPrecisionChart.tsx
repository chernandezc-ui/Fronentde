import { useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { formatKg, formatTons } from '../proyeccionesUtils'
import { formatSignedPct } from '../seguimientoUtils'
import type { PrecisionSemanalFila } from '../types'

interface SeguimientoPrecisionChartProps {
  semanas: PrecisionSemanalFila[]
}

export function SeguimientoPrecisionChart({ semanas }: SeguimientoPrecisionChartProps) {
  const maxVal = Math.max(
    1,
    ...semanas.map((s) => Math.max(s.kg_proyectados, s.kg_optimista, s.kg_real)),
  )

  const [unit, setUnit] = useState<'kg' | 't'>(() => (maxVal >= 10_000 ? 't' : 'kg'))
  const [hoveredWeek, setHoveredWeek] = useState<number | null>(null)
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null)

  const worstWeek = useMemo(() => {
    if (semanas.length === 0) return null
    return semanas.reduce(
      (worst, cur) => (cur.error_abs_kg > worst.error_abs_kg ? cur : worst),
      semanas[0],
    )
  }, [semanas])

  const activeWeekNum = hoveredWeek ?? selectedWeek ?? worstWeek?.semana ?? semanas[0]?.semana ?? null
  const activeWeek = semanas.find((s) => s.semana === activeWeekNum) ?? semanas[0] ?? null

  const formatUnitVal = (kg: number) =>
    unit === 't' ? `${formatTons(kg)} t` : `${formatKg(kg, 0)} kg`

  const chartWidth = 720
  const chartHeight = 236
  const padLeft = 58
  const padRight = 24
  const padTop = 24
  const padBottom = 42
  const plotW = chartWidth - padLeft - padRight
  const plotH = chartHeight - padTop - padBottom

  const ticks = [0, 0.33, 0.67, 1].map((ratio) => ({
    ratio,
    value: maxVal * ratio,
    y: padTop + plotH - ratio * plotH,
  }))

  const slotW = semanas.length > 0 ? plotW / semanas.length : plotW
  const barW = Math.min(26, slotW * 0.28)
  const barGap = 4

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card divide-y divide-border">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-foreground">
            Comparativa semanal: Proyectado vs. Cosecha Real
          </h3>
          <p className="text-xs text-muted-foreground">
            {worstWeek
              ? `Mayor desvío en W${worstWeek.semana} (${worstWeek.error_kg >= 0 ? '+' : ''}${formatUnitVal(worstWeek.error_kg)} · ${formatSignedPct(worstWeek.error_pct)}).`
              : 'Compara el volumen proyectado contra la cosecha real por semana.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px] bg-[var(--chart-1)]" />
              Proyectado
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-[2px] bg-[var(--chart-2)]" />
              Real (SAP)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-0.5 bg-foreground/60" />
              Banda Pes–Opt
            </span>
          </div>

          <div
            role="group"
            aria-label="Unidad de volumen del gráfico de precisión"
            className="inline-flex rounded-md border border-border bg-muted/40 p-0.5 text-[11px]"
          >
            {(['kg', 't'] as const).map((u) => (
              <button
                key={u}
                type="button"
                aria-pressed={unit === u}
                onClick={() => setUnit(u)}
                className={cn(
                  'rounded-sm px-2 py-0.5 font-mono font-medium transition-colors',
                  unit === u
                    ? 'bg-background text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {u}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Inspector de semana activa */}
      {activeWeek && (
        <div
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-2 bg-muted/25 px-5 py-2 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold text-foreground">
              {activeWeek.semana_label}
            </span>
            {activeWeek.fecha_semana && (
              <span className="text-muted-foreground">· {activeWeek.fecha_semana}</span>
            )}
            <StatusBadge
              label={activeWeek.dentro_banda ? 'Dentro de banda' : 'Fuera de banda'}
              tone={activeWeek.dentro_banda ? 'ok' : 'error'}
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-[11px]">
            <span>
              Proy.: <strong className="text-foreground">{formatUnitVal(activeWeek.kg_proyectados)}</strong>
            </span>
            <span>
              Real: <strong className="text-foreground">{formatUnitVal(activeWeek.kg_real)}</strong>
            </span>
            <span
              className={cn(
                'font-semibold',
                activeWeek.dentro_banda
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-destructive',
              )}
            >
              Error: {activeWeek.error_kg >= 0 ? '+' : ''}
              {formatUnitVal(activeWeek.error_kg)} ({formatSignedPct(activeWeek.error_pct)})
            </span>
          </div>
        </div>
      )}

      {/* Gráfico SVG */}
      <div className="px-4 py-4">
        <svg
          viewBox={`0 0 ${chartWidth} ${chartHeight}`}
          className="h-auto w-full max-h-[260px]"
          role="img"
          aria-label="Gráfico comparativo semanal de volumen proyectado versus cosecha real"
        >
          {/* Rejilla horizontal */}
          {ticks.map((tick) => (
            <g key={tick.ratio}>
              <line
                x1={padLeft}
                y1={tick.y}
                x2={chartWidth - padRight}
                y2={tick.y}
                className="stroke-border"
                strokeDasharray={tick.ratio === 0 ? undefined : '3 3'}
                strokeWidth={1}
              />
              <text
                x={padLeft - 8}
                y={tick.y + 3.5}
                textAnchor="end"
                className="fill-muted-foreground font-mono text-[10px]"
              >
                {unit === 't'
                  ? `${formatTons(tick.value)}t`
                  : tick.value >= 1000
                    ? `${(tick.value / 1000).toFixed(1)}k`
                    : Math.round(tick.value)}
              </text>
            </g>
          ))}

          {/* Barras agrupadas Proyectado vs Real + bigote Pes-Opt */}
          {semanas.map((row, idx) => {
            const centerX = padLeft + slotW * idx + slotW / 2
            const proyX = centerX - barW - barGap / 2
            const realX = centerX + barGap / 2
            const baseY = padTop + plotH

            const proyH = Math.max(2, (row.kg_proyectados / maxVal) * plotH)
            const realH = Math.max(2, (row.kg_real / maxVal) * plotH)
            const proyY = baseY - proyH
            const realY = baseY - realH

            const pesY = baseY - (row.kg_pesimista / maxVal) * plotH
            const optY = baseY - (row.kg_optimista / maxVal) * plotH
            const whiskerX = proyX + barW / 2
            const isActive = activeWeek?.semana === row.semana

            return (
              <g
                key={row.semana}
                tabIndex={0}
                role="button"
                aria-label={`${row.semana_label}: proyectado ${formatUnitVal(row.kg_proyectados)}, real ${formatUnitVal(row.kg_real)}, error ${formatSignedPct(row.error_pct)}`}
                onMouseEnter={() => setHoveredWeek(row.semana)}
                onMouseLeave={() => setHoveredWeek(null)}
                onFocus={() => setHoveredWeek(row.semana)}
                onBlur={() => setHoveredWeek(null)}
                onClick={() =>
                  setSelectedWeek((prev) => (prev === row.semana ? null : row.semana))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setSelectedWeek((prev) => (prev === row.semana ? null : row.semana))
                  }
                }}
                className="cursor-pointer outline-none"
              >
                {isActive && (
                  <rect
                    x={padLeft + slotW * idx + 4}
                    y={padTop}
                    width={slotW - 8}
                    height={plotH}
                    rx={6}
                    className="fill-muted/50"
                  />
                )}

                {/* Barra Proyectado */}
                <rect
                  x={proyX}
                  y={proyY}
                  width={barW}
                  height={proyH}
                  rx={3}
                  style={{ fill: 'var(--chart-1)' }}
                  opacity={isActive ? 1 : 0.86}
                />

                {/* Barra Real */}
                <rect
                  x={realX}
                  y={realY}
                  width={barW}
                  height={realH}
                  rx={3}
                  style={{ fill: 'var(--chart-2)' }}
                  opacity={isActive ? 1 : 0.88}
                />

                {/* Bigote banda Pes–Opt sobre barra Proyectado */}
                <line
                  x1={whiskerX}
                  y1={optY}
                  x2={whiskerX}
                  y2={pesY}
                  className="stroke-foreground/70"
                  strokeWidth={1.5}
                />
                <line
                  x1={whiskerX - 5}
                  y1={optY}
                  x2={whiskerX + 5}
                  y2={optY}
                  className="stroke-foreground/70"
                  strokeWidth={1.5}
                />
                <line
                  x1={whiskerX - 5}
                  y1={pesY}
                  x2={whiskerX + 5}
                  y2={pesY}
                  className="stroke-foreground/70"
                  strokeWidth={1.5}
                />

                {/* Indicador fuera de banda */}
                {!row.dentro_banda && (
                  <circle
                    cx={realX + barW / 2}
                    cy={Math.max(padTop + 5, realY - 6)}
                    r={3.5}
                    className="fill-destructive"
                  />
                )}

                {/* Etiqueta semana */}
                <text
                  x={centerX}
                  y={baseY + 16}
                  textAnchor="middle"
                  className={cn(
                    'font-mono text-[11px]',
                    isActive ? 'fill-foreground font-semibold' : 'fill-muted-foreground',
                  )}
                >
                  W{row.semana}
                </text>
                <text
                  x={centerX}
                  y={baseY + 30}
                  textAnchor="middle"
                  className={cn(
                    'font-mono text-[9.5px]',
                    row.dentro_banda ? 'fill-muted-foreground' : 'fill-destructive font-medium',
                  )}
                >
                  {formatSignedPct(row.error_pct, 0)}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {/* Tabla semanal sincronizada */}
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/30 text-left text-[11px] text-muted-foreground">
              <th className="px-4 py-2 font-medium">Semana</th>
              <th className="px-3 py-2 text-right font-medium">Proyectado</th>
              <th className="px-3 py-2 text-right font-medium">Banda Pes–Opt</th>
              <th className="px-3 py-2 text-right font-medium">Real (SAP)</th>
              <th className="px-3 py-2 text-right font-medium">Desvío</th>
              <th className="px-4 py-2 text-right font-medium">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border font-mono tabular-nums">
            {semanas.map((row) => {
              const isSelected = activeWeek?.semana === row.semana
              return (
                <tr
                  key={row.semana}
                  onMouseEnter={() => setHoveredWeek(row.semana)}
                  onMouseLeave={() => setHoveredWeek(null)}
                  onClick={() =>
                    setSelectedWeek((prev) => (prev === row.semana ? null : row.semana))
                  }
                  className={cn(
                    'cursor-pointer transition-colors hover:bg-muted/30',
                    isSelected && 'bg-muted/40',
                  )}
                >
                  <td className="px-4 py-2 font-sans font-medium text-foreground">
                    {row.semana_label}
                  </td>
                  <td className="px-3 py-2 text-right">{formatUnitVal(row.kg_proyectados)}</td>
                  <td className="px-3 py-2 text-right text-muted-foreground">
                    {formatUnitVal(row.kg_pesimista)} – {formatUnitVal(row.kg_optimista)}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold text-foreground">
                    {formatUnitVal(row.kg_real)}
                  </td>
                  <td
                    className={cn(
                      'px-3 py-2 text-right font-medium',
                      row.dentro_banda
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-destructive',
                    )}
                  >
                    {row.error_kg >= 0 ? '+' : ''}
                    {formatUnitVal(row.error_kg)} ({formatSignedPct(row.error_pct)})
                  </td>
                  <td className="px-4 py-2 text-right font-sans">
                    <StatusBadge
                      label={row.dentro_banda ? 'En banda' : 'Fuera'}
                      tone={row.dentro_banda ? 'ok' : 'error'}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
