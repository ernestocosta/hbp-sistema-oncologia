import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  FileText,
  Pencil,
  Plus,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { calcAge, formatDate, formatDateTime, getStatusMeta, MONTHS } from '@/lib/treatment';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { TreatmentDialog } from '@/components/TreatmentDialog';
import { PatientInfoDialog } from '@/components/PatientInfoDialog';

interface Treatment {
  id: string;
  patientId: string;
  diagnosisId: string | null;
  diagnosisName: string | null;
  protocolId: string | null;
  protocolName: string | null;
  doctorId: string | null;
  doctorName: string | null;
  cycle: string | null;
  startDate: string | null;
  lastTreatmentDate: string | null;
  nextTreatmentDate: string | null;
  observation: string | null;
  status: string;
  referenceMonth: number;
  referenceYear: number;
}

interface DuplicateRecord {
  id: string;
  name: string;
  soulmvAttendance: string | null;
  createdAt: string;
}

interface Detail {
  patient: {
    id: string;
    name: string;
    birthDate: string | null;
    medicalRecord: string | null;
    soulmvAttendance: string | null;
    phone: string | null;
    healthPlan: string | null;
    createdAt: string;
    updatedAt: string;
  };
  duplicateRecords: DuplicateRecord[];
  protocolsCount: number;
  treatments: Treatment[];
  audit: {
    id: string;
    table_name: string;
    action: string;
    field_name: string | null;
    user_name: string | null;
    created_at: string;
  }[];
}

interface ProtocolGroup {
  key: string;
  protocolName: string;
  items: Treatment[];
}

function groupByProtocol(treatments: Treatment[]): ProtocolGroup[] {
  const map = new Map<string, ProtocolGroup>();
  const order: string[] = [];
  // treatments chegam do backend ordenados do mais recente pro mais
  // antigo; dentro de cada protocolo mostramos os ciclos em ordem
  // cronológica (mais antigo primeiro), então percorremos de trás pra
  // frente.
  for (let i = treatments.length - 1; i >= 0; i--) {
    const t = treatments[i];
    const key = t.protocolId ?? t.protocolName ?? 'sem-protocolo';
    if (!map.has(key)) {
      map.set(key, { key, protocolName: t.protocolName ?? 'Sem protocolo definido', items: [] });
      order.push(key);
    }
    map.get(key)!.items.push(t);
  }
  // grupo com o ciclo mais recente primeiro
  const groups = order.map((k) => map.get(k)!);
  groups.sort((a, b) => {
    const la = a.items[a.items.length - 1];
    const lb = b.items[b.items.length - 1];
    if (la.referenceYear !== lb.referenceYear) return lb.referenceYear - la.referenceYear;
    return lb.referenceMonth - la.referenceMonth;
  });
  return groups;
}

interface Props {
  patientId: string;
  onClose: () => void;
}

