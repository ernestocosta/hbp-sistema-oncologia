import { useEffect, useState } from 'react';
import { Activity, BadgeCheck, Clock, LogOut, Mail, Send, ShieldAlert, User } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { formatDateTime } from '@/lib/treatment';

interface MyAccessRequest {
  id: string;
  status: 'pending' | 'approved' | 'rejected';
  justification: string | null;
  requested_role: string | null;
  review_notes: string | null;
  reviewed_role: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

const ROLE_OPTIONS = [
  { value: 'editor', label: 'Editor' },
  { value: 'visualizador', label: 'Visualizador (somente leitura)' },
];

export function PendingAccessPage() {
  const { user, signOut, refreshUser } = useAuth();
  const [request, setRequest] = useState<MyAccessRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [justification, setJustification] = useState('');
  const [requestedRole, setRequestedRole] = useState<string>('visualizador');

  async function load() {
    setLoading(true);
    try {
      const r = await api<MyAccessRequest | null>('/access-requests/me');
      setRequest(r);
      if (r) {
        setJustification(r.justification ?? '');
        if (r.requested_role) setRequestedRole(r.requested_role);
      }
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function submit() {
    setSaving(true);
    try {
      const r = await api<MyAccessRequest>('/access-requests/me', {
        method: 'POST',
        body: { justification, requestedRole },
      });
      setRequest(r);
      toast.success('Solicitação enviada ao administrador.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha ao enviar solicitação');
    } finally {
      setSaving(false);
    }
  }

  async function checkAgain() {
    await refreshUser();
    await load();
    if (user && !user.pending) {
      toast.success('Acesso liberado! Redirecionando...');
    }
  }

  return (
    <div className="min-h-full bg-muted/20">
      {/* Topbar simples */}
      <header className="bg-primary text-primary-foreground shadow-sm">
        <div className="container mx-auto flex items-center justify-between p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs opacity-80">Sistema Hospitalar</p>
              <h1 className="text-base font-semibold">Oncologia</h1>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="text-primary-foreground hover:bg-primary-dark" onClick={signOut}>
            <LogOut className="h-4 w-4" /> Sair
          </Button>
        </div>
      </header>

      <main className="container mx-auto max-w-3xl space-y-6 p-6">
        {/* Boas-vindas */}
        <Card className="border-secondary/30 bg-secondary-light/40">
          <CardContent className="flex items-start gap-4 pt-6">
            <div className="rounded-full bg-secondary p-3 text-secondary-foreground">
              <BadgeCheck className="h-6 w-6" />
            </div>
            <div className="flex-1">
              <h2 className="text-xl font-semibold">
                Bem-vindo(a), {user?.fullName ?? 'usuário'}!
              </h2>
              <p className="mt-1 text-sm text-foreground/80">
                Você foi <strong>autenticado com sucesso</strong> no Sistema de Acompanhamento Oncológico
                através do seu usuário SoulMV.
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <Badge variant="outline" className="bg-card">
                  <User className="mr-1 inline h-3 w-3" /> {user?.email}
                </Badge>
                {user?.authProvider && (
                  <Badge variant="outline" className="bg-card uppercase">
                    {user.authProvider}
                  </Badge>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Status */}
        {!loading && request?.status === 'rejected' && (
          <Card className="border-danger/30 bg-danger/5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-danger">
                <ShieldAlert className="h-5 w-5" /> Acesso não autorizado
              </CardTitle>
              <CardDescription>
                Sua solicitação foi analisada e não foi aprovada no momento.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {request.review_notes && (
                <p>
                  <strong>Observação do administrador:</strong> {request.review_notes}
                </p>
              )}
              <p className="text-muted-foreground">
                Procure o administrador do sistema para entender o motivo e solicitar revisão.
              </p>
            </CardContent>
          </Card>
        )}

        {!loading && request?.status !== 'rejected' && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5 text-warning" />
                Aguardando liberação de perfil
              </CardTitle>
              <CardDescription>
                Seu acesso ao sistema está pendente de aprovação por um administrador. Você pode
                solicitar formalmente preenchendo os campos abaixo. Assim que for liberado, o sistema
                te avisa.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label>Perfil desejado</Label>
                <Select value={requestedRole} onValueChange={setRequestedRole}>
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
                <Label>Justificativa (opcional)</Label>
                <Textarea
                  rows={3}
                  value={justification}
                  onChange={(e) => setJustification(e.target.value)}
                  placeholder="Ex.: Sou médico oncologista, atendo no setor de quimioterapia ambulatorial..."
                />
              </div>

              {request?.status === 'pending' && (
                <div className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
                  <p className="font-medium text-warning">Solicitação registrada</p>
                  <p className="mt-0.5 text-foreground/80">
                    Última atualização: {formatDateTime(request.updated_at)}. Você pode editar e
                    reenviar a qualquer momento.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button onClick={submit} disabled={saving}>
                  <Send className="h-4 w-4" />
                  {request?.status === 'pending' ? 'Atualizar solicitação' : 'Solicitar acesso'}
                </Button>
                <Button variant="outline" onClick={checkAgain}>
                  Já fui liberado, verificar
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Informativo */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Mail className="h-4 w-4 text-primary" /> Como funciona a liberação
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-foreground/80">
            <p>
              <strong>1.</strong> Seu usuário SoulMV foi reconhecido e já está registrado no sistema
              oncológico.
            </p>
            <p>
              <strong>2.</strong> O administrador é notificado da sua solicitação e atribui o perfil
              adequado (médico, farmácia, recepção, etc).
            </p>
            <p>
              <strong>3.</strong> Após a liberação, faça logout e entre novamente — você terá acesso
              completo às telas correspondentes ao seu perfil.
            </p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
