import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArchiveX,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCopy,
  Copy,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { ApiErrorBanner } from '@/shared/components/ApiErrorBanner'
import { StatusBadge } from '@/shared/components/StatusBadge'
import { formatDateTime } from '@/shared/lib/format'
import {
  isRecordPending,
  mapCuarentenaEstadoTone,
  rechazarCuarentenaSchema,
  resolverCuarentenaSchema,
  toRechazarPayload,
  toResolverPayload,
  type RechazarCuarentenaFormValues,
  type ResolverCuarentenaFormValues,
} from '../cuarentenaUtils'
import {
  useCuarentenaContexto,
  useRechazarCuarentenaMutation,
  useResolverCuarentenaMutation,
} from '../useCuarentenaQueries'
import type {
  ParClaveValorCuarentena,
  RegistroCuarentena,
  TipoErrorCuarentena,
} from '../types'

type SolverTab = 'resolver' | 'rechazar'

interface ResolveQuarantineSheetProps {
  record: RegistroCuarentena | null
  open: boolean
  onOpenChange: (open: boolean) => void
  canManageMdm: boolean
  userRoleLabel: string
  onOpenReinjectionForTable?: (tabla: string) => void
}

const COLS_TECNICAS_OCULTAS = new Set([
  'ESTADO_CARGA',
  'FECHA_SISTEMA',
  'FECHA_CARGA',
  'FECHA_INGESTA',
  'ID_LOTE',
  'HASH_REGISTRO',
])

const PRESETS_DESCARTE_CORTOS = [
  'Registro duplicado en origen',
  'Dato de prueba o carga inválida',
  'Error irrecuperable en archivo fuente',
] as const

const ETIQUETA_CAMPO: Record<string, string> = {
  id_geografia: 'Geografía',
  id_tiempo: 'Fecha',
  id_variedad: 'Variedad',
  id_condicion_cultivo: 'Condición',
  id_condicion: 'Condición',
  id_personal: 'Operario',
  id_campana: 'Campaña',
}

function friendlyFieldLabel(campo: string): string {
  const mapped = ETIQUETA_CAMPO[campo.trim().toLowerCase()]
  if (mapped) return mapped
  return campo.replace(/_/g, ' ')
}

function copyToClipboard(text: string, label: string) {
  void navigator.clipboard.writeText(text)
  toast.success(`${label} copiado`)
}

function clasificarLocal(record: RegistroCuarentena): {
  tipo: TipoErrorCuarentena
  columnas: string[]
  pares: ParClaveValorCuarentena[]
} {
  const m = (record.motivo || '').toLowerCase()
  const col = (record.columna_origen || '').trim()
  const val = (record.valor_raw || '').trim()

  let tipo: TipoErrorCuarentena = 'HOMOLOGACION'
  if (m.includes('duplicad')) {
    tipo = 'DUPLICADO'
  } else if (
    ['geograf', 'cama', 'modulo', 'módulo', 'turno', 'submodulo', 'personal', 'operario', 'dni', 'campa'].some(
      (kw) => m.includes(kw) || col.toLowerCase().includes(kw),
    )
  ) {
    tipo = 'GEOGRAFIA_MAESTRO'
  } else if (
    ['nulo', 'null', 'vacío', 'vacio', 'rango', 'negativ', 'fecha', 'formato', 'numér', 'numer', 'mayor', 'menor', 'regla', 'inválid', 'invalid'].some(
      (kw) => m.includes(kw),
    )
  ) {
    tipo = 'REGLA_DQ'
  }

  const columnas = col
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
  const valores = val.includes('|')
    ? val.split('|').map((v) => v.trim())
    : val
      ? [val]
      : []

  const pares: ParClaveValorCuarentena[] = []
  const total = Math.max(columnas.length, valores.length)
  for (let i = 0; i < total; i += 1) {
    pares.push({
      campo: columnas[i] ?? `Campo #${i + 1}`,
      valor: valores[i] ?? '—',
    })
  }

  return { tipo, columnas, pares }
}

const DIAGNOSTICO_CONFIG: Record<
  TipoErrorCuarentena,
  {
    badge: string
    badgeTone: string
    titulo: string
    subtitulo: (tabla: string) => string
    defaultTab: SolverTab
    placeholderCanonico: (columna: string) => string
  }
