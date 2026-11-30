import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { AppRole } from '@/contexts/AuthContext';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const ROLES: AppRole[] = ['admin', 'editor', 'visualizador'];

const ROLE_LABEL: Record<AppRole, string> = {
  admin: 'Administrador',
  editor: 'Editor',
  visualizador: 'Visualizador',
};

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  active: boolean;
  authSource: 'local' | 'soulmv';
  lastLoginAt: string | null;
  createdAt: string;
  roles: AppRole[];
}

export function UsuariosPage() {
  const qc = useQueryClient();

  const { data: users, isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => api<UserRow[]>('/users'),
  });

  const [editing, setEditing] = useState<UserRow | null>(null);

  async function handleDelete(u: UserRow) {
    if (!confirm(`Excluir o usuário ${u.fullName}?`)) return;

    try {
      await api(`/users/${u.id}`, {
        method: 'DELETE',
      });

      toast.success('Usuário excluído');

      qc.invalidateQueries({
        queryKey: ['users'],
      });
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Erro ao excluir usuário'
      );
    }
  }

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Usuários e Permissões"
        description="Gerencie acessos, papéis e status dos membros do sistema."
      />

      <Card>
        <CardContent className="space-y-3 pt-5">
          {isLoading && (
            <p className="text-sm text-muted-foreground">
              Carregando...
            </p>
          )}

          {!isLoading && (users ?? []).length === 0 && (
            <p className="text-sm text-muted-foreground">
              Sem usuários.
            </p>
          )}

          {(users ?? []).map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-medium">
                    {u.fullName}
                  </p>

                  {!u.active && (
                    <Badge variant="destructive">
                      Inativo
                    </Badge>
                  )}

                  <Badge
                    variant="outline"
                    className="uppercase text-[10px]"
                  >
                    {u.authSource}
                  </Badge>
                </div>

                <div className="mt-1 flex flex-wrap gap-1">
                  {u.roles.length === 0 && (
                    <span className="text-xs text-muted-foreground">
                      sem perfil
                    </span>
                  )}

                  {u.roles.map((r) => (
                    <Badge
                      key={r}
                      variant="secondary"
                    >
                      {ROLE_LABEL[r]}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setEditing(u)}
                >
                  Editar
                </Button>

                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => handleDelete(u)}
                >
                  <Trash2 className="h-4 w-4 text-danger" />
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <EditUserDialog
        user={editing}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

function EditUserDialog({
  user,
  onClose,
}: {
  user: UserRow | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();

  const [busy, setBusy] = useState(false);
  const [fullName, setFullName] = useState('');
  const [active, setActive] = useState(true);
  const [password, setPassword] = useState('');
  const [roles, setRoles] = useState<AppRole[]>([]);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setActive(user.active);
      setRoles(user.roles);
      setPassword('');
    }
  }, [user]);

  function toggleRole(r: AppRole) {
    setRoles((curr) =>
      curr.includes(r)
        ? curr.filter((x) => x !== r)
        : [...curr, r]
    );
  }

  async function submit() {
    if (!user) return;

    if (roles.length === 0) {
      toast.error(
        'Selecione ao menos um perfil.'
      );
      return;
    }

    setBusy(true);

    try {
      const body: Record<string, unknown> = {
        fullName,
        active,
        roles,
      };

      if (password) {
        body.password = password;
      }

      await api(`/users/${user.id}`, {
        method: 'PUT',
        body,
      });

      toast.success('Usuário atualizado');

      qc.invalidateQueries({
        queryKey: ['users'],
      });

      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Erro ao atualizar usuário'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={!!user}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Editar usuário
          </DialogTitle>

          <DialogDescription>
            Usuário autenticado via sistema
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label>Nome completo</Label>

            <Input
              value={fullName}
              onChange={(e) =>
                setFullName(e.target.value)
              }
            />
          </div>

          <div>
            <Label>Status</Label>

            <select
              className="w-full rounded-md border border-input bg-background px-3 py-2"
              value={active ? '1' : '0'}
              onChange={(e) =>
                setActive(e.target.value === '1')
              }
            >
              <option value="1">
                Ativo
              </option>

              <option value="0">
                Inativo
              </option>
            </select>
          </div>

          <div>
            <Label>Perfis</Label>

            <div className="mt-1.5 flex flex-wrap gap-2">
              {ROLES.map((r) => {
                const roleActive =
                  roles.includes(r);

                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() =>
                      toggleRole(r)
                    }
                    className={
                      'rounded-full border px-3 py-1 text-xs font-medium transition-colors ' +
                      (roleActive
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'border-border hover:bg-muted')
                    }
                  >
                    {ROLE_LABEL[r]}

                    {roleActive && (
                      <X className="ml-1 inline h-3 w-3" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {user?.authSource === 'local' && (
            <div>
              <Label>
                Nova senha
              </Label>

              <Input
                type="password"
                value={password}
                onChange={(e) =>
                  setPassword(e.target.value)
                }
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={busy}
          >
            Cancelar
          </Button>

          <Button
            onClick={submit}
            disabled={busy}
          >
            {busy && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}

            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}