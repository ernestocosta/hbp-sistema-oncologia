import { useState } from 'react';
import { Search, Loader2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';

type Patient = {
  id: string;
  name: string;
  medicalRecord: string | null;
  birthDate: string | null;
};

interface AtendimentoMV {
  atendimento?: string;
  paciente?: string;
  cd_paciente?: string;
  dt_nascimento?: string;
  medico?: string;
}

interface Props {
  /** id do paciente atualmente selecionado (para exibir estado ✓) */
  selectedPatientId: string;
  /** nome do paciente atualmente selecionado (para pré-preencher o campo de busca) */
  selectedPatientName?: string;
  /** callback quando o usuário escolhe um paciente (existente ou recém-criado) */
  onSelect: (patientId: string, patientName: string) => void;
}

type Mode = 'ask' | 'existing' | 'new';

/**
 * Seletor de paciente com fluxo em duas etapas:
 * 1. Pergunta se o paciente já existe no sistema.
 * 2. Se SIM → busca por nome nos pacientes cadastrados.
 *    Se NÃO → cadastra novo paciente (busca por atendimento SoulMV
 *             segue o mesmo padrão do TreatmentDialog).
 *
 * Usado nas telas: Extravasamento, Reação Infusional, Derramamento,
 * Monitoramento Paciente, Monitoramento Oral.
 */
export function PatientSelector({
  selectedPatientId,
  selectedPatientName,
  onSelect,
}: Props) {
  const [mode, setMode] = useState<Mode>(selectedPatientId ? 'existing' : 'ask');

  // Busca de existente
  const [patSearch, setPatSearch] = useState(selectedPatientName ?? '');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loadingSearch, setLoadingSearch] = useState(false);

  // Cadastro de novo
  const [newForm, setNewForm] = useState({
    soulmvAttendance: '',
    name: '',
    medicalRecord: '',
    birthDate: '',
  });
  const [searchingAttendance, setSearchingAttendance] = useState(false);
  const [savingNewPatient, setSavingNewPatient] = useState(false);

  async function searchPatients(q: string) {
    if (q.length < 2) {
      setPatients([]);
      return;
    }
    setLoadingSearch(true);
    try {
      // GET /patients responde um array direto (não { data: [...] })
      const res = await api<Patient[] | { data?: Patient[] }>(
        `/patients?search=${encodeURIComponent(q)}`,
      );
      // Aceita tanto array direto quanto envelope { data }
      const list = Array.isArray(res)
        ? res
        : Array.isArray((res as { data?: Patient[] })?.data)
          ? (res as { data: Patient[] }).data
          : [];
      // Limita a 10 resultados no cliente pra não estourar a tela
      setPatients(list.slice(0, 10));
    } catch (err) {
      setPatients([]);
      // Só mostra o toast se for erro real de rede/servidor, não busca vazia
      if (err instanceof Error && err.message && !err.message.includes('404')) {
        toast.error('Erro ao buscar pacientes');
      }
    } finally {
      setLoadingSearch(false);
    }
  }

  function updateNew<K extends keyof typeof newForm>(
    k: K,
    v: (typeof newForm)[K],
  ) {
    setNewForm((f) => ({ ...f, [k]: v }));
  }

  async function buscarAtendimentoSoulMV() {
    const nr = newForm.soulmvAttendance.trim().replace(/\D/g, '');
    if (!nr) {
      toast.error('Informe o número do atendimento SoulMV');
      return;
    }
    setSearchingAttendance(true);
    try {
      const data = await api<AtendimentoMV>(`/patients/attendance/${nr}`);
      setNewForm((current) => ({
        ...current,
        soulmvAttendance: data.atendimento || nr,
        name: data.paciente || current.name,
        medicalRecord: data.cd_paciente || current.medicalRecord,
        birthDate: toDateInput(data.dt_nascimento) || current.birthDate,
      }));
      toast.success('Paciente encontrado no SoulMV');
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Atendimento não encontrado no SoulMV',
      );
    } finally {
      setSearchingAttendance(false);
    }
  }

  async function saveNewPatient() {
    if (!newForm.name.trim()) {
      toast.error('Informe o nome do paciente');
      return;
    }
    setSavingNewPatient(true);
    try {
      const created = await api<{ id: string; name: string }>('/patients', {
        method: 'POST',
        body: {
          name: newForm.name.trim(),
          birthDate: newForm.birthDate || null,
          soulmvAttendance: newForm.soulmvAttendance.trim() || null,
          medicalRecord: newForm.medicalRecord.trim() || null,
        },
      });
      toast.success('Paciente cadastrado');
      onSelect(created.id, created.name);
      // Volta a exibir como "existente selecionado"
      setMode('existing');
      setPatSearch(created.name);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Erro ao cadastrar paciente',
      );
    } finally {
      setSavingNewPatient(false);
    }
  }

  function resetToAsk() {
    setMode('ask');
    setPatSearch('');
    setPatients([]);
    setNewForm({
      soulmvAttendance: '',
      name: '',
      medicalRecord: '',
      birthDate: '',
    });
    onSelect('', '');
  }

  // ===== Etapa 1: pergunta =====
  if (mode === 'ask') {
    return (
      <div className="space-y-3">
        <Label className="text-xs text-muted-foreground">
          Paciente já existe no sistema? *
        </Label>
        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => setMode('existing')}
            className="h-auto py-3 flex flex-col items-center gap-1"
          >
            <Users className="h-5 w-5" />
            <span>Sim, buscar existente</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setMode('new')}
            className="h-auto py-3 flex flex-col items-center gap-1"
          >
            <UserPlus className="h-5 w-5" />
            <span>Não, cadastrar novo</span>
          </Button>
        </div>
      </div>
    );
  }

  // ===== Etapa 2a: busca por existente =====
  if (mode === 'existing') {
    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label className="text-xs text-muted-foreground">Paciente *</Label>
          <button
            type="button"
            onClick={resetToAsk}
            className="text-xs text-primary hover:underline"
          >
            trocar opção
          </button>
        </div>
        <Input
          placeholder="Buscar paciente pelo nome, prontuário ou atendimento..."
          value={patSearch}
          onChange={(e) => {
            const v = e.target.value;
            setPatSearch(v);
            // Ao editar, invalida a seleção anterior
            if (selectedPatientId) onSelect('', '');
            searchPatients(v);
          }}
        />
        {loadingSearch && (
          <p className="text-xs text-muted-foreground flex items-center gap-1">
            <Loader2 className="h-3 w-3 animate-spin" /> Buscando...
          </p>
        )}
        {!loadingSearch && patients.length > 0 && (
          <div className="border rounded-lg divide-y max-h-40 overflow-y-auto shadow-sm">
            {patients.map((p) => (
              <button
                key={p.id}
                type="button"
                className="w-full text-left px-3 py-2 text-sm hover:bg-muted"
                onClick={() => {
                  onSelect(p.id, p.name);
                  setPatSearch(p.name);
                  setPatients([]);
                }}
              >
                {p.name}
                {p.medicalRecord && (
                  <span className="text-muted-foreground ml-1">
                    · {p.medicalRecord}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        {!loadingSearch && patSearch.length >= 2 && patients.length === 0 && !selectedPatientId && (
          <p className="text-xs text-muted-foreground">
            Nenhum paciente encontrado. Você pode{' '}
            <button
              type="button"
              onClick={() => setMode('new')}
              className="text-primary hover:underline"
            >
              cadastrar novo
            </button>
            .
          </p>
        )}
        {selectedPatientId && (
          <p className="text-xs text-green-700">✓ Paciente selecionado</p>
        )}
      </div>
    );
  }

  // ===== Etapa 2b: cadastrar novo =====
  return (
    <div className="space-y-3 border rounded-lg p-3 bg-muted/30">
      <div className="flex items-center justify-between">
        <Label className="text-sm font-semibold">Cadastrar novo paciente</Label>
        <button
          type="button"
          onClick={resetToAsk}
          className="text-xs text-primary hover:underline"
        >
          trocar opção
        </button>
      </div>

      <div>
        <Label className="text-xs text-muted-foreground">
          Atendimento SoulMV
        </Label>
        <div className="mt-1 flex gap-2">
          <Input
            placeholder="Número do atendimento"
            value={newForm.soulmvAttendance}
            onChange={(e) => updateNew('soulmvAttendance', e.target.value)}
          />
          <Button
            type="button"
            variant="outline"
            onClick={buscarAtendimentoSoulMV}
            disabled={
              searchingAttendance || !newForm.soulmvAttendance.trim()
            }
            title="Buscar atendimento no SoulMV"
          >
            {searchingAttendance ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      <div>
        <Label className="text-xs text-muted-foreground">Nome *</Label>
        <Input
          className="mt-1"
          placeholder="Preenchido automaticamente pelo SoulMV"
          value={newForm.name}
          onChange={(e) => updateNew('name', e.target.value)}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="text-xs text-muted-foreground">Prontuário</Label>
          <Input
            className="mt-1"
            placeholder="Preenchido automaticamente pelo SoulMV"
            value={newForm.medicalRecord}
            onChange={(e) => updateNew('medicalRecord', e.target.value)}
          />
        </div>
        <div>
          <Label className="text-xs text-muted-foreground">
            Data de nascimento
          </Label>
          <Input
            className="mt-1"
            type="date"
            value={newForm.birthDate}
            onChange={(e) => updateNew('birthDate', e.target.value)}
          />
        </div>
      </div>

      <Button
        type="button"
        onClick={saveNewPatient}
        disabled={savingNewPatient || !newForm.name.trim()}
        className="w-full"
      >
        {savingNewPatient ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
            Cadastrando...
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4 mr-2" />
            Cadastrar e usar
          </>
        )}
      </Button>
    </div>
  );
}

/** Normaliza data ISO/pt-BR pra formato yyyy-MM-dd usado em <input type="date"> */
function toDateInput(value?: string | null): string {
  if (!value) return '';
  // Se já vier como AAAA-MM-DD, mantém
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  // Aceita DD/MM/AAAA
  const m = value.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return '';
}