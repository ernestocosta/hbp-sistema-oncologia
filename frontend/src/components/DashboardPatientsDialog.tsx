import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { MONTHS, formatDate, getStatusMeta } from '@/lib/treatment';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

interface DrillDownPatient {
  id: string;
  name: string;
  medicalRecord: string | null;
  status: string;
  statusLabel: string;
  protocolName: string | null;
  referenceMonth: number;
  referenceYear: number;
  nextTreatmentDate: string | null;
}

interface DrillDownResponse {
  metric: string;
  label: string;
  patients: DrillDownPatient[];
}

interface Props {
  metric: string | null;
  from: string;
  to: string;
  onClose: () => void;
}

export function DashboardPatientsDialog({ metric, from, to, onClose }: Props) {
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard-patients', metric, from, to],
    queryFn: () =>
      api<DrillDownResponse>(`/dashboard/patients?metric=${metric}&from=${from}&to=${to}`),
    enabled: !!metric,
  });

  const navigate = useNavigate();

  function openPatient(id: string) {
    onClose();
    navigate(`/pacientes?open=${id}`);
  }

  return (
    <Dialog open={!!metric} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{data?.label ?? 'Pacientes'}</DialogTitle>
          <DialogDescription>
            Período de {formatDate(from)} até {formatDate(to)} · clique num paciente pra abrir a
            ficha dele.
          </DialogDescription>
        </DialogHeader>

        {isLoading && (
          <div className="flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
          </div>
        )}

        {!isLoading && data && data.patients.length === 0 && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            Nenhum paciente nessa categoria no período selecionado.
          </p>
        )}

        {!isLoading && data && data.patients.length > 0 && (
          <div className="max-h-[60vh] overflow-y-auto rounded-md border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Paciente</TableHead>
                  <TableHead>Prontuário</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Motivo / Protocolo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.patients.map((p) => (
                  <TableRow
                    key={p.id}
                    className="cursor-pointer"
                    onClick={() => openPatient(p.id)}
                  >
                    <TableCell className="font-medium text-foreground">{p.name}</TableCell>
                    <TableCell>{p.medicalRecord ?? '—'}</TableCell>
                    <TableCell>
                      <Badge className={getStatusMeta(p.status).tone}>{p.statusLabel}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {p.protocolName ?? 'Protocolo não informado'} —{' '}
                      {MONTHS[p.referenceMonth - 1]}/{p.referenceYear}
                      {p.nextTreatmentDate && (
                        <> · próx. {formatDate(p.nextTreatmentDate)}</>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
