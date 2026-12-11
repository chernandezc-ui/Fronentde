import { useMemo, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDecimal, formatEntero } from '@/features/evaluaciones/formatters'
import type { IndicadoresPesos } from '@/features/evaluaciones/types'

interface PesoBayaChartProps {
  data: IndicadoresPesos
}

export function PesoBayaChart({ data }: PesoBayaChartProps) {
  const defaultLote = useMemo(() => {
    const pref = data.series.find((s) => s.lote === 'Módulo 10 · Rocio')
    return pref?.lote ?? data.series[0]?.lote ?? ''
  }, [data.series])

  const [selectedLote, setSelectedLote] = useState<string>('')
  const [hoveredInfo, setHoveredInfo] = useState<string | null>(null)

  const activeLote = data.series.some((s) => s.lote === selectedLote)
    ? selectedLote
    : defaultLote

  const currentSeries = data.series.find((s) => s.lote === activeLote)
  const puntos = currentSeries?.puntos ?? []
  const ultimo = puntos[puntos.length - 1]
  const previo = puntos[puntos.length - 2]
  const diffPct =
    ultimo && previo && previo.peso_real_g > 0
      ? ((ultimo.peso_real_g - previo.peso_real_g) / previo.peso_real_g) * 100
      : null
  const totalBayas = puntos.reduce((acc, p) => acc + p.bayas_medidas, 0)

  const refExcel = currentSeries
    ? (data.referencia_excel.find(
        (r) =>
          (r.modulo === String(currentSeries.modulo) ||
            r.modulo.startsWith(`${currentSeries.modulo}.`)) &&
          r.variedad.toUpperCase() === currentSeries.variedad.toUpperCase(),
      ) ?? null)
    : null

  const realPts = puntos.map((p) => ({
    label: `Sem ${p.semana}`,
    peso: p.peso_real_g,
    bayas: p.bayas_medidas,
    anio: p.anio,
  }))
  const proyPts = (refExcel?.serie ?? []).map((p) => ({
    label: p.semana,
    peso: p.peso_g,
  }))
  const allPts = [
    ...realPts.map((x) => ({ label: x.label, peso: x.peso })),
    ...proyPts.map((x) => ({ label: x.label, peso: x.peso })),
  ]

  // Geometría SVG limpia
  const W = 760
  const H = 260
  const padL = 52
  const padR = 24
  const padT = 24
  const padB = 38
  const vals = allPts.map((p) => p.peso)
  const minV = vals.length ? Math.max(0, Math.floor((Math.min(...vals) - 0.3) * 10) / 10) : 0
  const maxV = vals.length ? Math.ceil((Math.max(...vals) + 0.3) * 10) / 10 : 5
  const span = Math.max(0.5, maxV - minV)
  const xAt = (i: number) =>
    padL +
    (allPts.length <= 1 ? (W - padL - padR) / 2 : (i / (allPts.length - 1)) * (W - padL - padR))
  const yAt = (v: number) => padT + (1 - (v - minV) / span) * (H - padT - padB)

  const rCoords = realPts.map((p, i) => ({ x: xAt(i), y: yAt(p.peso), ...p }))
  const pCoords = proyPts.map((p, j) => ({ x: xAt(realPts.length + j), y: yAt(p.peso), ...p }))

  const rLine = rCoords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ')
  const rArea =
    rCoords.length > 0
      ? `${rLine} L ${rCoords[rCoords.length - 1].x.toFixed(1)} ${H - padB} L ${rCoords[0].x.toFixed(1)} ${H - padB} Z`
      : ''

  const isContiguous = realPts.length > 0 && realPts[realPts.length - 1].label === 'Sem 44'
  const pLine =
    pCoords.length > 0
      ? isContiguous && rCoords.length > 0
        ? `M ${rCoords[rCoords.length - 1].x.toFixed(1)} ${rCoords[rCoords.length - 1].y.toFixed(1)} ` +
          pCoords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ')
        : pCoords
            .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
            .join(' ')
      : ''

  const splitX =
    rCoords.length > 0 && pCoords.length > 0
      ? (rCoords[rCoords.length - 1].x + pCoords[0].x) / 2
      : null

  const step = allPts.length > 12 ? 2 : 1

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="text-base">Curva Semanal de Peso de Baya</CardTitle>
          <CardDescription className="text-xs">
            Peso real levantado en campo frente a la curva semanal de referencia por módulo y variedad.
          </CardDescription>
        </div>

        {data.series.length > 0 && (
          <div className="flex items-center gap-2 rounded-lg border bg-background px-3 py-1.5">
            <label htmlFor="peso-lote-select" className="text-xs text-muted-foreground">
              Lote:
            </label>
            <select
              id="peso-lote-select"
              value={activeLote}
              onChange={(e) => setSelectedLote(e.target.value)}
              className="cursor-pointer bg-transparent text-xs font-medium text-foreground focus:outline-none"
            >
              {data.series.map((s) => (
                <option key={s.lote} value={s.lote} className="bg-popover text-popover-foreground">
                  {s.lote}
                </option>
              ))}
            </select>
          </div>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border bg-muted/25 p-3">
            <p className="text-xs text-muted-foreground">Último peso real</p>
            <p className="metric-value mt-1 text-xl font-bold">
              {ultimo ? `${formatDecimal(ultimo.peso_real_g, 2)} g` : '—'}
            </p>
            <p className="text-xs text-muted-foreground">
              {ultimo ? `Semana ${ultimo.semana} · ${ultimo.anio}` : 'Sin muestras'}
            </p>
          </div>

          <div className="rounded-lg border bg-muted/25 p-3">
            <p className="text-xs text-muted-foreground">Variación semanal</p>
            <p
              className={`metric-value mt-1 text-xl font-bold ${
                diffPct == null
                  ? ''
                  : diffPct >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {diffPct == null ? '—' : `${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}%`}
            </p>
            <p className="text-xs text-muted-foreground">
              {previo ? `Vs. ${formatDecimal(previo.peso_real_g, 2)} g (Sem ${previo.semana})` : 'Sin semana previa'}
            </p>
          </div>

          <div className="rounded-lg border bg-muted/25 p-3">
            <p className="text-xs text-muted-foreground">Bayas pesadas</p>
            <p className="metric-value mt-1 text-xl font-bold">{formatEntero(totalBayas)}</p>
            <p className="text-xs text-muted-foreground">En las últimas {puntos.length} semanas</p>
          </div>

          <div className="rounded-lg border bg-muted/25 p-3">
            <p className="text-xs text-muted-foreground">Promedio proyectado ACP</p>
            <p className="metric-value mt-1 text-xl font-bold">
              {refExcel ? `${formatDecimal(refExcel.promedio_proyectado_g, 2)} g` : 'No aplica'}
            </p>
            <p className="text-xs text-muted-foreground">
              {refExcel && refExcel.tendencia_pct != null
                ? `Tendencia ${refExcel.tendencia_pct >= 0 ? '+' : ''}${refExcel.tendencia_pct}%`
                : 'Solo medición real'}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-2">
                <span className="inline-block h-0.5 w-5 rounded bg-[var(--chart-1)]" />
                Peso real medido en campo (g)
              </span>
              {proyPts.length > 0 && (
                <span className="inline-flex items-center gap-2">
                  <span className="inline-block h-0.5 w-5 border-t-2 border-dashed border-[var(--chart-2)]" />
                  Curva proyectada de referencia (g)
                </span>
              )}
            </div>
            {hoveredInfo && <span className="font-medium text-foreground">{hoveredInfo}</span>}
          </div>

          {allPts.length === 0 ? (
            <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
              No hay serie semanal disponible para el módulo seleccionado.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-muted/15 p-3">
              <svg
                viewBox={`0 0 ${W} ${H}`}
                className="h-auto w-full min-w-[540px]"
                role="img"
                aria-label={`Curva semanal de peso de baya para ${activeLote}`}
              >
                <defs>
                  <linearGradient id="acpPesoAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                  const v = minV + t * span
                  const y = yAt(v)
                  return (
                    <g key={t}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={W - padR}
                        y2={y}
                        stroke="var(--border)"
                        strokeDasharray="3 4"
                      />
                      <text
                        x={padL - 10}
                        y={y + 4}
                        textAnchor="end"
                        fontSize="12"
                        fill="var(--muted-foreground)"
                      >
                        {v.toFixed(1)} g
                      </text>
                    </g>
                  )
                })}

                {splitX != null && (
                  <g>
                    <line
                      x1={splitX}
                      y1={padT}
                      x2={splitX}
                      y2={H - padB}
                      stroke="var(--chart-3)"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={splitX + 8}
                      y={padT + 14}
                      fontSize="12"
                      fontWeight="600"
                      fill="var(--chart-3)"
                    >
                      Referencia ACP
                    </text>
                  </g>
                )}

                {rArea && <path d={rArea} fill="url(#acpPesoAreaGrad)" />}
                {rLine && (
                  <path
                    d={rLine}
                    fill="none"
                    stroke="var(--chart-1)"
                    strokeWidth="2.6"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                {pLine && (
                  <path
                    d={pLine}
                    fill="none"
                    stroke="var(--chart-2)"
                    strokeWidth="2.4"
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                  />
                )}

                {rCoords.map((c) => (
                  <circle
                    key={`r-${c.anio}-${c.label}`}
                    tabIndex={0}
                    cx={c.x}
                    cy={c.y}
                    r={4.8}
                    fill="var(--chart-1)"
                    stroke="var(--card)"
                    strokeWidth={2}
                    className="cursor-pointer outline-none"
                    onMouseEnter={() =>
                      setHoveredInfo(
                        `Real ${c.label} (${c.anio}): ${c.peso.toFixed(2)} g · ${formatEntero(c.bayas)} bayas`,
                      )
                    }
                    onFocus={() =>
                      setHoveredInfo(
                        `Real ${c.label} (${c.anio}): ${c.peso.toFixed(2)} g · ${formatEntero(c.bayas)} bayas`,
                      )
                    }
                    onMouseLeave={() => setHoveredInfo(null)}
                    onBlur={() => setHoveredInfo(null)}
                  />
                ))}

                {pCoords.map((c) => (
                  <circle
                    key={`p-${c.label}`}
                    tabIndex={0}
                    cx={c.x}
                    cy={c.y}
                    r={4.4}
                    fill="var(--chart-2)"
                    stroke="var(--card)"
                    strokeWidth={2}
                    className="cursor-pointer outline-none"
                    onMouseEnter={() =>
                      setHoveredInfo(`Referencia ACP ${c.label}: ${c.peso.toFixed(2)} g`)
                    }
                    onFocus={() =>
                      setHoveredInfo(`Referencia ACP ${c.label}: ${c.peso.toFixed(2)} g`)
                    }
                    onMouseLeave={() => setHoveredInfo(null)}
                    onBlur={() => setHoveredInfo(null)}
                  />
                ))}

                {allPts.map((p, i) => {
                  const isLast = i === allPts.length - 1
                  const isSecondLast = i === allPts.length - 2
                  const show = isLast || (i % step === 0 && !(isSecondLast && step > 1))
                  if (!show) return null
                  return (
                    <text
                      key={`x-${i}-${p.label}`}
                      x={xAt(i)}
                      y={H - 12}
                      textAnchor="middle"
                      fontSize="12"
                      fill="var(--muted-foreground)"
                    >
                      {p.label}
                    </text>
                  )
                })}
              </svg>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
