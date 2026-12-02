import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import type {
  PeticionCrearProgramacion,
  ProgramacionEtl,
  TipoFrecuenciaEtl,
} from '../etlScheduleApi'
import type { FactDisponible, ModoEjecucionEtl } from '../types'

const DIAS_SEMANA = [
  { code: 'LUN', label: 'Lun' },
  { code: 'MAR', label: 'Mar' },
  { code: 'MIE', label: 'Mié' },
  { code: 'JUE', label: 'Jue' },
  { code: 'VIE', label: 'Vie' },
  { code: 'SAB', label: 'Sáb' },
  { code: 'DOM', label: 'Dom' },
] as const

interface ScheduleFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initial?: ProgramacionEtl | null
  facts: FactDisponible[]
  isSubmitting: boolean
  onSubmit: (payload: PeticionCrearProgramacion) => Promise<void>
}

export function ScheduleFormDialog({
  open,
  onOpenChange,
  initial,
  facts,
  isSubmitting,
  onSubmit,
}: ScheduleFormDialogProps) {
  const [nombre, setNombre] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [activo, setActivo] = useState(true)
  const [tipoFrecuencia, setTipoFrecuencia] = useState<TipoFrecuenciaEtl>('DIARIO')
  const [horaEjecucion, setHoraEjecucion] = useState('06:00')
  const [diasSemana, setDiasSemana] = useState<string[]>(['LUN', 'MAR', 'MIE', 'JUE', 'VIE'])
  const [intervaloHoras, setIntervaloHoras] = useState('4')
  const [modoEjecucion, setModoEjecucion] = useState<ModoEjecucionEtl>('completo')
  const [selectedFacts, setSelectedFacts] = useState<string[]>([])
  const [maxReintentos, setMaxReintentos] = useState('1')
  const [evitarSolapamiento, setEvitarSolapamiento] = useState(true)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setFormError(null)
    if (initial) {
      setNombre(initial.nombre)
      setDescripcion(initial.descripcion ?? '')
      setActivo(initial.activo)
      const tipo = initial.tipo_frecuencia.toUpperCase()
      setTipoFrecuencia(
        tipo === 'SEMANAL' || tipo === 'INTERVALO_HORAS' ? tipo : 'DIARIO',
      )
      setHoraEjecucion(initial.hora_ejecucion || '06:00')
      setDiasSemana(initial.dias_semana.length > 0 ? initial.dias_semana : ['LUN', 'MAR', 'MIE', 'JUE', 'VIE'])
      setIntervaloHoras(String(initial.intervalo_horas ?? 4))
      setModoEjecucion(initial.modo_ejecucion)
      setSelectedFacts(initial.facts)
      setMaxReintentos(String(initial.max_reintentos))
      setEvitarSolapamiento(initial.evitar_solapamiento)
    } else {
      setNombre('')
      setDescripcion('')
      setActivo(true)
      setTipoFrecuencia('DIARIO')
      setHoraEjecucion('06:00')
      setDiasSemana(['LUN', 'MAR', 'MIE', 'JUE', 'VIE'])
      setIntervaloHoras('4')
      setModoEjecucion('completo')
      setSelectedFacts([])
      setMaxReintentos('1')
      setEvitarSolapamiento(true)
    }
  }, [initial, open])

  const toggleDia = (code: string) => {
    setDiasSemana((prev) =>
      prev.includes(code) ? prev.filter((d) => d !== code) : [...prev, code],
    )
  }

  const toggleFact = (factName: string) => {
    setSelectedFacts((prev) =>
      prev.includes(factName) ? prev.filter((f) => f !== factName) : [...prev, factName],
    )
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const nombreLimpio = nombre.trim()
    if (nombreLimpio.length < 2) {
      setFormError('Ingresa un nombre de al menos 2 caracteres.')
      return
    }
    if (tipoFrecuencia === 'SEMANAL' && diasSemana.length === 0) {
      setFormError('Selecciona al menos un día de la semana.')
      return
    }
    const intervaloNum = Number.parseInt(intervaloHoras, 10)
    if (tipoFrecuencia === 'INTERVALO_HORAS' && (!Number.isFinite(intervaloNum) || intervaloNum < 1)) {
      setFormError('El intervalo debe ser de al menos 1 hora.')
      return
    }
    if (modoEjecucion === 'facts' && selectedFacts.length === 0) {
      setFormError('Selecciona al menos una fact para el modo dirigido.')
      return
    }

    setFormError(null)
    await onSubmit({
      nombre: nombreLimpio,
      descripcion: descripcion.trim() || null,
      activo,
      tipo_frecuencia: tipoFrecuencia,
      zona_horaria: 'America/Lima',
      hora_ejecucion: tipoFrecuencia === 'INTERVALO_HORAS' ? null : horaEjecucion,
      dias_semana: tipoFrecuencia === 'SEMANAL' ? diasSemana : null,
      intervalo_horas: tipoFrecuencia === 'INTERVALO_HORAS' ? intervaloNum : null,
      modo_ejecucion: modoEjecucion,
      facts: modoEjecucion === 'facts' ? selectedFacts : null,
      incluir_dependencias: true,
      refrescar_gold: true,
      forzar_relectura: modoEjecucion === 'facts',
      max_reintentos: Math.max(0, Math.min(5, Number.parseInt(maxReintentos, 10) || 0)),
      timeout_seg: 3600,
      evitar_solapamiento: evitarSolapamiento,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle>
            {initial ? 'Editar programación ETL' : 'Nueva programación ETL'}
          </DialogTitle>
          <DialogDescription>
            Define el horario en hora local de Perú (America/Lima). El runner disparará la corrida automáticamente.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="prog-nombre">Nombre de la tarea</Label>
              <Input
                id="prog-nombre"
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej: Carga diaria matutina"
                maxLength={120}
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="prog-desc">Descripción (opcional)</Label>
              <Input
                id="prog-desc"
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Ej: Ingesta Bronce → Silver → Gold antes de reporte 7am"
                maxLength={300}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Frecuencia</Label>
              <Select
                value={tipoFrecuencia}
                onValueChange={(v) => {
                  if (v === 'DIARIO' || v === 'SEMANAL' || v === 'INTERVALO_HORAS') {
                    setTipoFrecuencia(v)
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue>
                    {tipoFrecuencia === 'DIARIO'
                      ? 'Diario (hora fija)'
                      : tipoFrecuencia === 'SEMANAL'
                        ? 'Semanal (días específicos)'
                        : 'Cada N horas'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DIARIO">Diario (hora fija)</SelectItem>
                  <SelectItem value="SEMANAL">Semanal (días específicos)</SelectItem>
                  <SelectItem value="INTERVALO_HORAS">Cada N horas</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {tipoFrecuencia === 'INTERVALO_HORAS' ? (
              <div className="space-y-1.5">
                <Label htmlFor="prog-intervalo">Cada cuántas horas</Label>
                <Input
                  id="prog-intervalo"
                  type="number"
                  min={1}
                  max={168}
                  value={intervaloHoras}
                  onChange={(e) => setIntervaloHoras(e.target.value)}
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="prog-hora">Hora (Perú UTC-5)</Label>
                <Input
                  id="prog-hora"
                  type="time"
                  value={horaEjecucion}
                  onChange={(e) => setHoraEjecucion(e.target.value)}
                />
              </div>
            )}
          </div>

          {tipoFrecuencia === 'SEMANAL' && (
            <div className="space-y-1.5">
              <Label>Días de ejecución</Label>
              <div className="flex flex-wrap gap-1.5">
                {DIAS_SEMANA.map((dia) => {
                  const selected = diasSemana.includes(dia.code)
                  return (
                    <Button
                      key={dia.code}
                      type="button"
                      size="sm"
                      variant={selected ? 'default' : 'outline'}
                      className="h-7 px-2.5 text-xs"
                      onClick={() => toggleDia(dia.code)}
                    >
                      {dia.label}
                    </Button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Modo de ejecución</Label>
              <Select
                value={modoEjecucion}
                onValueChange={(v) => {
                  if (v === 'completo' || v === 'facts') setModoEjecucion(v)
                }}
              >
                <SelectTrigger>
                  <SelectValue>
                    {modoEjecucion === 'completo' ? 'ETL Completo' : 'Facts específicas'}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="completo">ETL Completo</SelectItem>
                  <SelectItem value="facts">Facts específicas</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prog-reintentos">Reintentos automáticos (0–5)</Label>
              <Input
                id="prog-reintentos"
                type="number"
                min={0}
                max={5}
                value={maxReintentos}
                onChange={(e) => setMaxReintentos(e.target.value)}
              />
            </div>
          </div>

          {modoEjecucion === 'facts' && (
            <div className="space-y-2 rounded-md border p-3">
              <Label className="text-xs">Selecciona las facts ({selectedFacts.length})</Label>
              <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                {facts.map((fact) => {
                  const checked = selectedFacts.includes(fact.nombre_fact)
                  return (
                    <label
                      key={fact.nombre_fact}
                      className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-muted/50"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleFact(fact.nombre_fact)}
                      />
                      <span className="truncate font-mono">{fact.nombre_fact}</span>
                    </label>
                  )
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/20 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <Switch
                id="prog-overlap"
                checked={evitarSolapamiento}
                onCheckedChange={setEvitarSolapamiento}
              />
              <Label htmlFor="prog-overlap" className="cursor-pointer text-xs">
                Evitar solapamiento (omitir si ya hay corrida activa)
              </Label>
            </div>

            <div className="flex items-center gap-2">
              <Switch
                id="prog-activo"
                checked={activo}
                onCheckedChange={setActivo}
              />
              <Label htmlFor="prog-activo" className="cursor-pointer text-xs">
                Activa
              </Label>
            </div>
          </div>

          {formError && (
            <p className="text-xs font-medium text-destructive" role="alert">
              {formError}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              {initial ? 'Guardar cambios' : 'Crear programación'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