export function PatientDetailPanel({ patientId, onClose }: Props) {
  const qc = useQueryClient();
  const { hasAnyRole } = useAuth();
  const canEdit = hasAnyRole(['admin', 'editor']);
  const canDelete = hasAnyRole(['admin']);

  const [treatmentDialogOpen, setTreatmentDialogOpen] = useState(false);
  const [editingTreatment, setEditingTreatment] = useState<Treatment | null>(null);
  const [infoDialogOpen, setInfoDialogOpen] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ['patient-detail', patientId],
    queryFn: () => api<Detail>(`/patients/${patientId}`),
    enabled: !!patientId,
  });

  const groups = useMemo(() => groupByProtocol(data?.treatments ?? []), [data]);
  const age = calcAge(data?.patient.birthDate);

  async function handleDeleteTreatment(id: string) {
    if (!confirm('Confirma excluir este ciclo/registro de tratamento? A operação é registrada na auditoria.')) return;
    try {
      await api(`/treatments/${id}`, { method: 'DELETE' });
      toast.success('Registro excluído');
      qc.invalidateQueries({ queryKey: ['patient-detail', patientId] });
      qc.invalidateQueries({ queryKey: ['patients'] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao excluir');
    }
  }

  function openNewProtocol() {
    if (!data) return;
    const now = new Date();
    setEditingTreatment({
      id: '',
      patientId: data.patient.id,
      diagnosisId: null,
      diagnosisName: null,
      protocolId: null,
      protocolName: null,
      doctorId: null,
      doctorName: null,
      cycle: '',
      startDate: null,
      lastTreatmentDate: null,
      nextTreatmentDate: null,
      observation: null,
      status: 'inicio_tratamento',
      referenceMonth: now.getMonth() + 1,
      referenceYear: now.getFullYear(),
    });
    setTreatmentDialogOpen(true);
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30" onClick={onClose} />
      <div className="fixed right-0 top-0 z-50 flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-border bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-border p-4">
          <Button variant="ghost" size="sm" onClick={onClose}>
            ← Voltar para a lista
          </Button>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Fechar">
            <X className="h-4 w-4" />
          </Button>
        </div>

        {isLoading && <p className="p-6 text-sm text-muted-foreground">Carregando...</p>}
        {error && <p className="p-6 text-sm text-danger">Paciente não encontrado.</p>}

        {data && (
          <div className="space-y-6 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                  {data.patient.name
                    .split(' ')
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join('')
                    .toUpperCase()}
                </div>
                <div>
                  <h2 className="text-base font-semibold text-foreground">{data.patient.name}</h2>
                  <p className="text-xs text-muted-foreground">
                    {age !== null ? `${age} anos` : '—'} · {formatDate(data.patient.birthDate)} · Prontuário{' '}
                    {data.patient.medicalRecord ?? '—'}
                  </p>
                  {data.duplicateRecords.length > 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {data.duplicateRecords.length} cadastro
                      {data.duplicateRecords.length > 1 ? 's' : ''} duplicado
                      {data.duplicateRecords.length > 1 ? 's' : ''} unificado
                      {data.duplicateRecords.length > 1 ? 's' : ''} nesta visão
                    </p>
                  )}
                </div>
              </div>
              {canEdit && (
                <Button variant="outline" size="sm" onClick={() => setInfoDialogOpen(true)}>
                  <Pencil className="h-4 w-4" /> Editar dados
                </Button>
              )}
            </div>

            <section className="space-y-3 rounded-lg border border-border p-4">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <User className="h-4 w-4 text-primary" /> Resumo geral
              </h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <Info label="SoulMV" value={data.patient.soulmvAttendance ?? '—'} />
                <Info label="Prontuário" value={data.patient.medicalRecord ?? '—'} />
                <Info label="Telefone" value={data.patient.phone ?? '—'} />
                <Info label="Plano de saúde" value={data.patient.healthPlan ?? '—'} />
                <Info label="Protocolos" value={String(data.protocolsCount)} />
                <Info label="Última atualização" value={formatDate(data.patient.updatedAt)} />
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Calendar className="h-4 w-4 text-primary" /> Protocolos e tratamentos
                </h3>
                {canEdit && (
                  <Button size="sm" onClick={openNewProtocol}>
                    <Plus className="h-4 w-4" /> Novo protocolo
                  </Button>
                )}
              </div>

              {groups.length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhum protocolo registrado ainda.</p>
              )}

              {groups.map((g) => {
                const last = g.items[g.items.length - 1];
                const meta = getStatusMeta(last.status);
                const first = g.items[0];
                return (
                  <div key={g.key} className="space-y-2 rounded-lg border border-border p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-medium text-foreground">{g.protocolName}</p>
                      <Badge className={meta.tone}>{meta.label}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">Início: {formatDate(first.startDate)}</p>

                    <div className="grid grid-cols-3 gap-2 rounded-md bg-muted/40 p-2 text-xs">
                      <Info label="Ciclo atual" value={last.cycle ?? '—'} compact />
                      <Info label="Próxima aplicação" value={formatDate(last.nextTreatmentDate)} compact />
                      <Info label="Última aplicação" value={formatDate(last.lastTreatmentDate)} compact />
                    </div>

                    <ul className="divide-y divide-border">
                      {g.items.map((t) => {
                        const tMeta = getStatusMeta(t.status);
                        return (
                          <li key={t.id} className="group flex items-center justify-between gap-2 py-2">
                            <div>
                              <p className="text-sm">
                                Ciclo {t.cycle || '—'} · {MONTHS[t.referenceMonth - 1]}/{t.referenceYear}{' '}
                                <Badge className={`${tMeta.tone} ml-1`}>{tMeta.label}</Badge>
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Próximo: {formatDate(t.nextTreatmentDate)} · Último: {formatDate(t.lastTreatmentDate)}
                                {t.doctorName && ` · ${t.doctorName}`}
                              </p>
                            </div>
                            <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                              {canEdit && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title="Editar"
                                  onClick={() => {
                                    setEditingTreatment(t);
                                    setTreatmentDialogOpen(true);
                                  }}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {canDelete && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  title="Excluir"
                                  onClick={() => handleDeleteTreatment(t.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-danger" />
                                </Button>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </section>

            <section className="space-y-3 rounded-lg border border-border p-4">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <FileText className="h-4 w-4 text-primary" /> Histórico de alterações
              </h3>
              {data.audit.length === 0 && <p className="text-sm text-muted-foreground">Sem registros de auditoria.</p>}
              <ul className="space-y-2 text-sm">
                {data.audit.slice(0, 30).map((a) => (
                  <li key={a.id} className="border-l-2 border-muted pl-3">
                    <p>
                      <span className="font-medium">{a.action}</span>
                      {a.field_name && <span className="text-muted-foreground"> · {a.field_name}</span>} ·{' '}
                      {a.user_name ?? 'sistema'}
                    </p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(a.created_at)}</p>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>

      <TreatmentDialog
        open={treatmentDialogOpen}
        onOpenChange={(v) => {
          setTreatmentDialogOpen(v);
          if (!v) {
            setEditingTreatment(null);
            qc.invalidateQueries({ queryKey: ['patient-detail', patientId] });
            qc.invalidateQueries({ queryKey: ['patients'] });
          }
        }}
        initial={
          editingTreatment && data
            ? {
                id: editingTreatment.id,
                patientId: editingTreatment.patientId || data.patient.id,
                patient: {
                  id: editingTreatment.patientId || data.patient.id,
                  name: data.patient.name,
                  birthDate: data.patient.birthDate,
                  medicalRecord: data.patient.medicalRecord,
                  soulmvAttendance: data.patient.soulmvAttendance,
                },
                diagnosisId: editingTreatment.diagnosisId,
                protocolId: editingTreatment.protocolId,
                doctorId: editingTreatment.doctorId,
                cycle: editingTreatment.cycle,
                startDate: editingTreatment.startDate,
                lastTreatmentDate: editingTreatment.lastTreatmentDate,
                nextTreatmentDate: editingTreatment.nextTreatmentDate,
                observation: editingTreatment.observation,
                status: editingTreatment.status,
                referenceMonth: editingTreatment.referenceMonth,
                referenceYear: editingTreatment.referenceYear,
              }
            : null
        }
      />

      {data && (
        <PatientInfoDialog
          open={infoDialogOpen}
          onOpenChange={(v) => {
            setInfoDialogOpen(v);
            if (!v) {
              qc.invalidateQueries({ queryKey: ['patient-detail', patientId] });
              qc.invalidateQueries({ queryKey: ['patients'] });
            }
          }}
          patient={data.patient}
        />
      )}
    </>
  );
}

function Info({ label, value, compact = false }: { label: string; value: string; compact?: boolean }) {
  return (
    <div>
      <p className={compact ? 'uppercase tracking-wide text-muted-foreground' : 'text-xs uppercase tracking-wide text-muted-foreground'}>
        {label}
      </p>
      <p className={compact ? 'mt-0.5 font-medium' : 'mt-0.5 font-medium text-foreground'}>{value}</p>
    </div>
  );
}
