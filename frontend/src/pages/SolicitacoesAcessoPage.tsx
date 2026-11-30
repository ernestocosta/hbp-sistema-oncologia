import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/treatment';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

interface AccessRequestRow {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  justification: string | null;
  requestedRole: string | null;
  reviewedRole: string | null;
  reviewNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  userId: string;
  fullName: string;
  email: string;
  soulmvUser: string | null;
  authSource: 'local' | 'soulmv';
  lastLoginAt: string | null;
}

const ROLE_OPTIONS = [
  { value: 'admin', label: 'Administrador' },
  { value: 'editor', label: 'Editor' },
  { value: 'visualizador', label: 'Visualizador' },
];

const ROLE_LABEL: Record<string, string> = Object.fromEntries(ROLE_OPTIONS.map((o) => [o.value, o.label]));

export function SolicitacoesAcessoPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'pending' | 'approved' | 'rejected'>('pending');

  const { data, isLoading } = useQuery({
    queryKey: ['access-requests', tab],
    queryFn: () => api<AccessRequestRow[]>(`/access-requests?status=${tab}`),
  });

  const [approving, setApproving] = useState<AccessRequestRow | null>(null);
  const [rejecting, setRejecting] = useState<AccessRequestRow | null>(null);

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Solicitações de Acesso"
        description="Usuários autenticados pelo SoulMV aguardando atribuição de perfil."
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="pending">
            <Clock className="mr-1 h-3.5 w-3.5" /> Pendentes
          </TabsTrigger>
          <TabsTrigger value="approved">Aprovadas</TabsTrigger>
          <TabsTrigger value="rejected">Rejeitadas</TabsTrigger>
        </TabsList>

        <TabsContent value={tab}>
          <Card>
            <CardContent className="space-y-3 pt-5">
              {isLoading && <p className="text-sm text-muted-foreground">Carregando...</p>}
              {!isLoading && (data ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">Sem solicitações nesta categoria.</p>
              )}
              {(data ?? []).map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-border p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">{r.fullName}</p>
                      {r.soulmvUser && (
                        <Badge variant="outline" className="font-mono">
                          {r.soulmvUser}
                        </Badge>
                      )}
                      <Badge variant="outline" className="uppercase text-[10px]">
                        {r.authSource}
                      </Badge>
                      {r.status === 'pending' && (
                        <Badge className="bg-warning text-warning-foreground">PENDENTE</Badge>
                      )}
                      {r.status === 'approved' && (
                        <Badge className="bg-secondary text-secondary-foreground">
                          APROVADO · {ROLE_LABEL[r.reviewedRole ?? ''] ?? r.reviewedRole}
                        </Badge>
                      )}
                      {r.status === 'rejected' && (
                        <Badge variant="destructive">REJEITADO</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{r.email}</p>
                    {r.requestedRole && (
                      <p className="mt-1 text-xs">
                        <strong>Perfil desejado:</strong> {ROLE_LABEL[r.requestedRole] ?? r.requestedRole}
                      </p>
                    )}
                    {r.justification && (
                      <p className="mt-1 rounded bg-muted/60 p-2 text-xs text-foreground/80">
                        "{r.justification}"
                      </p>
                    )}
                    {r.reviewNotes && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        <strong>Nota da revisão:</strong> {r.reviewNotes}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-muted-foreground">
                      Criada em {formatDateTime(r.createdAt)}
                      {r.reviewedAt && ` · Revisada em ${formatDateTime(r.reviewedAt)}`}
                      {r.lastLoginAt && ` · Último login ${formatDateTime(r.lastLoginAt)}`}
                    </p>
                  </div>
                  {r.status === 'pending' && (
                    <div className="flex flex-shrink-0 gap-2">
                      <Button size="sm" onClick={() => setApproving(r)}>
                        <Check className="h-4 w-4" /> Aprovar
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setRejecting(r)}>
                        <X className="h-4 w-4" /> Rejeitar
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ApproveDialog
        item={approving}
        onClose={() => setApproving(null)}
        onDone={() => qc.invalidateQueries({ queryKey: ['access-requests'] })}
      />
      <RejectDialog
        item={rejecting}
        onClose={() => setRejecting(null)}
        onDone={() => qc.invalidateQueries({ queryKey: ['access-requests'] })}
      />
    </div>
  );
}

function ApproveDialog({
  item,
  onClose,
  onDone,
}: {
  item: AccessRequestRow | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [role, setRole] = useState<string>('visualizador');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  if (item && role === 'visualizador' && item.requestedRole) {
    // Pré-seleciona o que ele pediu, se for um valor válido
    if (ROLE_OPTIONS.some((o) => o.value === item.requestedRole) && role === 'visualizador') {
      // executa só uma vez
      setTimeout(() => setRole(item.requestedRole!), 0);
    }
  }

  async function submit() {
    if (!item) return;
    setBusy(true);
    try {
      await api(`/access-requests/${item.id}/approve`, {
        method: 'POST',
        body: { role, notes: notes || null },
      });
      toast.success(`${item.fullName} aprovado como ${ROLE_LABEL[role]}`);
      setNotes('');
      onDone();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao aprovar');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={!!item}
      onOpenChange={(v) => {
        if (!v) {
          setNotes('');
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-secondary" /> Aprovar acesso
          </DialogTitle>
          <DialogDescription>
            Conceder perfil para <strong>{item?.fullName}</strong>
            {item?.soulmvUser ? ` (${item.soulmvUser})` : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>Perfil a conceder</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Observação (opcional)</Label>
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={busy}>
            Aprovar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RejectDialog({
  item,
  onClose,
  onDone,
}: {
  item: AccessRequestRow | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!item) return;
    setBusy(true);
    try {
      await api(`/access-requests/${item.id}/reject`, {
        method: 'POST',
        body: { notes: notes || null },
      });
      toast.success(`${item.fullName} rejeitado`);
      setNotes('');
      onDone();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao rejeitar');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={!!item}
      onOpenChange={(v) => {
        if (!v) {
          setNotes('');
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rejeitar solicitação</DialogTitle>
          <DialogDescription>
            Informe o motivo. Esta mensagem será visível ao solicitante.
          </DialogDescription>
        </DialogHeader>
        <div>
          <Label>Motivo</Label>
          <Textarea
            rows={4}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: Usuário não pertence à equipe da oncologia. Solicite acesso pelo SAU."
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="destructive" onClick={submit} disabled={busy}>
            Rejeitar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
