import { AlertTriangle, ArrowRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import { Button } from '@/components/ui/button'
import type { RunnerReadyResponse, TelemetriaSsePayload } from '@/features/dashboard/dashboardApi'
import { formatDuration } from '@/shared/lib/format'

interface RunnerAlertBannerProps {
  runner?: RunnerReadyResponse
  telemetry?: TelemetriaSsePayload | null
}

/**
 * Alerta global compacta mostrada en el AppShell cuando el heartbeat del runner
 * expira (`runner_caido`) o el lock de ejecución está vencido (`lock_vencido`).
 */
export function RunnerAlertBanner({ runner, telemetry }: RunnerAlertBannerProps) {
  const navigate = useNavigate()

  const estadoRunner = (runner?.estado || telemetry?.runner_estado || '').toLowerCase()
  const esCaido = estadoRunner === 'runner_caido' || telemetry?.runner_vivo === false
  const esLockVencido = estadoRunner === 'lock_vencido'

  if (!esCaido && !esLockVencido) {
    return null
  }

  const segsSinLatido =
    runner?.control_plane?.worker?.segundos_desde_heartbeat ??
    telemetry?.runner_segundos_sin_latido ??
    runner?.control_plane?.lock?.segundos_desde_heartbeat ??
    null

  const titulo = esLockVencido
    ? 'Lock del runner ETL vencido'
    : 'Runner ETL sin heartbeat (caído o detenido)'

  const detalle = segsSinLatido != null && segsSinLatido > 0
    ? `Sin señal hace ${formatDuration(segsSinLatido)}. Las corridas encoladas no avanzarán hasta reiniciar el runner.`
    : 'El proceso worker del ETL no está reportando latido. Revisa el Monitor ETL o reinicia el servicio.'

  return (
    <div
      role="alert"
      className="border-b border-destructive/30 bg-destructive/10 px-4 py-2 text-destructive sm:px-6"
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span className="font-semibold">{titulo}:</span>
          <span className="truncate text-destructive/90">{detalle}</span>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 shrink-0 border-destructive/40 bg-background/80 text-xs text-destructive hover:bg-destructive/15 hover:text-destructive"
          onClick={() => navigate('/etl')}
        >
          <span>Ir a Monitor ETL</span>
          <ArrowRight className="ml-1 size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
