import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

interface PatientInfo {
  id: string;
  name: string;
  birthDate: string | null;
  medicalRecord: string | null;
  soulmvAttendance: string | null;
  phone: string | null;
  healthPlan: string | null;
}

interface FormState {
  name: string;
  birthDate: string;
  medicalRecord: string;
  soulmvAttendance: string;
  phone: string;
  healthPlan: string;
}

function toDateInput(value: string | null | undefined): string {
  if (!value) return '';
  return String(value).slice(0, 10);
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  patient: PatientInfo;
}

export function PatientInfoDialog({ open, onOpenChange, patient }: Props) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>({
    name: '',
    birthDate: '',
    medicalRecord: '',
    soulmvAttendance: '',
    phone: '',
    healthPlan: '',
  });

  useEffect(() => {
    if (!open) return;
    setForm({
      name: patient.name ?? '',
      birthDate: toDateInput(patient.birthDate),
      medicalRecord: patient.medicalRecord ?? '',
      soulmvAttendance: patient.soulmvAttendance ?? '',
      phone: patient.phone ?? '',
      healthPlan: patient.healthPlan ?? '',
    });
  }, [open, patient]);

  const update = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((s) => ({ ...s, [k]: v }));

  async function submit() {
    if (!form.name.trim()) {
      toast.error('Informe o nome do paciente');
      return;
    }
    setSaving(true);
    try {
      await api(`/patients/${patient.id}`, {
        method: 'PUT',
        body: {
          name: form.name.trim(),
          birthDate: form.birthDate || null,
          soulmvAttendance: form.soulmvAttendance || null,
          medicalRecord: form.medicalRecord || null,
          phone: form.phone || null,
          healthPlan: form.healthPlan || null,
        },
      });
      toast.success('Dados do paciente atualizados');
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar dados do paciente</DialogTitle>
          <DialogDescription>
            Esses dados valem para o cadastro que está sendo exibido. Prontuário e SoulMV controlam quais cadastros
            aparecem unificados nesta ficha.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-1.5 md:col-span-2">
            <Label>Nome *</Label>
            <Input value={form.name} onChange={(e) => update('name', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Data de nascimento</Label>
            <Input type="date" value={form.birthDate} onChange={(e) => update('birthDate', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Prontuário</Label>
            <Input value={form.medicalRecord} onChange={(e) => update('medicalRecord', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Atendimento SoulMV</Label>
            <Input value={form.soulmvAttendance} onChange={(e) => update('soulmvAttendance', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Telefone</Label>
            <Input value={form.phone} onChange={(e) => update('phone', e.target.value)} placeholder="(91) 90000-0000" />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label>Plano de saúde</Label>
            <Input value={form.healthPlan} onChange={(e) => update('healthPlan', e.target.value)} />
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