> = {
  DUPLICADO: {
    badge: 'Duplicado',
    badgeTone: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-300',
    titulo: 'Fila duplicada detectada',
    subtitulo: (tabla) =>
      `Esta fila de ${tabla} repite una clave ya cargada. Compárala con la original y descártala si es copia.`,
    defaultTab: 'rechazar',
    placeholderCanonico: () => 'Solo si necesitas forzar un valor manual…',
  },
  GEOGRAFIA_MAESTRO: {
    badge: 'Maestro faltante',
    badgeTone: 'border-sky-500/30 bg-sky-500/10 text-sky-600 dark:text-sky-300',
    titulo: 'Referencia no encontrada en maestros',
    subtitulo: (tabla) =>
      `No existe la geografía u operario indicado en ${tabla}. Homologa si fue un error de escritura o créalo en Maestros.`,
    defaultTab: 'resolver',
    placeholderCanonico: (col) => `Valor oficial para ${friendlyFieldLabel(col)}…`,
  },
  REGLA_DQ: {
    badge: 'Regla de calidad',
    badgeTone: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300',
    titulo: 'Dato fuera de regla de calidad',
    subtitulo: (tabla) =>
      `Un campo de ${tabla} incumplió la validación (nulo, formato o rango). Revisa la fila antes de descartar.`,
    defaultTab: 'rechazar',
    placeholderCanonico: (col) => `Valor corregido para ${friendlyFieldLabel(col)}…`,
  },
  HOMOLOGACION: {
    badge: 'Catálogo',
    badgeTone: 'border-violet-500/30 bg-violet-500/10 text-violet-600 dark:text-violet-300',
    titulo: 'Valor no reconocido en catálogo',
    subtitulo: (tabla) =>
      `El texto recibido en ${tabla} no coincide con el catálogo oficial. Indica el valor canónico correcto.`,
    defaultTab: 'resolver',
    placeholderCanonico: (col) => `Valor canónico para ${friendlyFieldLabel(col)}…`,
  },
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return '—'
  if (typeof val === 'boolean') return val ? 'Sí' : 'No'
  return String(val)
}

