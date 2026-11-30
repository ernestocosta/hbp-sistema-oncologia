import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Database,
  Filter,
  LogIn,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';

import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/treatment';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface AuditRow {
  id: string;
  table_name: string;
  record_id: string | null;
  action: string;
  field_name: string | null;
  old_value: string | null;
  new_value: string | null;
  user_id: string | null;
  user_name: string | null;
  ip: string | null;
  created_at: string;
}

interface AuditResponse {
  total: number;
  page: number;
  pageSize: number;
  data: AuditRow[];
}

const TABLES = ['users', 'patients', 'treatments', 'doctors', 'diagnoses', 'protocols'];

const ACTIONS = ['INSERT', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'FAILED_LOGIN'];

const TABLE_LABELS: Record<string, string> = {
  users: 'Usuários',
  patients: 'Pacientes',
  treatments: 'Tratamentos',
  doctors: 'Médicos',
  diagnoses: 'Diagnósticos',
  protocols: 'Protocolos',
};

const ACTION_LABELS: Record<string, string> = {
  INSERT: 'Cadastro',
  UPDATE: 'Alteração',
  DELETE: 'Exclusão',
  LOGIN: 'Login',
  LOGOUT: 'Logout',
  FAILED_LOGIN: 'Falha no login',
};

function getActionStyle(action: string) {
  switch (action) {
    case 'DELETE':
      return {
        className: 'bg-red-50 text-red-700 border-red-200',
      };

    case 'FAILED_LOGIN':
      return {
        className: 'bg-red-50 text-red-700 border-red-200',
      };

    case 'UPDATE':
      return {
        className: 'bg-blue-50 text-blue-700 border-blue-200',
      };

    case 'INSERT':
      return {
        className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      };

    case 'LOGIN':
      return {
        className: 'bg-[#EEF6E9] text-[#4E7D32] border-[#CFE3C2]',
      };

    default:
      return {
        className: 'bg-slate-50 text-slate-700 border-slate-200',
      };
  }
}

function formatValue(value: string | null) {
  if (!value) return '—';

  if (value.length > 80) {
    return `${value.slice(0, 80)}...`;
  }

  return value;
}

