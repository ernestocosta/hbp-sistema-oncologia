import { useState, useEffect, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/contexts/AuthContext';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export function LoginPage() {
  const { signIn, user, loading } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      navigate('/dashboard', { replace: true });
    }
  }, [user, loading, navigate]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);

    try {
      await signIn(identifier.trim(), password);
      toast.success('Bem-vindo(a)!');
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao autenticar';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-full grid-cols-1 lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-[#4B8D38] p-12 text-white">
        <div className="space-y-6">
          <img
            src="/logo-beneficente.png"
            alt="Beneficente Portuguesa"
            className="h-20 w-auto object-contain"
          />

          <div>
            <p className="text-lg font-medium text-white/85">
              Sistema Hospitalar
            </p>

            <h1 className="text-5xl font-bold leading-tight">
              Oncologia
            </h1>
          </div>
        </div>

        <div className="max-w-md">
          <h2 className="text-4xl font-semibold leading-tight">
            Acompanhamento de Pacientes Oncológicos
          </h2>

          <p className="mt-4 text-lg text-white/90">
            Gerencie protocolos, ciclos de tratamento, agenda terapêutica e histórico clínico com rastreabilidade completa.
          </p>

          <div className="mt-10 grid grid-cols-2 gap-3 text-sm">
            <Stat label="Pacientes" value="Cadastro completo" />
            <Stat label="Agenda" value="Diária / Mensal" />
            <Stat label="Auditoria" value="100% rastreável" />
            <Stat label="Login" value="Usuário SoulMV" />
          </div>
        </div>

        <p className="text-xs text-white/70">
          Uso restrito · Ambiente hospitalar interno
        </p>
      </div>

      <div className="flex items-center justify-center bg-background p-6 sm:p-12">
        <Card className="w-full max-w-md shadow-xl">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">
              Acesso ao Sistema
            </CardTitle>
          </CardHeader>

          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="identifier">Usuário</Label>

                <Input
                  id="identifier"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="characters"
                  spellCheck={false}
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Senha</Label>

                <Input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>

              <Button
                type="submit"
                disabled={submitting}
                className="w-full bg-[#4B8D38] hover:bg-[#3f7a30]"
              >
                {submitting && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}

                Entrar
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-white/15 p-3 backdrop-blur-sm">
      <p className="text-xs uppercase tracking-wide text-white/80">
        {label}
      </p>

      <p className="font-medium text-white">
        {value}
      </p>
    </div>
  );
}