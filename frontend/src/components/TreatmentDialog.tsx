import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { STATUS_OPTIONS, MONTHS } from '@/lib/treatment';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface TreatmentRecord {
  id: string;
  patientId: string;
  patient: {
    id: string;
    name: string;
    birthDate: string | null;
    medicalRecord: string | null;
    soulmvAttendance: string | null;
  };
  diagnosisId: string | null;
  protocolId: string | null;
  doctorId: string | null;
  cycle: string | null;
  startDate: string | null;
  lastTreatmentDate: string | null;
  nextTreatmentDate: string | null;
  observation: string | null;
  status: string;
  referenceMonth: number;
  referenceYear: number;
}

interface RefItem {
  id: string;
  name: string;
}

interface AtendimentoMV {
  atendimento: string;
  paciente: string;
  cd_paciente: string | null;
  dt_nascimento: string | null;
  medico: string | null;
}

interface FormState {
  patientId?: string;
  patientName: string;
  patientBirth: string;
  patientSoulmv: string;
  patientRecord: string;
  diagnosisId: string;
  protocolId: string;
  doctorId: string;
  doctorNameMv: string;
  cycle: string;
  startDate: string;
  lastTreatmentDate: string;
  nextTreatmentDate: string;
  observation: string;
  status: string;
  referenceMonth: number;
  referenceYear: number;
}

const EMPTY: FormState = {
  patientId: undefined,
  patientName: '',
  patientBirth: '',
  patientSoulmv: '',
  patientRecord: '',
  diagnosisId: '',
  protocolId: '',
  doctorId: '',
  doctorNameMv: '',
  cycle: '',
  startDate: '',
  lastTreatmentDate: '',
  nextTreatmentDate: '',
  observation: '',
  status: 'inicio_tratamento',
  referenceMonth: new Date().getMonth() + 1,
  referenceYear: new Date().getFullYear(),
};

function toDateInput(value: string | null | undefined): string {
  if (!value) return '';
  return String(value).slice(0, 10);
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  initial?: TreatmentRecord | null;
}

