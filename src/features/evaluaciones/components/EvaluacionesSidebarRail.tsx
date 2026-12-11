import {
  CheckSquare,
  Flower2,
  Leaf,
  RefreshCw,
  Scale,
  Scissors,
  Sprout,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type {
  ClaveEvaluacion,
  EvaluacionResumenItem,
  PreparacionModuloItem,
  VistaEvaluaciones,
} from '@/features/evaluaciones/types'

const EVAL_ICONS: Record<ClaveEvaluacion, LucideIcon> = {
  pesos: Scale,
  conteo: Flower2,
  peladas: Leaf,
  ciclos: RefreshCw,
  brotes: Sprout,
  poda: Scissors,
}

interface EvaluacionesSidebarRailProps {
  evaluaciones: EvaluacionResumenItem[]
  preparacion: PreparacionModuloItem[]
  totalModulos: number
  activeView: VistaEvaluaciones
  onSelectView: (view: VistaEvaluaciones) => void
}

export function EvaluacionesSidebarRail({
  evaluaciones,
  preparacion,
  totalModulos,
  activeView,
  onSelectView,
}: EvaluacionesSidebarRailProps) {
  const coreEvals = evaluaciones.filter((e) => e.group === 'core')
  const supportEvals = evaluaciones.filter((e) => e.group === 'support')
  const listosCount = preparacion.filter(
    (p) => p.plantas_censo > 0 && p.tiene_conteo && p.tiene_pesos && p.tiene_peladas,
  ).length
  const faltantes = preparacion.filter(
    (p) => !(p.plantas_censo > 0 && p.tiene_conteo && p.tiene_pesos && p.tiene_peladas),
  )
  const pctListos = totalModulos > 0 ? Math.round((listosCount / totalModulos) * 100) : 0

  function renderNavButton(
    id: VistaEvaluaciones,
    label: string,
    Icon: LucideIcon,
    badge: string,
    isOk: boolean,
  ) {
    const active = activeView === id
    return (
      <button
        key={id}
        type="button"
        onClick={() => onSelectView(id)}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex min-h-[38px] cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring',
          active
            ? 'bg-primary text-primary-foreground shadow-2xs'
            : 'text-foreground/80 hover:bg-secondary hover:text-foreground',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </span>
        <span
          className={cn(
            'metric-value shrink-0 rounded-md px-1.5 py-0.5 text-xs',
            active
              ? 'bg-primary-foreground/15 text-primary-foreground'
              : isOk
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
          )}
        >
          {badge}
        </span>
      </button>
    )
  }

  return (
    <aside aria-label="Selector de evaluaciones" className="space-y-4 lg:sticky lg:top-20">
      <div className="space-y-3 rounded-xl border bg-card p-2.5">
        <div>
          <p className="px-2.5 pb-1.5 text-xs font-medium text-muted-foreground">
            Esenciales para proyecciones
          </p>
          <div className="flex gap-1 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
            {coreEvals.map((ev) =>
              renderNavButton(
                ev.key,
                ev.nombre,
                EVAL_ICONS[ev.key],
                `${ev.modulos_cubiertos}/${totalModulos}`,
                ev.modulos_cubiertos >= Math.max(1, totalModulos - 1),
              ),
            )}
          </div>
        </div>

        <div className="hidden border-t pt-3 lg:block">
          <p className="px-2.5 pb-1.5 text-xs font-medium text-muted-foreground">
            Seguimiento agronómico
          </p>
          <div className="flex flex-col gap-1">
            {supportEvals.map((ev) =>
              renderNavButton(
                ev.key,
                ev.nombre,
                EVAL_ICONS[ev.key],
                `${ev.modulos_cubiertos}/${totalModulos}`,
                ev.modulos_cubiertos >= Math.max(1, totalModulos - 1),
              ),
            )}
          </div>
        </div>

        {/* Franja móvil para apoyo + consolidado */}
        <div className="border-t pt-2 lg:hidden">
          <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">
            Seguimiento agronómico y resumen
          </p>
          <div className="flex gap-1 overflow-x-auto pb-1">
            {supportEvals.map((ev) =>
              renderNavButton(
                ev.key,
                ev.nombre,
                EVAL_ICONS[ev.key],
                `${ev.modulos_cubiertos}/${totalModulos}`,
                ev.modulos_cubiertos >= Math.max(1, totalModulos - 1),
              ),
            )}
            {renderNavButton(
              'proyeccion',
              'Preparación Six-Week',
              CheckSquare,
              `${listosCount}/${totalModulos}`,
              listosCount >= Math.max(1, totalModulos - 1),
            )}
          </div>
        </div>

        <div className="hidden border-t pt-3 lg:block">
          <p className="px-2.5 pb-1.5 text-xs font-medium text-muted-foreground">
            Consolidado de campaña
          </p>
          <div className="flex flex-col gap-1">
            {renderNavButton(
              'proyeccion',
              'Preparación Six-Week',
              CheckSquare,
              `${listosCount}/${totalModulos}`,
              listosCount >= Math.max(1, totalModulos - 1),
            )}
          </div>
        </div>
      </div>

      {/* Tarjeta de estado rápido Six-Week */}
      <div className="hidden space-y-2 rounded-xl border bg-card p-3.5 lg:block">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium">Estado para Six-Week</span>
          <span className="metric-value font-semibold text-emerald-700 dark:text-emerald-400">
            {listosCount} / {totalModulos} listos
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full rounded-full bg-emerald-600 transition-all dark:bg-emerald-500"
            style={{ width: `${pctListos}%` }}
          />
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {faltantes.length === 0 ? (
            'Todos los módulos cuentan con los 4 insumos completos para proyectar.'
          ) : (
            <>
              Pendiente de completar:{' '}
              <strong className="text-foreground">
                {faltantes
                  .slice(0, 2)
                  .map((f) => `Módulo ${f.modulo}`)
                  .join(', ')}
              </strong>
              {faltantes.length > 2 ? ` y ${faltantes.length - 2} más` : ''}.
            </>
          )}
        </p>
      </div>
    </aside>
  )
}
