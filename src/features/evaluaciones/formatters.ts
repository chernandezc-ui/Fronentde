const MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const

export function formatEntero(val: number | null | undefined): string {
  if (val == null || Number.isNaN(val)) return '—'
  return Math.round(val).toLocaleString('es-PE')
}

export function formatDecimal(val: number | null | undefined, digits = 2): string {
  if (val == null || Number.isNaN(val)) return '—'
  return val.toLocaleString('es-PE', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function formatFechaHumana(iso: string | null | undefined): string {
  if (!iso || iso.length < 10) return 'Sin datos'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return iso
  return `${d} ${MONTHS_ES[m - 1] ?? ''} ${y}`
}

export function formatFechaCorta(iso: string | null | undefined): string {
  if (!iso || iso.length < 10) return '—'
  const [, m, d] = iso.slice(0, 10).split('-').map(Number)
  if (!m || !d) return iso
  return `${d} ${MONTHS_ES[m - 1] ?? ''}`
}

export function formatVariedadesCortas(variedades: string[]): string {
  if (!variedades || variedades.length === 0) return 'Sin variedad'
  if (variedades.length === 1) return variedades[0]
  return `${variedades[0]} +${variedades.length - 1}`
}

export function formatHoraActualizacion(iso: string | null | undefined): string {
  if (!iso) return 'Actualizado'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Actualizado'
  return d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })
}