export function TreatmentDialog({ open, onOpenChange, initial }: Props) {
  const qc = useQueryClient();
  const isEdit = Boolean(initial?.id);
  const [saving, setSaving] = useState(false);
  const [searchingAttendance, setSearchingAttendance] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);

  const { data: refs } = useQuery({
    queryKey: ['catalog-refs-active'],
    queryFn: async () => {
      const [doctors, diagnoses, protocols] = await Promise.all([
        api<RefItem[]>('/catalogs/doctors?onlyActive=true'),
        api<RefItem[]>('/catalogs/diagnoses?onlyActive=true'),
        api<RefItem[]>('/catalogs/protocols?onlyActive=true'),
      ]);
      return { doctors, diagnoses, protocols };
    },
    enabled: open,
  });

  useEffect(() => {
    if (!open) return;

    if (initial) {
      setForm({
        patientId: initial.patient.id,
        patientName: initial.patient.name ?? '',
        patientBirth: toDateInput(initial.patient.birthDate),
        patientSoulmv: initial.patient.soulmvAttendance ?? '',
        patientRecord: initial.patient.medicalRecord ?? '',
        diagnosisId: initial.diagnosisId ?? '',
        protocolId: initial.protocolId ?? '',
        doctorId: initial.doctorId ?? '',
        doctorNameMv: '',
        cycle: initial.cycle ?? '',
        startDate: toDateInput(initial.startDate),
        lastTreatmentDate: toDateInput(initial.lastTreatmentDate),
        nextTreatmentDate: toDateInput(initial.nextTreatmentDate),
        observation: initial.observation ?? '',
        status: initial.status ?? 'inicio_tratamento',
        referenceMonth: initial.referenceMonth ?? new Date().getMonth() + 1,
        referenceYear: initial.referenceYear ?? new Date().getFullYear(),
      });
    } else {
      setForm(EMPTY);
    }
  }, [open, initial]);

  const update = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((s) => ({ ...s, [k]: v }));

  async function buscarAtendimentoSoulMV() {
    const nr = form.patientSoulmv.trim().replace(/\D/g, '');

    if (!nr) {
      toast.error('Informe o número do atendimento SoulMV');
      return;
    }

    setSearchingAttendance(true);

    try {
      const data = await api<AtendimentoMV>(`/patients/attendance/${nr}`);

      setForm((current) => {
        const medicoEncontrado = refs?.doctors?.find(
          (d) =>
            d.name.trim().toLowerCase() ===
            String(data.medico || '').trim().toLowerCase(),
        );

        return {
          ...current,
          patientSoulmv: data.atendimento || nr,
          patientName: data.paciente || current.patientName,
          patientRecord: data.cd_paciente || current.patientRecord,
          patientBirth: toDateInput(data.dt_nascimento) || current.patientBirth,
          doctorId: current.doctorId,
          doctorNameMv: '',
          };
      });

      toast.success('Paciente encontrado no SoulMV');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Atendimento não encontrado no SoulMV');
    } finally {
      setSearchingAttendance(false);
    }
  }

  async function submit() {
    if (!form.patientName.trim()) {
      toast.error('Busque o paciente pelo Atendimento SoulMV antes de salvar');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        patient: {
          id: form.patientId,
          name: form.patientName.trim(),
          birthDate: toDateInput(form.patientBirth) || null,
          soulmvAttendance: form.patientSoulmv || null,
          medicalRecord: form.patientRecord || null,
        },
        treatment: {
          diagnosisId: form.diagnosisId || null,
          protocolId: form.protocolId || null,
          doctorId: form.doctorId || null,
          cycle: form.cycle || null,
          startDate: toDateInput(form.startDate) || null,
          lastTreatmentDate: toDateInput(form.lastTreatmentDate) || null,
          nextTreatmentDate: toDateInput(form.nextTreatmentDate) || null,
          observation: form.observation || null,
          status: form.status,
          referenceMonth: form.referenceMonth,
          referenceYear: form.referenceYear,
        },
      };

      if (isEdit && initial?.id) {
        await api(`/patients/${initial.patient.id}`, {
          method: 'PUT',
          body: {
            name: payload.patient.name,
            birthDate: payload.patient.birthDate,
            soulmvAttendance: payload.patient.soulmvAttendance,
            medicalRecord: payload.patient.medicalRecord,
          },
        });

        await api(`/treatments/${initial.id}`, {
          method: 'PUT',
          body: {
            patientId: initial.patient.id,
            ...payload.treatment,
          },
        });

        toast.success('Tratamento atualizado');
      } else {
        await api('/treatments', {
          method: 'POST',
          body: payload,
        });

        toast.success('Tratamento criado');
      }

      await qc.invalidateQueries();
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? 'Editar tratamento' : 'Novo paciente / tratamento'}</DialogTitle>
          <DialogDescription>
            Preencha os campos clínicos abaixo. Itens com * são obrigatórios. Para gerenciar
            diagnósticos, protocolos e médicos, acesse <strong>Cadastros</strong> no menu.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="Nome do paciente *">
            <Input
              value={form.patientName}
              readOnly
              className="bg-muted cursor-not-allowed"
              placeholder="Preenchido automaticamente pelo SoulMV"
            />
          </Field>

          <Field label="Data de nascimento">
            <Input
              type="date"
              value={form.patientBirth}
              readOnly
              className="bg-muted cursor-not-allowed"
            />
          </Field>

          <Field label="Atendimento SoulMV">
            <div className="flex gap-2">
              <Input
                value={form.patientSoulmv}
                onChange={(e) => update('patientSoulmv', e.target.value)}
                placeholder="Digite o atendimento"
              />

              <Button
                type="button"
                variant="outline"
                onClick={buscarAtendimentoSoulMV}
                disabled={searchingAttendance || !form.patientSoulmv.trim()}
                title="Buscar atendimento no SoulMV"
              >
                {searchingAttendance ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
              </Button>
            </div>
          </Field>

          <Field label="Prontuário">
            <Input
              value={form.patientRecord}
              readOnly
              className="bg-muted cursor-not-allowed"
              placeholder="Preenchido automaticamente pelo SoulMV"
            />
          </Field>

          <Field label="Diagnóstico">
            <SimpleSelect
              value={form.diagnosisId}
              onChange={(v) => update('diagnosisId', v)}
              items={refs?.diagnoses ?? []}
              placeholder="Selecionar diagnóstico"
            />
          </Field>

          <Field label="Protocolo">
            <SimpleSelect
              value={form.protocolId}
              onChange={(v) => update('protocolId', v)}
              items={refs?.protocols ?? []}
              placeholder="Selecionar protocolo"
            />
          </Field>

          <Field label="Médico responsável">
            <div className="space-y-2">
              <SimpleSelect
                value={form.doctorId}
                onChange={(v) => {
                  update('doctorId', v);
                  update('doctorNameMv', '');
                }}
                items={refs?.doctors ?? []}
                placeholder="Selecionar médico"
              />

              {form.doctorNameMv && !form.doctorId && (
                <Input
                  value={form.doctorNameMv}
                  readOnly
                  className="bg-muted cursor-not-allowed"
                  title="Médico retornado pelo SoulMV"
                />
              )}
            </div>
          </Field>

          <Field label="Ciclo">
            <Input
              value={form.cycle}
              onChange={(e) => update('cycle', e.target.value)}
              placeholder="ex: C2 / 6"
            />
          </Field>

          <Field label="Início do tratamento">
            <Input
              type="date"
              value={form.startDate}
              onChange={(e) => update('startDate', e.target.value)}
            />
          </Field>

          <Field label="Último tratamento">
            <Input
              type="date"
              value={form.lastTreatmentDate}
              onChange={(e) => update('lastTreatmentDate', e.target.value)}
            />
          </Field>

          <Field label="Próximo tratamento">
            <Input
              type="date"
              value={form.nextTreatmentDate}
              onChange={(e) => update('nextTreatmentDate', e.target.value)}
            />
          </Field>

          <Field label="Status">
            <Select value={form.status} onValueChange={(v) => update('status', v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="Mês de referência">
            <Select
              value={String(form.referenceMonth)}
              onValueChange={(v) => update('referenceMonth', Number(v))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((m, i) => (
                  <SelectItem key={m} value={String(i + 1)}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field label="Ano de referência">
            <Input
              type="number"
              value={form.referenceYear}
              onChange={(e) => update('referenceYear', Number(e.target.value) || new Date().getFullYear())}
            />
          </Field>

          <div className="md:col-span-2">
            <Field label="Observação">
              <Textarea
                rows={3}
                value={form.observation}
                onChange={(e) => update('observation', e.target.value)}
                placeholder="Notas clínicas, intercorrências, etc."
              />
            </Field>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancelar
          </Button>

          <Button onClick={submit} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

interface SimpleSelectProps {
  value: string;
  onChange: (v: string) => void;
  items: RefItem[];
  placeholder: string;
}

function SimpleSelect({ value, onChange, items, placeholder }: SimpleSelectProps) {
  return (
    <Select value={value || undefined} onValueChange={(v) => onChange(v)}>
      <SelectTrigger>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>

      <SelectContent>
        {items.map((it) => (
          <SelectItem key={it.id} value={it.id}>
            {it.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
