import { AlertCircle, Check } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDecimal, formatEntero, formatFechaCorta } from '@/features/evaluaciones/formatters'
import type { PreparacionModuloItem } from '@/features/evaluaciones/types'

interface PreparacionSixWeekViewProps {
  preparacion: PreparacionModuloItem[]
  moduloFilter: number | null
}

function CeldaEstadoInsumo({ ok, detalle }: { ok: boolean; detalle: string }) {
  if (!ok) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/12 px-2 py-0.5 text-xs font-medium text-destructive">
        <AlertCircle className="size-3.5" aria-hidden="true" /> Pendiente
      </span>
    )
  }
  return (
    <div className="inline-flex flex-col items-end">
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <Check className="size-3.5" aria-hidden="true" /> Listo
      </span>
      <span className="metric-value text-xs text-muted-foreground">{detalle}</span>
    </div>
  )
}

export function PreparacionSixWeekView({
  preparacion,
  moduloFilter,
}: PreparacionSixWeekViewProps) {
  const rows = moduloFilter
    ? preparacion.filter((p) => p.modulo === moduloFilter)
    : preparacion

  const listosCount = rows.filter(
    (r) => r.plantas_censo > 0 && r.tiene_conteo && r.tiene_pesos && r.tiene_peladas,
  ).length
  const totalPlantas = rows.reduce((acc, r) => acc + r.plantas_censo, 0)
  const totalToneladas = rows.reduce((acc, r) => acc + r.cosecha_toneladas, 0)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-muted-foreground">Módulos listos para proyectar</p>
            <p className="metric-value mt-1.5 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              {listosCount} de {rows.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Con Censo, Conteo, Peso de Baya y Peladas
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-muted-foreground">Población productiva censada</p>
            <p className="metric-value mt-1.5 text-2xl font-bold">
              {(totalPlantas / 1e6).toFixed(2)} M plantas
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {formatEntero(totalPlantas)} plantas activas en campaña 25/26
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-muted-foreground">Cosecha real acumulada</p>
            <p className="metric-value mt-1.5 text-2xl font-bold">
              {formatDecimal(totalToneladas, 1)} t
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Base real para contrastar el pronóstico
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Preparación de Insumos para Proyección Six-Week
          </CardTitle>
          <CardDescription className="text-xs">
            Comprueba qué módulos cuentan con las 4 evaluaciones esenciales al día antes de correr el pronóstico.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="py-2.5 pr-3 text-left font-medium">Módulo y variedades</th>
                  <th className="px-3 py-2.5 text-right font-medium">Censo de Plantas</th>
                  <th className="px-3 py-2.5 text-right font-medium">Conteo de Fruta</th>
                  <th className="px-3 py-2.5 text-right font-medium">Peso de Baya</th>
                  <th className="px-3 py-2.5 text-right font-medium">Peladas</th>
                  <th className="px-3 py-2.5 text-right font-medium">Cosecha real</th>
                  <th className="py-2.5 pl-3 text-center font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {rows.map((r) => {
                  const okCount = [
                    r.plantas_censo > 0,
                    r.tiene_conteo,
                    r.tiene_pesos,
                    r.tiene_peladas,
                  ].filter(Boolean).length
                  const completo = okCount === 4
                  return (
                    <tr key={r.modulo} className="hover:bg-secondary/35">
                      <td className="py-3 pr-3">
                        <div className="font-semibold">Módulo {r.modulo}</div>
                        <div className="text-xs text-muted-foreground">
                          {r.variedades.length > 0 ? r.variedades.join(', ') : '—'}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <CeldaEstadoInsumo
                          ok={r.plantas_censo > 0}
                          detalle={`${formatEntero(r.plantas_censo)} pl.`}
                        />
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <CeldaEstadoInsumo
                          ok={r.tiene_conteo}
                          detalle={formatFechaCorta(r.ultima_conteo)}
                        />
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <CeldaEstadoInsumo
                          ok={r.tiene_pesos}
                          detalle={
                            r.peso_promedio_g != null
                              ? `${formatDecimal(r.peso_promedio_g, 2)} g · ${formatFechaCorta(r.ultima_pesos)}`
                              : '—'
                          }
                        />
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <CeldaEstadoInsumo
                          ok={r.tiene_peladas}
                          detalle={formatFechaCorta(r.ultima_peladas)}
                        />
                      </td>
                      <td className="metric-value px-3 py-3 text-right font-medium whitespace-nowrap">
                        {formatDecimal(r.cosecha_toneladas, 1)} t
                      </td>
                      <td className="py-3 pl-3 text-center whitespace-nowrap">
                        {completo ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 font-medium text-emerald-700 dark:text-emerald-400">
                            <Check className="size-3.5" aria-hidden="true" /> Completo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 font-medium text-amber-700 dark:text-amber-400">
                            <AlertCircle className="size-3.5" aria-hidden="true" /> Faltan{' '}
                            {4 - okCount}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
