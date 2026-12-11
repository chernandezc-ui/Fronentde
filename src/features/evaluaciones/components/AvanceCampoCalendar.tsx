import { useMemo, useState } from 'react'
import { AlertCircle, Check, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import {
  formatEntero,
  formatFechaCorta,
  formatFechaHumana,
  formatVariedadesCortas,
} from '@/features/evaluaciones/formatters'
import type {
  CeldaCalendario,
  CoberturaModuloFila,
  EvaluacionResumenItem,
} from '@/features/evaluaciones/types'

interface AvanceCampoCalendarProps {
  evaluacion: EvaluacionResumenItem
  fechas: string[]
  celdas: CeldaCalendario[]
  cobertura: CoberturaModuloFila[]
  daysWindow: number
  onChangeDaysWindow: (days: number) => void
}

export function AvanceCampoCalendar({
  evaluacion,
  fechas,
  celdas,
  cobertura,
  daysWindow,
  onChangeDaysWindow,
}: AvanceCampoCalendarProps) {
  const [showTable, setShowTable] = useState(false)
  const [selectedCell, setSelectedCell] = useState<{
    modulo: number
    fecha: string
    semana: number | null
    cantidad: number
  } | null>(null)

  const { cellMap, maxVal } = useMemo(() => {
    const map = new Map<string, CeldaCalendario>()
    let max = 1
    for (const c of celdas) {
      map.set(`${c.modulo}|${c.fecha}`, c)
      if (c.cantidad > max) max = c.cantidad
    }
    return { cellMap: map, maxVal: max }
  }, [celdas])

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base">Avance Diario en Campo por Módulo</CardTitle>
          <CardDescription className="text-xs">
            Cada recuadro verde indica que el módulo fue evaluado ese día. Pasa el cursor o selecciona una celda para ver la cantidad exacta.
          </CardDescription>
        </div>

        <div
          className="inline-flex w-fit shrink-0 rounded-lg border bg-background p-0.5 text-xs"
          role="group"
          aria-label="Ventana de días evaluados"
        >
          {[7, 14, 21].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => onChangeDaysWindow(d)}
              className={cn(
                'cursor-pointer rounded-md px-2.5 py-1 font-medium whitespace-nowrap transition-colors',
                daysWindow === d
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {d} días
            </button>
          ))}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Franja de inspección viva (hover / foco teclado) */}
        <div
          aria-live="polite"
          className="flex min-h-[34px] flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/35 px-3 py-1.5 text-xs"
        >
          {selectedCell ? (
            <>
              <span>
                <strong className="text-foreground">Módulo {selectedCell.modulo}</strong> ·{' '}
                {formatFechaHumana(selectedCell.fecha)}
                {selectedCell.semana ? ` (Semana ${selectedCell.semana})` : ''}
              </span>
              <span className="metric-value font-medium">
                {selectedCell.cantidad > 0
                  ? `${formatEntero(selectedCell.cantidad)} ${
                      selectedCell.cantidad === 1 ? evaluacion.unidad_singular : evaluacion.unidad
                    }`
                  : 'Sin evaluación registrada este día'}
              </span>
            </>
          ) : (
            <span className="text-muted-foreground">
              Selecciona o pasa el cursor sobre cualquier día del calendario para inspeccionar el detalle del módulo.
            </span>
          )}
        </div>

        {fechas.length === 0 ? (
          <div className="rounded-lg border border-dashed py-10 text-center text-xs text-muted-foreground">
            No existen evaluaciones registradas en la ventana seleccionada.
          </div>
        ) : (
          <div className="overflow-x-auto pb-1">
            <table className="w-full border-separate border-spacing-x-1 border-spacing-y-1 text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 min-w-[116px] bg-card py-1.5 pr-2 text-left font-medium whitespace-nowrap text-muted-foreground">
                    Módulo
                  </th>
                  {fechas.map((f) => (
                    <th
                      key={f}
                      className="px-0.5 py-1.5 text-center text-[11px] font-normal whitespace-nowrap text-muted-foreground"
                    >
                      {formatFechaCorta(f)}
                    </th>
                  ))}
                  <th className="py-1.5 pl-2 text-right font-medium whitespace-nowrap text-muted-foreground">
                    Última
                  </th>
                </tr>
              </thead>
              <tbody>
                {cobertura.map((row) => (
                  <tr key={row.modulo}>
                    <td className="sticky left-0 z-10 bg-card py-1 pr-2 whitespace-nowrap">
                      <div className="leading-tight font-semibold">Módulo {row.modulo}</div>
                      <div className="max-w-[106px] truncate text-[11px] text-muted-foreground">
                        {formatVariedadesCortas(row.variedades)}
                      </div>
                    </td>
                    {fechas.map((f) => {
                      const hit = cellMap.get(`${row.modulo}|${f}`)
                      const intensity = hit
                        ? Math.round(Math.max(0.28, Math.min(1, hit.cantidad / maxVal)) * 100)
                        : 0
                      return (
                        <td key={f} className="p-0">
                          <button
                            type="button"
                            onMouseEnter={() =>
                              setSelectedCell({
                                modulo: row.modulo,
                                fecha: f,
                                semana: hit?.semana ?? null,
                                cantidad: hit?.cantidad ?? 0,
                              })
                            }
                            onFocus={() =>
                              setSelectedCell({
                                modulo: row.modulo,
                                fecha: f,
                                semana: hit?.semana ?? null,
                                cantidad: hit?.cantidad ?? 0,
                              })
                            }
                            onClick={() =>
                              setSelectedCell({
                                modulo: row.modulo,
                                fecha: f,
                                semana: hit?.semana ?? null,
                                cantidad: hit?.cantidad ?? 0,
                              })
                            }
                            aria-label={`Módulo ${row.modulo}, ${formatFechaHumana(f)}: ${
                              hit
                                ? `${formatEntero(hit.cantidad)} ${evaluacion.unidad}`
                                : 'sin evaluación'
                            }`}
                            className={cn(
                              'flex h-7 w-full min-w-[26px] cursor-pointer items-center justify-center rounded-md transition-transform focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none hover:scale-105',
                              !hit && 'border border-border/70 bg-background/60',
                            )}
                            style={
                              hit
                                ? {
                                    backgroundColor: `color-mix(in oklch, var(--chart-1) ${intensity}%, transparent)`,
                                  }
                                : undefined
                            }
                          >
                            {hit && <span className="size-1.5 rounded-full bg-foreground/55" />}
                          </button>
                        </td>
                      )
                    })}
                    <td
                      className={cn(
                        'metric-value py-1 pl-3 text-right whitespace-nowrap',
                        row.ultima_fecha ? 'font-medium text-foreground' : 'text-muted-foreground',
                      )}
                    >
                      {row.ultima_fecha ? formatFechaCorta(row.ultima_fecha) : 'Sin datos'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Leyenda + botón desplegable para tabla detallada */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Sin visita</span>
            <span className="size-3.5 rounded border bg-background" />
            <span
              className="size-3.5 rounded"
              style={{ backgroundColor: 'color-mix(in oklch, var(--chart-1) 35%, transparent)' }}
            />
            <span
              className="size-3.5 rounded"
              style={{ backgroundColor: 'color-mix(in oklch, var(--chart-1) 70%, transparent)' }}
            />
            <span className="size-3.5 rounded" style={{ backgroundColor: 'var(--chart-1)' }} />
            <span>Mayor volumen evaluado</span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowTable((prev) => !prev)}
            className="h-8 text-xs"
          >
            {showTable ? 'Ocultar detalle por módulo' : 'Ver detalle completo por módulo'}
          </Button>
        </div>

        {showTable && (
          <div className="overflow-x-auto pt-1">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="py-2.5 pr-3 text-left font-medium">Módulo</th>
                  <th className="px-3 py-2.5 text-left font-medium">Variedades</th>
                  <th className="px-3 py-2.5 text-right font-medium">Última semana</th>
                  <th className="px-3 py-2.5 text-right font-medium">Última evaluación</th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Total en campaña ({evaluacion.unidad})
                  </th>
                  <th className="py-2.5 pl-3 text-center font-medium">Situación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {cobertura.map((row) => (
                  <tr key={row.modulo}>
                    <td className="py-2.5 pr-3 font-semibold whitespace-nowrap">
                      Módulo {row.modulo}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {row.variedades.length > 0 ? row.variedades.join(', ') : '—'}
                    </td>
                    <td className="metric-value px-3 py-2.5 text-right">
                      {row.ultima_semana ? `Semana ${row.ultima_semana}` : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {formatFechaHumana(row.ultima_fecha)}
                    </td>
                    <td className="metric-value px-3 py-2.5 text-right font-medium">
                      {formatEntero(row.total_campana)}
                    </td>
                    <td className="py-2.5 pl-3 text-center whitespace-nowrap">
                      {row.estado === 'activo' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-700 dark:text-emerald-400">
                          <Check className="size-3.5" aria-hidden="true" /> Activo
                        </span>
                      ) : row.estado === 'sin_visita_reciente' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 font-medium text-amber-700 dark:text-amber-400">
                          <Clock className="size-3.5" aria-hidden="true" /> Sin visita reciente
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/15 px-2.5 py-0.5 font-medium text-destructive">
                          <AlertCircle className="size-3.5" aria-hidden="true" /> Sin evaluación
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
