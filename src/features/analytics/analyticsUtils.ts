import type { LogCargaItem } from '@/features/auditoria/types'
import type { PreparacionModuloItem } from '@/features/evaluaciones/types'

export interface AnalyticsFilterState {
  modulo: number | null
  variedad: string | null
  tabla: string | null
}

export interface ModuleReadinessSummary {
  totalModulos: number
  listosSixWeek: number
  cosechaTotalTon: number
  pesoPromedioG: number | null
  plantasTotal: number
}

export function extractUniqueVarieties(modulos: PreparacionModuloItem[]): string[] {
  const set = new Set<string>()
  for (const m of modulos) {
    for (const v of m.variedades) {
      const clean = v.trim()
      if (clean) set.add(clean)
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'))
}

export function filterModules(
  modulos: PreparacionModuloItem[],
  filters: Pick<AnalyticsFilterState, 'modulo' | 'variedad'>,
): PreparacionModuloItem[] {
  return modulos.filter((m) => {
    if (filters.modulo != null && m.modulo !== filters.modulo) return false
    if (filters.variedad && !m.variedades.includes(filters.variedad)) return false
    return true
  })
}

export function filterBitacoraByTable(
  items: LogCargaItem[],
  tabla: string | null,
): LogCargaItem[] {
  if (!tabla) return items
  return items.filter((item) => item.tabla_destino === tabla)
}

export function countSixWeekInputs(m: PreparacionModuloItem): number {
  return (m.tiene_conteo ? 1 : 0) + (m.tiene_peladas ? 1 : 0) + (m.tiene_pesos ? 1 : 0)
}

export function summarizeModules(modulos: PreparacionModuloItem[]): ModuleReadinessSummary {
  let listosSixWeek = 0
  let cosechaTotalTon = 0
  let plantasTotal = 0
  let pesoSum = 0
  let pesoCount = 0

  for (const m of modulos) {
    if (countSixWeekInputs(m) === 3) listosSixWeek += 1
    cosechaTotalTon += Math.max(0, Number(m.cosecha_toneladas) || 0)
    plantasTotal += Math.max(0, Number(m.plantas_censo) || 0)
    if (typeof m.peso_promedio_g === 'number' && Number.isFinite(m.peso_promedio_g) && m.peso_promedio_g > 0) {
      pesoSum += m.peso_promedio_g
      pesoCount += 1
    }
  }

  return {
    totalModulos: modulos.length,
    listosSixWeek,
    cosechaTotalTon: Math.round(cosechaTotalTon * 100) / 100,
    pesoPromedioG: pesoCount > 0 ? Math.round((pesoSum / pesoCount) * 100) / 100 : null,
    plantasTotal,
  }
}
