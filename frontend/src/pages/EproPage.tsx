import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ExternalLink, Loader2, MessageCircle, RefreshCw } from 'lucide-react';
import { api, ApiError } from '@/lib/api';

/**
 * Monitoramento ePRO (questionário pós-quimioterapia pelo WhatsApp), embutido com login único.
 * O backend gera um ticket de 60 s (uso único) a cada abertura: por isso a consulta nunca fica em cache.
 */
type SsoResposta = { url: string; perfil: 'ADMIN' | 'ENFERMAGEM' };

const pedirAcesso = () => api<SsoResposta>('/epro/sso');

export function EproPage() {
  const [abrindo, setAbrindo] = useState(false);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ['epro-sso'],
    queryFn: pedirAcesso,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });

  // "Nova aba" precisa de outro ticket (o do iframe já foi usado).
  async function abrirEmNovaAba() {
    setAbrindo(true);
    try {
      const r = await pedirAcesso();
      window.open(r.url, '_blank', 'noopener');
    } finally {
      setAbrindo(false);
    }
  }

  const mensagemErro =
    error instanceof ApiError ? error.message : error ? 'Não foi possível abrir o Monitoramento ePRO.' : '';

  return (
    <div className="flex flex-col">
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-[#E5E9EF] bg-white px-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-2 text-sm font-semibold text-[#1F2933]">
          <MessageCircle className="h-4 w-4 shrink-0 text-[#4E7D32]" />
          <span className="truncate">Monitoramento ePRO</span>
          <span className="hidden truncate font-normal text-[#6B7785] md:inline">
            · questionário pós-quimioterapia pelo WhatsApp
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] text-[#3B4654] hover:bg-[#F1F5F2] disabled:opacity-50"
          >
            <RefreshCw className={isFetching ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
            Recarregar
          </button>
          <button
            type="button"
            onClick={() => void abrirEmNovaAba()}
            disabled={abrindo || !!error}
            className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] text-[#3B4654] hover:bg-[#F1F5F2] disabled:opacity-50"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Nova aba
          </button>
        </div>
      </div>

      {error ? (
        <div className="flex h-[calc(100vh-4rem-2.75rem)] items-center justify-center p-6">
          <div className="max-w-md rounded-[14px] border border-[#E5E9EF] bg-white p-6 text-center shadow-sm">
            <AlertTriangle className="mx-auto h-8 w-8 text-[#C2414B]" />
            <p className="mt-3 text-sm font-semibold text-[#1F2933]">{mensagemErro}</p>
            <button
              type="button"
              onClick={() => void refetch()}
              className="mt-4 rounded-lg bg-[#4E7D32] px-4 py-2 text-sm font-medium text-white hover:bg-[#426b2a]"
            >
              Tentar de novo
            </button>
          </div>
        </div>
      ) : !data || isFetching ? (
        <div className="flex h-[calc(100vh-4rem-2.75rem)] items-center justify-center gap-2 text-sm text-[#6B7785]">
          <Loader2 className="h-5 w-5 animate-spin text-[#4E7D32]" />
          Abrindo o Monitoramento ePRO…
        </div>
      ) : (
        <iframe
          key={data.url}
          src={data.url}
          title="Monitoramento ePRO"
          className="block h-[calc(100vh-4rem-2.75rem)] w-full border-0 bg-white"
          allow="clipboard-write"
        />
      )}
    </div>
  );
}
