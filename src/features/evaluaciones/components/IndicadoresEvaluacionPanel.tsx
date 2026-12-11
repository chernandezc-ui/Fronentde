import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDecimal, formatEntero } from '@/features/evaluaciones/formatters'
import { PesoBayaChart } from '@/features/evaluaciones/components/PesoBayaChart'
import type {
  ClaveEvaluacion,
  IndicadoresBrotes,
  IndicadoresCiclos,
  IndicadoresConteo,
  IndicadoresPayload,
  IndicadoresPeladas,
  IndicadoresPesos,
  IndicadoresPoda,
} from '@/features/evaluaciones/types'

interface IndicadoresEvaluacionPanelProps {
  clave: ClaveEvaluacion
  indicadores: IndicadoresPayload
}

const BAR_VARS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
]

export function IndicadoresEvaluacionPanel({
  clave,
  indicadores,
}: IndicadoresEvaluacionPanelProps) {
  if (clave === 'pesos') {
    return <PesoBayaChart data={indicadores as IndicadoresPesos} />
  }

  if (clave === 'conteo') {
    const d = indicadores as IndicadoresConteo
    const maxProm = Math.max(...d.estados.map((x) => x.promedio_por_punto), 1)
    return (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Desarrollo Fenológico por Punto</CardTitle>
            <CardDescription className="text-xs">
              Promedio de órganos por punto ordenados biológicamente desde yema hasta cosechable.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {d.estados.map((x, idx) => (
              <div key={x.estado} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium">{x.estado}</span>
                  <span className="metric-value text-muted-foreground">
                    <strong className="text-foreground">
                      {formatDecimal(x.promedio_por_punto, 1)}
                    </strong>{' '}
                    órganos/punto · {formatEntero(x.total_organos)} total
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(2, Math.round((x.promedio_por_punto / maxProm) * 100))}%`,
                      backgroundColor: BAR_VARS[idx % BAR_VARS.length],
                    }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Carga Fenológica por Módulo y Variedad</CardTitle>
            <CardDescription className="text-xs">
              Lotes con conteo activo en 2026 y densidad promedio de órganos por punto.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    <th className="py-2.5 pr-3 text-left font-medium">Módulo</th>
                    <th className="px-3 py-2.5 text-left font-medium">Variedad</th>
                    <th className="px-3 py-2.5 text-right font-medium">Órganos por punto</th>
                    <th className="py-2.5 pl-3 text-right font-medium">Total órganos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {d.lotes.map((r) => (
                    <tr key={`${r.modulo}-${r.variedad}`}>
                      <td className="py-2.5 pr-3 font-medium whitespace-nowrap">
                        Módulo {r.modulo}
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground">{r.variedad}</td>
                      <td className="metric-value px-3 py-2.5 text-right font-semibold">
                        {formatDecimal(r.promedio_por_punto, 1)}
                      </td>
                      <td className="metric-value py-2.5 pl-3 text-right text-muted-foreground">
                        {formatEntero(r.total_organos)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (clave === 'peladas') {
    const d = indicadores as IndicadoresPeladas
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Fruto Remanente en Peladas por Módulo</CardTitle>
          <CardDescription className="text-xs">
            Promedio de frutos remanentes por punto y volumen de muestras levantadas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="py-2.5 pr-3 text-left font-medium">Módulo</th>
                  <th className="px-3 py-2.5 text-left font-medium">Variedad</th>
                  <th className="px-3 py-2.5 text-right font-medium">Muestras evaluadas</th>
                  <th className="py-2.5 pl-3 text-right font-medium">
                    Frutos remanentes / punto
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {d.lotes.map((r) => (
                  <tr key={`${r.modulo}-${r.variedad}`}>
                    <td className="py-2.5 pr-3 font-medium whitespace-nowrap">Módulo {r.modulo}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">{r.variedad}</td>
                    <td className="metric-value px-3 py-2.5 text-right">
                      {formatEntero(r.muestras)}
                    </td>
                    <td className="metric-value py-2.5 pl-3 text-right font-semibold">
                      {formatDecimal(r.promedio_remanente, 1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (clave === 'ciclos') {
    const d = indicadores as IndicadoresCiclos
    const maxObs = Math.max(...d.estados.map((x) => x.observaciones), 1)
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Distribución de Etapas en Ciclos Fenológicos
          </CardTitle>
          <CardDescription className="text-xs">
            Observaciones recientes por estado fenológico y cantidad de módulos cubiertos.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
          {d.estados.map((x, idx) => (
            <div key={x.estado} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-medium">{x.estado}</span>
                <span className="metric-value text-muted-foreground">
                  {formatEntero(x.observaciones)} observaciones · {x.modulos} módulos
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(4, Math.round((x.observaciones / maxObs) * 100))}%`,
                    backgroundColor: BAR_VARS[idx % BAR_VARS.length],
                  }}
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    )
  }

  if (clave === 'brotes') {
    const d = indicadores as IndicadoresBrotes
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Desarrollo Vegetativo por Piso de Planta</CardTitle>
          <CardDescription className="text-xs">
            Promedio de brotes evaluados según piso vegetativo y tipo de tallo.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="py-2.5 pr-3 text-left font-medium">Piso vegetativo</th>
                  <th className="px-3 py-2.5 text-left font-medium">Tipo de tallo</th>
                  <th className="px-3 py-2.5 text-right font-medium">Plantas evaluadas</th>
                  <th className="px-3 py-2.5 text-right font-medium">Promedio de brotes</th>
                  <th className="py-2.5 pl-3 text-right font-medium">Brotes contados</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {d.pisos.map((r) => (
                  <tr key={`${r.piso}-${r.tipo_tallo}`}>
                    <td className="py-2.5 pr-3 font-medium">{r.piso}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">{r.tipo_tallo}</td>
                    <td className="metric-value px-3 py-2.5 text-right">
                      {formatEntero(r.plantas_evaluadas)}
                    </td>
                    <td className="metric-value px-3 py-2.5 text-right font-semibold">
                      {formatDecimal(r.promedio_brotes, 1)}
                    </td>
                    <td className="metric-value py-2.5 pl-3 text-right text-muted-foreground">
                      {formatEntero(r.total_brotes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    )
  }

  // Ciclo de Poda
  const d = indicadores as IndicadoresPoda
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Estructura Productiva de Poda por Módulo</CardTitle>
        <CardDescription className="text-xs">
          Parámetros físicos promedio medidos en campo al cierre de poda.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-muted-foreground">
                <th className="py-2.5 pr-3 text-left font-medium">Módulo</th>
                <th className="px-3 py-2.5 text-left font-medium">Variedad</th>
                <th className="px-3 py-2.5 text-right font-medium">Plantas evaluadas</th>
                <th className="px-3 py-2.5 text-right font-medium">Tallos / planta</th>
                <th className="px-3 py-2.5 text-right font-medium">Longitud (cm)</th>
                <th className="px-3 py-2.5 text-right font-medium">Diámetro (mm)</th>
                <th className="py-2.5 pl-3 text-right font-medium">Altura poda (cm)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {d.lotes.map((r) => (
                <tr key={`${r.modulo}-${r.variedad}`}>
                  <td className="py-2.5 pr-3 font-medium whitespace-nowrap">Módulo {r.modulo}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{r.variedad}</td>
                  <td className="metric-value px-3 py-2.5 text-right">
                    {formatEntero(r.plantas_evaluadas)}
                  </td>
                  <td className="metric-value px-3 py-2.5 text-right font-semibold">
                    {formatDecimal(r.tallos_planta, 1)}
                  </td>
                  <td className="metric-value px-3 py-2.5 text-right">
                    {formatDecimal(r.longitud_cm, 1)}
                  </td>
                  <td className="metric-value px-3 py-2.5 text-right">
                    {formatDecimal(r.diametro_mm, 2)}
                  </td>
                  <td className="metric-value py-2.5 pl-3 text-right">
                    {formatDecimal(r.altura_cm, 1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