export function ResolveQuarantineSheet({
  record,
  open,
  onOpenChange,
  canManageMdm,
  userRoleLabel,
  onOpenReinjectionForTable,
}: ResolveQuarantineSheetProps) {
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState<SolverTab>('resolver')
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [showTechCols, setShowTechCols] = useState(false)
  const [submitError, setSubmitError] = useState<unknown>(null)

  const resolverMutation = useResolverCuarentenaMutation()
  const rechazarMutation = useRechazarCuarentenaMutation()

  const contextoQuery = useCuarentenaContexto(
    record?.id_registro ?? null,
    open && Boolean(record),
  )

  const localInfo = useMemo(
    () => (record ? clasificarLocal(record) : null),
    [record],
  )

  const ctx = contextoQuery.data?.contexto ?? null
  const tipoError: TipoErrorCuarentena = useMemo(() => {
    const raw = (ctx?.tipo_error || localInfo?.tipo || 'HOMOLOGACION').toUpperCase()
    if (raw === 'DUPLICADO' || raw === 'GEOGRAFIA_MAESTRO' || raw === 'REGLA_DQ') {
      return raw
    }
    return 'HOMOLOGACION'
  }, [ctx?.tipo_error, localInfo?.tipo])

  const diag = DIAGNOSTICO_CONFIG[tipoError]
  const paresClaveValor = ctx?.pares_clave_valor?.length
    ? ctx.pares_clave_valor
    : localInfo?.pares ?? []

  const resolverForm = useForm<ResolverCuarentenaFormValues>({
    resolver: zodResolver(resolverCuarentenaSchema),
    defaultValues: { valor_canonico: '', comentario: '' },
  })

  const rechazarForm = useForm<RechazarCuarentenaFormValues>({
    resolver: zodResolver(rechazarCuarentenaSchema),
    defaultValues: { motivo: '' },
  })

  const valorCanonicoVal = useWatch({ control: resolverForm.control, name: 'valor_canonico' })
  const comentarioVal = useWatch({ control: resolverForm.control, name: 'comentario' })
  const motivoVal = useWatch({ control: rechazarForm.control, name: 'motivo' })

  const sessionKey = open && record ? `${record.tabla_origen}::${record.id_registro}` : ''
  const [prevSessionKey, setPrevSessionKey] = useState(sessionKey)

  if (prevSessionKey !== sessionKey) {
    setPrevSessionKey(sessionKey)
    if (sessionKey && localInfo) {
      setActiveTab(DIAGNOSTICO_CONFIG[localInfo.tipo].defaultTab)
      setConfirmDiscard(false)
      setShowTechCols(false)
      setSubmitError(null)
    }
  }

  useEffect(() => {
    if (!open || !record || !localInfo) return
    const defaultMotivo =
      localInfo.tipo === 'DUPLICADO'
        ? 'Registro duplicado confirmado (la fila original ya fue procesada).'
        : localInfo.tipo === 'REGLA_DQ' && record.motivo
          ? `Descartado por regla de calidad: ${record.motivo}`
          : ''

    resolverForm.reset({
      valor_canonico: record.valor_corregido ?? '',
      comentario: '',
    })
    rechazarForm.reset({ motivo: defaultMotivo })
  }, [open, record, localInfo, resolverForm, rechazarForm])

  const isPending = record ? isRecordPending(record.estado) : false
  const isSubmitting = resolverMutation.isPending || rechazarMutation.isPending

  const { columnasVisibles, totalTecnicasOcultas, resaltadasSet } = useMemo(() => {
    const fila = ctx?.fila_bronce
    if (!fila) {
      return {
        columnasVisibles: [] as string[],
        totalTecnicasOcultas: 0,
        resaltadasSet: new Set<string>(),
      }
    }
    const todas = Object.keys(fila)
    const resaltadas = new Set(ctx?.columnas_resaltadas_bronce ?? [])
    const pk = ctx?.columna_pk_bronce
    const tecnicas = todas.filter(
      (c) => c !== pk && !resaltadas.has(c) && COLS_TECNICAS_OCULTAS.has(c.toUpperCase()),
    )
    const filtradas = showTechCols
      ? todas
      : todas.filter((c) => !tecnicas.includes(c))

    const ordenadas = [
      ...(pk && filtradas.includes(pk) ? [pk] : []),
      ...filtradas.filter((c) => c !== pk && resaltadas.has(c)),
      ...filtradas.filter((c) => c !== pk && !resaltadas.has(c)),
    ]
    return {
      columnasVisibles: ordenadas,
      totalTecnicasOcultas: tecnicas.length,
      resaltadasSet: resaltadas,
    }
  }, [ctx?.fila_bronce, ctx?.columnas_resaltadas_bronce, ctx?.columna_pk_bronce, showTechCols])

  const handleCopyRawAsBase = () => {
    if (!record) return
    resolverForm.setValue('valor_canonico', record.valor_raw.trim(), {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    })
    resolverForm.setFocus('valor_canonico')
  }

  const handleResolverSubmit = resolverForm.handleSubmit(async (values) => {
    if (!record) return
    setSubmitError(null)
    try {
      await resolverMutation.mutateAsync({
        tablaOrigen: record.tabla_origen,
        idRegistro: record.id_registro,
        payload: toResolverPayload(values),
      })
      onOpenChange(false)
    } catch (err) {
      setSubmitError(err)
    }
  })

  const handleRechazarSubmit = rechazarForm.handleSubmit(async (values) => {
    if (!record || !confirmDiscard) return
    setSubmitError(null)
    try {
      await rechazarMutation.mutateAsync({
        tablaOrigen: record.tabla_origen,
        idRegistro: record.id_registro,
        payload: toRechazarPayload(values),
      })
      onOpenChange(false)
    } catch (err) {
      setSubmitError(err)
    }
  })

  const primeraColumna = localInfo?.columnas[0] ?? record?.columna_origen ?? ''
  const formId = activeTab === 'resolver' ? 'quarantine-resolve-form' : 'quarantine-discard-form'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-[920px]">
        {record ? (
          <>
            {/* ── Cabecera limpia y fija ── */}
            <DialogHeader className="shrink-0 space-y-1.5 border-b bg-muted/20 px-6 py-4 pr-12 text-left">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle className="text-base font-semibold tracking-tight">
                  {diag.titulo}
                </DialogTitle>
                <Badge variant="outline" className={cn('text-[11px] font-medium', diag.badgeTone)}>
                  {diag.badge}
                </Badge>
                <StatusBadge
                  label={record.estado}
                  tone={mapCuarentenaEstadoTone(record.estado)}
                  showDot
                />
              </div>

              <DialogDescription className="text-xs leading-relaxed text-muted-foreground">
                {diag.subtitulo(record.tabla_origen)}
              </DialogDescription>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 font-mono text-[11px] text-muted-foreground">
                <span>Cuarentena #{record.id_registro}</span>
                <span>·</span>
                <span className="text-foreground/85">{record.tabla_origen}</span>
                {record.id_registro_origen !== null && (
                  <>
                    <span>·</span>
                    <span>Origen #{record.id_registro_origen}</span>
                  </>
                )}
                {record.fecha_ingreso && (
                  <>
                    <span>·</span>
                    <span>{formatDateTime(record.fecha_ingreso)}</span>
                  </>
                )}
              </div>
            </DialogHeader>

            {/* ── Cuerpo con scroll limpio ── */}
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {/* 1. Resumen estructurado de campos clave (una sola tarjeta sobria) */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-foreground">
                    Datos del conflicto
                  </h3>
                  {record.motivo && (
                    <span className="truncate text-[11px] text-muted-foreground" title={record.motivo}>
                      {record.motivo}
                    </span>
                  )}
                </div>

                <div className="overflow-hidden rounded-lg border bg-card">
                  <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-3 lg:grid-cols-5">
                    {paresClaveValor.map((par, idx) => (
                      <div key={`${par.campo}-${idx}`} className="bg-card px-3.5 py-2.5">
                        <p className="truncate text-[11px] font-medium text-muted-foreground">
                          {friendlyFieldLabel(par.campo)}
                        </p>
                        <p className="mt-0.5 break-words text-xs font-semibold text-foreground">
                          {par.valor_legible ?? (
                            <span className="font-mono">{par.valor}</span>
                          )}
                        </p>
                        {par.valor_legible && (
                          <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                            ID {par.valor}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* 2. Comparación real en tabla Bronce */}
              <section className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-semibold text-foreground">
                      {tipoError === 'DUPLICADO'
                        ? 'Comparación en tabla de origen'
                        : 'Fila completa en tabla de origen'}
                    </h3>
                    {ctx?.tabla_bronce_resuelta && (
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {ctx.tabla_bronce_resuelta}
                      </span>
                    )}
                  </div>

                  {totalTecnicasOcultas > 0 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[11px] text-muted-foreground"
                      onClick={() => setShowTechCols((prev) => !prev)}
                    >
                      {showTechCols ? (
                        <EyeOff className="mr-1 size-3" />
                      ) : (
                        <Eye className="mr-1 size-3" />
                      )}
                      {showTechCols
                        ? 'Ocultar técnicas'
                        : `+${totalTecnicasOcultas} técnicas`}
                    </Button>
                  )}
                </div>

                {contextoQuery.isLoading ? (
                  <div className="space-y-2 rounded-lg border p-3">
                    <Skeleton className="h-5 w-full" />
                    <Skeleton className="h-7 w-full" />
                  </div>
                ) : ctx?.fila_bronce && columnasVisibles.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b bg-muted/40 text-[11px]">
                        <tr>
                          <th className="sticky left-0 z-10 whitespace-nowrap border-r bg-muted/90 px-3 py-2 font-semibold text-foreground">
                            Fila
                          </th>
                          {columnasVisibles.map((col) => {
                            const isHighlighted = resaltadasSet.has(col)
                            return (
                              <th
                                key={col}
                                className={cn(
                                  'whitespace-nowrap px-3 py-2 font-mono text-[11px] font-medium',
                                  isHighlighted
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : 'text-muted-foreground',
                                )}
                              >
                                {col}
                              </th>
                            )
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y font-mono text-[11px]">
                        {tipoError === 'DUPLICADO' && ctx.fila_original && (
                          <tr className="hover:bg-muted/20">
                            <td className="sticky left-0 z-10 whitespace-nowrap border-r bg-background px-3 py-2">
                              <span className="inline-flex items-center gap-1.5 font-sans text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                                <span className="size-1.5 rounded-full bg-emerald-500" />
                                Original
                              </span>
                            </td>
                            {columnasVisibles.map((col) => {
                              const isHighlighted = resaltadasSet.has(col)
                              return (
                                <td
                                  key={`orig-${col}`}
                                  className={cn(
                                    'whitespace-nowrap px-3 py-2',
                                    isHighlighted && 'bg-amber-500/10 font-semibold text-foreground',
                                  )}
                                >
                                  {formatCellValue(ctx.fila_original?.[col])}
                                </td>
                              )
                            })}
                          </tr>
                        )}

                        <tr className="hover:bg-muted/20">
                          <td className="sticky left-0 z-10 whitespace-nowrap border-r bg-background px-3 py-2">
                            <span className="inline-flex items-center gap-1.5 font-sans text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              <span className="size-1.5 rounded-full bg-rose-500" />
                              {tipoError === 'DUPLICADO' ? 'Duplicada' : 'Cuarentena'}
                            </span>
                          </td>
                          {columnasVisibles.map((col) => {
                            const isHighlighted = resaltadasSet.has(col)
                            return (
                              <td
                                key={`dup-${col}`}
                                className={cn(
                                  'whitespace-nowrap px-3 py-2',
                                  isHighlighted && 'bg-amber-500/15 font-semibold text-foreground',
                                )}
                              >
                                {formatCellValue(ctx.fila_bronce?.[col])}
                              </td>
                            )
                          })}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="rounded-lg border border-dashed px-3.5 py-2.5 text-xs text-muted-foreground">
                    La fila física en Bronce no está disponible para este registro. Usa los datos del conflicto mostrados arriba.
                  </p>
                )}
              </section>

              {/* 3. Sección de decisión */}
              {!isPending && (
                <Alert>
                  <Info className="size-4" />
                  <AlertTitle className="text-xs font-semibold">
                    Registro ya {record.estado.toLowerCase()}
                  </AlertTitle>
                  <AlertDescription className="text-xs">
                    {record.estado.toUpperCase() === 'RESUELTO'
                      ? `Homologado con "${record.valor_corregido || '—'}".`
                      : 'Descartado — no se reinyectará en Bronce.'}
                  </AlertDescription>
                </Alert>
              )}

              {isPending && !canManageMdm && (
                <Alert>
                  <Lock className="size-4" />
                  <AlertTitle className="text-xs font-semibold">Modo solo lectura</AlertTitle>
                  <AlertDescription className="text-xs">
                    Tu rol ({userRoleLabel}) permite inspeccionar, pero resolver o descartar requiere rol <strong>analista_mdm</strong>.
                  </AlertDescription>
                </Alert>
              )}

              {isPending && canManageMdm && (
                <section className="space-y-3 border-t pt-4">
                  {submitError !== null && (
                    <ApiErrorBanner
                      error={submitError}
                      title="No se pudo registrar la decisión"
                    />
                  )}

                  <Tabs
                    value={activeTab}
                    onValueChange={(value) => {
                      setActiveTab(value as SolverTab)
                      setSubmitError(null)
                    }}
                    className="space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <TabsList className="h-8 w-fit">
                        {tipoError === 'DUPLICADO' || tipoError === 'REGLA_DQ' ? (
                          <>
                            <TabsTrigger value="rechazar" className="gap-1.5 px-3 text-xs">
                              <ArchiveX className="size-3.5" />
                              Descartar
                            </TabsTrigger>
                            <TabsTrigger value="resolver" className="gap-1.5 px-3 text-xs">
                              <CheckCircle2 className="size-3.5" />
                              Homologar
                            </TabsTrigger>
                          </>
                        ) : (
                          <>
                            <TabsTrigger value="resolver" className="gap-1.5 px-3 text-xs">
                              <CheckCircle2 className="size-3.5" />
                              Homologar
                            </TabsTrigger>
                            <TabsTrigger value="rechazar" className="gap-1.5 px-3 text-xs">
                              <ArchiveX className="size-3.5" />
                              Descartar
                            </TabsTrigger>
                          </>
                        )}
                      </TabsList>

                      {tipoError === 'GEOGRAFIA_MAESTRO' && (
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => {
                              onOpenChange(false)
                              navigate('/maestros')
                            }}
                          >
                            Ir a Maestros
                            <ArrowUpRight className="ml-1 size-3" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => {
                              onOpenChange(false)
                              navigate('/operarios')
                            }}
                          >
                            Ir a Operarios
                            <ArrowUpRight className="ml-1 size-3" />
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* Tab: Homologar */}
                    <TabsContent value="resolver" className="m-0">
                      <form id="quarantine-resolve-form" onSubmit={handleResolverSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-2" noValidate>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <Label htmlFor="resolver-valor-canonico" className="text-xs">
                              Valor corregido ({friendlyFieldLabel(primeraColumna)}){' '}
                              <span className="text-destructive">*</span>
                            </Label>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-5 px-1.5 text-[11px] text-muted-foreground"
                              onClick={handleCopyRawAsBase}
                              disabled={isSubmitting}
                            >
                              <ClipboardCopy className="mr-1 size-3" />
                              Usar crudo
                            </Button>
                          </div>
                          <Input
                            id="resolver-valor-canonico"
                            placeholder={diag.placeholderCanonico(primeraColumna)}
                            autoComplete="off"
                            disabled={isSubmitting}
                            aria-invalid={Boolean(resolverForm.formState.errors.valor_canonico)}
                            {...resolverForm.register('valor_canonico')}
                          />
                          <div className="flex items-center justify-between text-[11px]">
                            {resolverForm.formState.errors.valor_canonico ? (
                              <span className="text-destructive">
                                {resolverForm.formState.errors.valor_canonico.message}
                              </span>
                            ) : (
                              <span className="text-muted-foreground">Listo para reinyectar en Bronce.</span>
                            )}
                            <span className="font-mono text-muted-foreground">
                              {(valorCanonicoVal ?? '').length}/200
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label htmlFor="resolver-comentario" className="text-xs">
                              Comentario (opcional)
                            </Label>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {(comentarioVal ?? '').length}/500
                            </span>
                          </div>
                          <Input
                            id="resolver-comentario"
                            placeholder="Justificación breve para auditoría…"
                            disabled={isSubmitting}
                            {...resolverForm.register('comentario')}
                          />
                        </div>
                      </form>
                    </TabsContent>

                    {/* Tab: Descartar */}
                    <TabsContent value="rechazar" className="m-0">
                      <form id="quarantine-discard-form" onSubmit={handleRechazarSubmit} className="space-y-3" noValidate>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label htmlFor="rechazar-motivo" className="text-xs">
                              Motivo de descarte <span className="text-destructive">*</span>
                            </Label>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {(motivoVal ?? '').length}/500
                            </span>
                          </div>
                          <Textarea
                            id="rechazar-motivo"
                            rows={2}
                            placeholder="Explica brevemente por qué se descarta…"
                            disabled={isSubmitting}
                            aria-invalid={Boolean(rechazarForm.formState.errors.motivo)}
                            {...rechazarForm.register('motivo')}
                          />
                          {rechazarForm.formState.errors.motivo && (
                            <p className="text-[11px] text-destructive">
                              {rechazarForm.formState.errors.motivo.message}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {PRESETS_DESCARTE_CORTOS.map((preset) => (
                            <Button
                              key={preset}
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-6 px-2 text-[11px] font-normal text-muted-foreground"
                              disabled={isSubmitting}
                              onClick={() =>
                                rechazarForm.setValue('motivo', preset, {
                                  shouldDirty: true,
                                  shouldTouch: true,
                                  shouldValidate: true,
                                })
                              }
                            >
                              {preset}
                            </Button>
                          ))}
                        </div>

                        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                          <Checkbox
                            id="confirm-discard-quarantine"
                            checked={confirmDiscard}
                            disabled={isSubmitting}
                            onCheckedChange={(checked) => setConfirmDiscard(Boolean(checked))}
                          />
                          <span>
                            Confirmo descartar el registro <strong className="font-mono text-foreground">#{record.id_registro}</strong> (no se reinyectará).
                          </span>
                        </label>
                      </form>
                    </TabsContent>
                  </Tabs>
                </section>
              )}
            </div>

            {/* ── Pie fijo limpio ── */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t bg-muted/20 px-6 py-3">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2.5 text-xs text-muted-foreground"
                  onClick={() => copyToClipboard(record.valor_raw, 'Valor crudo')}
                >
                  <Copy className="mr-1.5 size-3.5" />
                  Copiar crudo
                </Button>

                {!isPending &&
                  record.estado.toUpperCase() === 'RESUELTO' &&
                  canManageMdm &&
                  onOpenReinjectionForTable && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs"
                      onClick={() => {
                        onOpenChange(false)
                        onOpenReinjectionForTable(record.tabla_origen)
                      }}
                    >
                      <RotateCcw className="mr-1.5 size-3.5" />
                      Reinyectar en Bronce
                    </Button>
                  )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenChange(false)}
                  disabled={isSubmitting}
                >
                  {isPending && canManageMdm ? 'Cancelar' : 'Cerrar'}
                </Button>

                {isPending && canManageMdm && (
                  <Button
                    type="submit"
                    form={formId}
                    size="sm"
                    variant={activeTab === 'rechazar' ? 'destructive' : 'default'}
                    disabled={isSubmitting || (activeTab === 'rechazar' && !confirmDiscard)}
                  >
                    {isSubmitting ? (
                      <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    ) : activeTab === 'rechazar' ? (
                      <ArchiveX className="mr-1.5 size-3.5" />
                    ) : (
                      <Sparkles className="mr-1.5 size-3.5" />
                    )}
                    {activeTab === 'rechazar'
                      ? tipoError === 'DUPLICADO'
                        ? 'Descartar duplicado'
                        : 'Confirmar descarte'
                      : 'Confirmar homologación'}
                  </Button>
                )}
              </div>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
