import { Activity, DatabaseZap, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { isEndpointNotImplementedError } from '@/shared/api/endpoints'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { formatIdTiempo } from '../proyeccionesUtils'
import { formatBiasLabel, formatPct, formatSignedPct } from '../seguimientoUtils'
import {
  useCuarentenaSixWeekQuery,
  useIncidenciasDatosProyeccionQuery,
  usePrecisionProyeccionQuery,
} from '../useSeguimientoQueries'
import type {
  FiltrosProyeccionUrl,
  IntegridadProyeccion,
  KpisProyeccion,
  SeguimientoSubTab,
} from '../types'
import { SeguimientoDatosPanel } from './SeguimientoDatosPanel'
import { SeguimientoPrecisionPanel } from './SeguimientoPrecisionPanel'

interface ProyeccionesSeguimientoViewProps {
  subvista: SeguimientoSubTab
  onSubvistaChange: (next: SeguimientoSubTab) => void
  fechas: number[]
  effectiveFecha: number | null
  filters: FiltrosProyeccionUrl
  opciones: {
    fundos: string[]
    modulos: string[]
    variedades: string[]
    condiciones: string[]
  }
  integridad: IntegridadProyeccion | undefined
  isLoadingIntegridad: boolean
  activeRunKpis: KpisProyeccion | undefined
  onFechaChange: (val: string) => void
  onFundoChange: (val: string) => void
  onModuloChange: (val: string) => void
  onVariedadChange: (val: string) => void
  onCondicionChange: (val: string) => void
  onResetFilters: () => void
}

export function ProyeccionesSeguimientoView({
  subvista,
  onSubvistaChange,
  fechas,
  effectiveFecha,
  filters,
  opciones,
  integridad,
  isLoadingIntegridad,
  activeRunKpis,
  onFechaChange,
  onFundoChange,
  onModuloChange,
  onVariedadChange,
  onCondicionChange,
  onResetFilters,
}: ProyeccionesSeguimientoViewProps) {
  const queryParams = {
    idTiempo: effectiveFecha,
    fundo: filters.fundo,
    modulo: filters.modulo,
    variedad: filters.variedad,
    condicion: filters.condicion,
  }

  const precisionQuery = usePrecisionProyeccionQuery(queryParams, effectiveFecha !== null)
  const incidenciasQuery = useIncidenciasDatosProyeccionQuery(queryParams, effectiveFecha !== null)
  const cuarentenaQuery = useCuarentenaSixWeekQuery(true)

  const fuentesOk = integridad
    ? [integridad.conteo, integridad.peladas, integridad.pesos].filter(Boolean).length
    : null

  const precisionPending =
    precisionQuery.isError && isEndpointNotImplementedError(precisionQuery.error)
  const incidenciasPending =
    incidenciasQuery.isError && isEndpointNotImplementedError(incidenciasQuery.error)

  const hasFilters = Boolean(
    filters.fundo || filters.modulo || filters.variedad || filters.condicion,
  )

  return (
    <div className="space-y-4">
      {/* Barra de alcance compartido */}
      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Alcance del seguimiento de errores
            </h2>
            <p className="text-xs text-muted-foreground">
              Filtra el corte y la unidad operativa para auditar tanto la precisión Proyectado vs. Real como los errores de insumos.
            </p>
          </div>
          {hasFilters && (
            <Button type="button" variant="ghost" size="sm" onClick={onResetFilters}>
              <RotateCcw className="size-3.5" />
              Limpiar filtros
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <label className="space-y-1 text-xs">
            <span className="font-medium text-muted-foreground">Fecha de corte</span>
            <select
              aria-label="Fecha de corte seguimiento"
              value={effectiveFecha ?? ''}
              onChange={(e) => onFechaChange(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
            >
              {fechas.length === 0 && <option value="">Sin cortes disponibles</option>}
              {fechas.map((f) => (
                <option key={f} value={f}>
                  {formatIdTiempo(f)}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-muted-foreground">Fundo</span>
            <select
              aria-label="Filtrar seguimiento por fundo"
              value={filters.fundo}
              onChange={(e) => onFundoChange(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
            >
              <option value="">Todos los fundos</option>
              {opciones.fundos.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-muted-foreground">Módulo</span>
            <select
              aria-label="Filtrar seguimiento por módulo"
              value={filters.modulo}
              onChange={(e) => onModuloChange(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
            >
              <option value="">Todos los módulos</option>
              {opciones.modulos.map((opt) => (
                <option key={opt} value={opt}>
                  Módulo {opt}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-muted-foreground">Variedad</span>
            <select
              aria-label="Filtrar seguimiento por variedad"
              value={filters.variedad}
              onChange={(e) => onVariedadChange(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
            >
              <option value="">Todas las variedades</option>
              {opciones.variedades.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-muted-foreground">Condición</span>
            <select
              aria-label="Filtrar seguimiento por condición"
              value={filters.condicion}
              onChange={(e) => onCondicionChange(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
            >
              <option value="">Todas las condiciones</option>
              {opciones.condiciones.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {/* Franja ejecutiva de los 2 pilares */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Activity className="size-4 text-primary" />
            <div>
              <p className="text-xs font-semibold text-foreground">
                Pilar 1 · Precisión de proyecciones
              </p>
              <p className="text-[11px] text-muted-foreground">
                {precisionPending
                  ? 'Contrato listo · pendiente endpoint /precision'
                  : precisionQuery.data
                    ? `WAPE ${formatPct(precisionQuery.data.resumen.wape_pct)} · Sesgo ${formatSignedPct(precisionQuery.data.resumen.bias_pct)} (${formatBiasLabel(precisionQuery.data.resumen.direccion_sesgo)})`
                    : 'Contraste Proyectado vs. Cosecha Real (SAP)'}
              </p>
            </div>
          </div>
          {precisionQuery.data ? (
            <StatusBadge
              label={`${formatPct(precisionQuery.data.resumen.pct_dentro_banda, 0)} en banda`}
              tone={
                precisionQuery.data.resumen.estado_calibracion === 'ok'
                  ? 'ok'
                  : precisionQuery.data.resumen.estado_calibracion === 'warning'
                    ? 'warning'
                    : 'error'
              }
            />
          ) : (
            <StatusBadge label={precisionPending ? 'Pendiente API' : 'Consultando'} tone="neutral" />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex items-center gap-2.5">
            <DatabaseZap className="size-4 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="text-xs font-semibold text-foreground">
                Pilar 2 · Salud de datos y ejecución
              </p>
              <p className="text-[11px] text-muted-foreground">
                {fuentesOk !== null ? `Fuentes OK: ${fuentesOk}/3` : 'Verificando fuentes'} ·{' '}
                {cuarentenaQuery.data
                  ? `${cuarentenaQuery.data.registrosSixWeek.length} en Cuarentena Six-Week`
                  : 'Cuarentena MDM'}
                {!incidenciasPending && incidenciasQuery.data
                  ? ` · ${incidenciasQuery.data.unidades_sin_cobertura.length} sin cobertura`
                  : ''}
              </p>
            </div>
          </div>
          <StatusBadge
            label={
              (cuarentenaQuery.data?.registrosSixWeek.length ?? 0) > 0 || (fuentesOk !== null && fuentesOk < 3)
                ? 'Requiere atención'
                : 'Datos saludables'
            }
            tone={
              (cuarentenaQuery.data?.registrosSixWeek.length ?? 0) > 0 || (fuentesOk !== null && fuentesOk < 3)
                ? 'warning'
                : 'ok'
            }
          />
        </div>
      </div>

      {/* Pestañas de ambos enfoques */}
      <Tabs
        value={subvista}
        onValueChange={(val) => onSubvistaChange(val === 'datos' ? 'datos' : 'precision')}
      >
        <TabsList>
          <TabsTrigger value="precision">
            <Activity className="size-3.5" />
            Precisión (Proyectado vs. Real)
          </TabsTrigger>
          <TabsTrigger value="datos">
            <DatabaseZap className="size-3.5" />
            Salud de datos y ejecución
            {(cuarentenaQuery.data?.registrosSixWeek.length ?? 0) > 0 && (
              <span className="ml-1 rounded-full bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                {cuarentenaQuery.data?.registrosSixWeek.length}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="precision" className="mt-4">
          <SeguimientoPrecisionPanel
            data={precisionQuery.data}
            isLoading={precisionQuery.isLoading}
            isError={precisionQuery.isError}
            error={precisionQuery.error}
            onRetry={() => void precisionQuery.refetch()}
          />
        </TabsContent>

        <TabsContent value="datos" className="mt-4">
          <SeguimientoDatosPanel
            integridad={integridad}
            isLoadingIntegridad={isLoadingIntegridad}
            activeRunKpis={activeRunKpis}
            cuarentenaData={cuarentenaQuery.data}
            isLoadingCuarentena={cuarentenaQuery.isLoading}
            isErrorCuarentena={cuarentenaQuery.isError}
            errorCuarentena={cuarentenaQuery.error}
            onRetryCuarentena={() => void cuarentenaQuery.refetch()}
            incidenciasData={incidenciasQuery.data}
            isLoadingIncidencias={incidenciasQuery.isLoading}
            isErrorIncidencias={incidenciasQuery.isError}
            errorIncidencias={incidenciasQuery.error}
            onRetryIncidencias={() => void incidenciasQuery.refetch()}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