export function AuditoriaPage() {
  const [table, setTable] = useState('all');
  const [action, setAction] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const params = useMemo(() => {
    const u = new URLSearchParams({
      page: String(page),
      pageSize: '100',
    });

    if (table !== 'all') u.set('tableName', table);
    if (action !== 'all') u.set('action', action);
    if (from) u.set('from', from);
    if (to) u.set('to', `${to}T23:59:59`);

    return u.toString();
  }, [table, action, from, to, page]);

  const { data, isLoading } = useQuery({
    queryKey: ['audit', params],
    queryFn: () => api<AuditResponse>(`/audit?${params}`),
  });

  const rows = data?.data ?? [];
  const total = data?.total ?? 0;

  const totalPages = Math.max(1, Math.ceil(total / 100));

  const loginCount = rows.filter((r) => r.action === 'LOGIN').length;
  const updateCount = rows.filter((r) => r.action === 'UPDATE').length;
  const deleteCount = rows.filter((r) => r.action === 'DELETE').length;
  const failedLoginCount = rows.filter((r) => r.action === 'FAILED_LOGIN').length;

  return (
    <div className="space-y-5 p-6">
      <PageHeader
        title="Auditoria"
        description="Histórico das ações realizadas no sistema."
      />

      <div className="grid gap-4 md:grid-cols-4">
        <Card className="border-0 shadow-sm">
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-2xl bg-[#EEF6E9] p-3 text-[#4E7D32]">
              <ShieldCheck className="h-5 w-5" />
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Registros
              </p>

              <p className="text-2xl font-bold">{total}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-sm">
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-2xl bg-[#EEF6E9] p-3 text-[#4E7D32]">
              <LogIn className="h-5 w-5" />
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Logins
              </p>

              <p className="text-2xl font-bold">{loginCount}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-sm">
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-2xl bg-blue-50 p-3 text-blue-700">
              <Pencil className="h-5 w-5" />
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Alterações
              </p>

              <p className="text-2xl font-bold">{updateCount}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-sm">
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-2xl bg-red-50 p-3 text-red-700">
              <AlertTriangle className="h-5 w-5" />
            </div>

            <div>
              <p className="text-xs font-medium text-muted-foreground">
                Alertas
              </p>

              <p className="text-2xl font-bold">
                {deleteCount + failedLoginCount}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-0 shadow-sm">
        <CardContent className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <div className="rounded-xl bg-[#EEF6E9] p-2 text-[#4E7D32]">
              <Filter className="h-4 w-4" />
            </div>

            <div>
              <h2 className="font-semibold">Filtros</h2>

              <p className="text-xs text-muted-foreground">
                Refine os registros por tabela, ação ou período.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <div>
              <label className="text-xs font-medium text-muted-foreground">
                Tabela
              </label>

              <Select
                value={table}
                onValueChange={(v) => {
                  setTable(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>

                  {TABLES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {TABLE_LABELS[t] ?? t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">
                Ação
              </label>

              <Select
                value={action}
                onValueChange={(v) => {
                  setAction(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>

                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>

                  {ACTIONS.map((a) => (
                    <SelectItem key={a} value={a}>
                      {ACTION_LABELS[a] ?? a}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">
                De
              </label>

              <Input
                className="mt-1"
                type="date"
                value={from}
                onChange={(e) => {
                  setFrom(e.target.value);
                  setPage(1);
                }}
              />
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">
                Até
              </label>

              <Input
                className="mt-1"
                type="date"
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-0 shadow-sm">
        <CardContent className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold">
                Linha do tempo
              </h2>

              <p className="text-xs text-muted-foreground">
                Últimas ações registradas no sistema.
              </p>
            </div>

            <Badge
              variant="outline"
              className="rounded-full px-3 py-1"
            >
              {rows.length} exibidos
            </Badge>
          </div>

          {isLoading && (
            <div className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">
              Carregando registros...
            </div>
          )}

          {!isLoading && rows.length === 0 && (
            <div className="rounded-2xl border border-dashed p-10 text-center text-muted-foreground">
              Nenhum registro encontrado para os filtros atuais.
            </div>
          )}

          <div className="space-y-3">
            {rows.map((r) => {
              const actionStyle = getActionStyle(r.action);

              return (
                <div
                  key={r.id}
                  className="rounded-2xl border bg-white p-4 shadow-sm transition hover:border-[#BFD7B0] hover:shadow-md"
                >
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="flex gap-3">
                      <div
                        className={cn(
                          'mt-1 h-16 w-1 shrink-0 rounded-full',
                          actionStyle.className,
                        )}
                      />

                      <div className="flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            variant="outline"
                            className={cn(
                              'rounded-full border px-3 py-1 font-semibold',
                              actionStyle.className,
                            )}
                          >
                            {ACTION_LABELS[r.action] ?? r.action}
                          </Badge>

                          <Badge
                            variant="secondary"
                            className="rounded-full bg-slate-100 px-3 py-1 text-slate-700"
                          >
                            {TABLE_LABELS[r.table_name] ?? r.table_name}
                          </Badge>
                        </div>

                        <p className="mt-3 text-sm font-semibold text-slate-800">
                          {r.user_name ?? 'Usuário não identificado'}
                        </p>

                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatDateTime(r.created_at)}
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-3 text-sm lg:w-[58%] lg:grid-cols-3">
                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                          Campo
                        </p>

                        <p className="mt-1 break-words font-medium">
                          {r.field_name ?? '—'}
                        </p>
                      </div>

                      <div className="rounded-xl bg-slate-50 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                          Valor anterior
                        </p>

                        <p className="mt-1 break-words text-xs text-muted-foreground">
                          {formatValue(r.old_value)}
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#F4F8F1] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wide text-[#4E7D32]">
                          Novo valor
                        </p>

                        <p className="mt-1 break-words text-xs text-slate-700">
                          {formatValue(r.new_value)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div className="mt-5 flex items-center justify-between border-t pt-4 text-sm">
              <p className="text-muted-foreground">
                Página {page} de {totalPages} · {total} registros
              </p>

              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Anterior
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Próxima
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}