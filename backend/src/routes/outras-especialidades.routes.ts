import { Router } from 'express';
import type { Knex } from 'knex';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';
import { auditService } from '../services/audit.service';
import {
  listarOutrasEspecialidadesMV,
  buscarAtendimentoOutrasEspMV,
} from '../services/oracle-mv.service';
import { NotFoundError } from '../utils/errors';
import { logger } from '../utils/logger';
import { z } from 'zod';

const router = Router();
router.use(authenticate);

// ─── Outras Especialidades Médica (modelo híbrido) ──────────────────────────
//
// Somente pacientes NÃO oncológicos (dermato, reumato...). Os oncológicos
// ficam apenas na aba Pacientes. A lista junta duas fontes:
//  - SoulMV (automático): pacientes atendidos na unidade de oncologia/quimio
//    que têm atendimento em especialidade fora da oncologia, mais os pacientes
//    do sistema cadastrados só com diagnóstico não oncológico — ver
//    listarOutrasEspecialidadesMV em oracle-mv.service.ts. Somente leitura.
//    Quem tem tratamento oncológico no sistema nunca entra.
//  - Cadastro manual (tabela outras_especialidades): casos que não aparecem
//    pelo MV (ex.: acompanhamento em outro hospital). Aceita criar/editar/excluir.
//    O cadastro é feito pelo número do atendimento SoulMV (igual à aba
//    Pacientes): paciente, prontuário, diagnóstico (CID) e médico vêm do MV.
//
// As linhas do MV também podem ser editadas/excluídas na tela: os ajustes ficam
// na tabela outras_especialidades_mv (por CD_PACIENTE) e sobrepõem os dados do
// MV; excluir marca "oculto" e o paciente some da lista. O MV não é alterado.
//
// Os registros manuais aparecem sempre na primeira página (são poucos); os do
// MV seguem a paginação normal. Se o Oracle cair, a lista manual continua
// sendo exibida e o front recebe mvIndisponivel = true.

type Origem = 'MV' | 'MANUAL';

type OeItem = {
  id: string;
  origem: Origem;
  patientId: string | null;
  patientName: string;
  medicalRecord: string | null;
  especialidade: string | null;
  statusAtual: string | null;
  dataSolicitacao: string | null;
  atividades: string | null;
  diagnosisId: string | null;
  diagnosisName: string | null;
  doctorId: string | null;
  doctorName: string | null;
  cdAtendimentoMv: string | null;
  cdCidMv: string | null;
  diagnosisMv: string | null;
  doctorMv: string | null;
};

type ManualRow = {
  id: string;
  patient_id: string;
  patient_name: string | null;
  medical_record: string | null;
  diagnosis_id: string | null;
  diagnosis_name: string | null;
  doctor_id: string | null;
  doctor_name: string | null;
  status_atual: string | null;
  atividades: string | null;
  cd_atendimento_mv: string | null;
  cd_cid_mv: string | null;
  diagnosis_mv: string | null;
  doctor_mv: string | null;
  especialidade_mv: string | null;
  created_at: Date | string;
};

const uuidSchema = z.string().uuid();
const cdPacienteSchema = z.coerce.number().int().positive().max(999_999_999_999);

const camposMvSchema = {
  cd_atendimento_mv: z.string().max(20).nullable().optional(),
  cd_cid_mv: z.string().max(10).nullable().optional(),
  diagnosis_mv: z.string().max(500).nullable().optional(),
  doctor_mv: z.string().max(200).nullable().optional(),
  especialidade_mv: z.string().max(150).nullable().optional(),
};

const outrasEspecialidadesSchema = z
  .object({
    patient_id: z.string().uuid().nullable().optional(),
    // Paciente vindo do SoulMV (busca pelo atendimento). Se já existir no
    // sistema com o mesmo prontuário, reaproveita o cadastro.
    patient: z
      .object({
        name: z.string().trim().min(1).max(255),
        medical_record: z.string().trim().max(30).nullable().optional(),
        birth_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
        soulmv_attendance: z.string().trim().max(20).nullable().optional(),
      })
      .optional(),
    diagnosis_id: z.string().uuid().nullable().optional(),
    doctor_id: z.string().uuid().nullable().optional(),
    status_atual: z.string().max(150).nullable().optional(),
    atividades: z.string().nullable().optional(),
    ...camposMvSchema,
  })
  .refine((d) => Boolean(d.patient_id || d.patient), {
    message: 'Informe o paciente (busque pelo atendimento SoulMV)',
    path: ['patient_id'],
  });

const ajusteMvSchema = z.object({
  diagnosis_id: z.string().uuid().nullable().optional(),
  doctor_id: z.string().uuid().nullable().optional(),
  status_atual: z.string().max(150).nullable().optional(),
  atividades: z.string().nullable().optional(),
});

type AjusteMv = {
  cd_paciente_mv: string | number;
  diagnosis_id: string | null;
  diagnosis_name: string | null;
  doctor_id: string | null;
  doctor_name: string | null;
  status_atual: string | null;
  atividades: string | null;
  oculto: boolean;
};

async function listarAjustesMv(): Promise<Map<number, AjusteMv>> {
  const rows: AjusteMv[] = await db('outras_especialidades_mv as a')
    .leftJoin('diagnoses as diag', 'diag.id', 'a.diagnosis_id')
    .leftJoin('doctors as doc', 'doc.id', 'a.doctor_id')
    .select(
      'a.cd_paciente_mv', 'a.diagnosis_id', 'a.doctor_id', 'a.status_atual', 'a.atividades', 'a.oculto',
      'diag.name as diagnosis_name', 'doc.name as doctor_name',
    );
  return new Map(rows.map((r) => [Number(r.cd_paciente_mv), r]));
}

function manualToItem(r: ManualRow): OeItem {
  const diagMv = r.diagnosis_mv
    ? (r.cd_cid_mv ? r.cd_cid_mv + ' - ' : '') + r.diagnosis_mv
    : null;
  return {
    id: r.id,
    origem: 'MANUAL',
    patientId: r.patient_id,
    patientName: r.patient_name ?? '—',
    medicalRecord: r.medical_record,
    especialidade: r.especialidade_mv,
    statusAtual: r.status_atual,
    dataSolicitacao: r.created_at instanceof Date ? r.created_at.toISOString() : (r.created_at ?? null),
    atividades: r.atividades,
    diagnosisId: r.diagnosis_id,
    // Catálogo do sistema tem prioridade; senão mostra o CID que veio do MV.
    diagnosisName: r.diagnosis_name ?? diagMv,
    doctorId: r.doctor_id,
    doctorName: r.doctor_name ?? r.doctor_mv,
    cdAtendimentoMv: r.cd_atendimento_mv,
    cdCidMv: r.cd_cid_mv,
    diagnosisMv: r.diagnosis_mv,
    doctorMv: r.doctor_mv,
  };
}

const MANUAL_SELECT = [
  'oe.id', 'oe.patient_id', 'oe.diagnosis_id', 'oe.doctor_id',
  'oe.status_atual', 'oe.atividades', 'oe.created_at',
  'oe.cd_atendimento_mv', 'oe.cd_cid_mv', 'oe.diagnosis_mv', 'oe.doctor_mv', 'oe.especialidade_mv',
  'pat.name as patient_name', 'pat.medical_record',
  'diag.name as diagnosis_name',
  'doc.name as doctor_name',
];

async function listarManuais(search?: string): Promise<OeItem[]> {
  let q = db('outras_especialidades as oe')
    .leftJoin('patients as pat', 'pat.id', 'oe.patient_id')
    .leftJoin('diagnoses as diag', 'diag.id', 'oe.diagnosis_id')
    .leftJoin('doctors as doc', 'doc.id', 'oe.doctor_id')
    .whereNull('oe.deleted_at');

  if (search) {
    const termo = '%' + search + '%';
    q = q.where((w) => {
      w.where('pat.name', 'ilike', termo)
        .orWhere('pat.medical_record', 'ilike', termo)
        .orWhere('oe.cd_atendimento_mv', 'ilike', termo);
    });
  }

  const rows: ManualRow[] = await q.select(MANUAL_SELECT).orderBy('oe.created_at', 'desc');
  return rows.map(manualToItem);
}

// ─── Classificação dos pacientes do sistema ─────────────────────────────────
// O catálogo de diagnósticos quase não tem CID preenchido, então o diagnóstico
// é oncológico se o CID for C00–C97, D00–D09 ou D37–D48 (neoplasia benigna
// D10–D36 não conta) ou se o nome tiver um destes termos.
const TERMOS_ONCOLOGICOS = [
  'CA', 'CANCER', 'NEOPLASIA', 'NEO', 'TUMOR', 'CARCINOMA', 'ADENOCARCINOMA',
  'LEUCEMIA', 'LINFOMA', 'MIELOMA', 'SARCOMA', 'LEIOMIOSARCOMA', 'MELANOMA',
  'GLIOMA', 'GLIOBLASTOMA', 'BLASTOMA', 'METASTASE', 'METASTATICO',
  'LMMC', 'LMC', 'LMA', 'LLA', 'LLC', 'PAPILA', 'ONCOLOGICO',
  'IPILIMUMABE', 'NIVOLUMABE', 'PEMBROLIZUMABE',
];

function normalizar(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
}

export function diagnosticoOncologico(nome: string | null, cid: string | null): boolean {
  const c = (cid ?? '').trim().toUpperCase();
  if (/^C\d/.test(c) || /^D(0\d|3[7-9]|4[0-8])/.test(c)) return true;
  if (!nome) return true; // sem diagnóstico: trata como paciente da oncologia
  const palavras = normalizar(nome).split(/[^A-Z0-9]+/).filter(Boolean);
  return palavras.some((p) => TERMOS_ONCOLOGICOS.includes(p));
}

type ClassificacaoSistema = {
  /** Prontuários com algum tratamento oncológico (ou sem tratamento) — ficam só na aba Pacientes. */
  oncologicos: number[];
  /** Prontuários só com diagnóstico não oncológico -> nome do paciente e diagnóstico. */
  naoOncologicos: Map<number, { name: string; diagnosisName: string | null }>;
};

async function classificarPacientesSistema(): Promise<ClassificacaoSistema> {
  const rows: { medical_record: string; name: string; diag_name: string | null; diag_cid: string | null }[] =
    await db('patients as p')
      .leftJoin('treatments as t', function joinT() {
        this.on('t.patient_id', '=', 'p.id').andOnNull('t.deleted_at');
      })
      .leftJoin('diagnoses as d', 'd.id', 't.diagnosis_id')
      .whereNull('p.deleted_at')
      .whereRaw("trim(p.medical_record) ~ '^[0-9]{1,12}$'")
      .select('p.medical_record', 'p.name', 'd.name as diag_name', 'd.cid as diag_cid');

  const onco = new Set<number>();
  const naoOnco = new Map<number, { name: string; diagnosisName: string | null }>();

  for (const r of rows) {
    const prontuario = Number(String(r.medical_record).trim());
    if (diagnosticoOncologico(r.diag_name, r.diag_cid)) {
      onco.add(prontuario);
    } else if (!naoOnco.has(prontuario)) {
      naoOnco.set(prontuario, { name: r.name, diagnosisName: r.diag_name });
    }
  }
  for (const p of onco) naoOnco.delete(p);

  return { oncologicos: [...onco], naoOncologicos: naoOnco };
}

// A lista mostra só os pacientes cadastrados pelo atendimento SoulMV (Novo
// Registro), igual à aba Pacientes. A busca automática no MV fica desligada;
// para voltar a exibir as linhas automáticas, troque para true.
const INCLUIR_AUTOMATICOS_MV = false;

router.get('/', asyncHandler(async (req, res) => {
  const { search, page = '1', pageSize = '50' } = req.query as Record<string, string>;
  const p = Math.max(1, parseInt(page, 10) || 1);
  const ps = Math.min(200, Math.max(1, parseInt(pageSize, 10) || 50));
  const termo = search?.trim() || undefined;

  const manuais = await listarManuais(termo);

  let mvData: OeItem[] = [];
  let mvTotal = 0;
  let mvIndisponivel = false;

  if (INCLUIR_AUTOMATICOS_MV) try {
    const sistema = await classificarPacientesSistema();
    const ajustes = await listarAjustesMv();
    const mv = await listarOutrasEspecialidadesMV({
      excluirProntuarios: sistema.oncologicos,
      incluirProntuarios: [...sistema.naoOncologicos.keys()],
      ocultarProntuarios: [...ajustes.values()].filter((a) => a.oculto).map((a) => Number(a.cd_paciente_mv)),
      search: termo,
      page: p,
      pageSize: ps,
    });
    mvTotal = mv.total;
    mvData = mv.data.map((r) => {
      const local = sistema.naoOncologicos.get(Number(r.medicalRecord));
      const aj = ajustes.get(Number(r.medicalRecord));
      return {
        id: r.id,
        origem: 'MV' as const,
        patientId: null,
        patientName: local?.name ?? r.patientName,
        medicalRecord: r.medicalRecord,
        especialidade: r.especialidade,
        // Ajuste feito na tela tem prioridade sobre o dado do MV.
        statusAtual: aj?.status_atual || r.statusAtual,
        dataSolicitacao: r.dataSolicitacao,
        atividades: aj?.atividades || r.atividades,
        diagnosisId: aj?.diagnosis_id ?? null,
        // Diagnóstico ajustado na tela > cadastrado no sistema (ex.: Psoríase) > CID do atendimento no MV.
        diagnosisName: aj?.diagnosis_name ?? local?.diagnosisName ?? r.diagnosisName,
        doctorId: aj?.doctor_id ?? null,
        doctorName: aj?.doctor_name ?? r.doctorName,
        cdAtendimentoMv: null,
        cdCidMv: null,
        diagnosisMv: null,
        doctorMv: null,
      };
    });
  } catch (err) {
    mvIndisponivel = true;
    logger.warn('[OUTRAS-ESPECIALIDADES] Falha ao consultar SoulMV', { msg: (err as Error).message });
  }

  const data = p === 1 ? [...manuais, ...mvData] : mvData;

  res.json({
    data,
    total: mvTotal + manuais.length,
    totalMV: mvTotal,
    totalManual: manuais.length,
    mvIndisponivel,
    page: p,
    pageSize: ps,
  });
}));

// ─── Busca pelo atendimento SoulMV (Novo Registro) ──────────────────────────
// Devolve os dados do MV e, quando existir, o item equivalente nos catálogos
// do sistema (diagnóstico por CID ou nome, médico por nome) e o paciente já
// cadastrado com o mesmo prontuário.
router.get('/attendance/:nr', asyncHandler(async (req, res) => {
  const nr = String(req.params.nr).trim().replace(/\D/g, '');
  if (!nr || nr.length > 20) {
    return res.status(400).json({ message: 'Número de atendimento inválido.' });
  }

  const mv = await buscarAtendimentoOutrasEspMV(nr);
  if (!mv) {
    return res.status(404).json({ message: 'Atendimento não encontrado no SoulMV.' });
  }

  let diagnosisId: string | null = null;
  if (mv.cd_cid || mv.diagnostico) {
    const diag = await db('diagnoses')
      .where((w) => {
        if (mv.cd_cid) w.orWhereRaw('upper(trim(cid)) = ?', [mv.cd_cid.toUpperCase()]);
        if (mv.diagnostico) w.orWhereRaw('upper(trim(name)) = ?', [mv.diagnostico.trim().toUpperCase()]);
      })
      .first('id');
    diagnosisId = diag?.id ?? null;
  }

  let doctorId: string | null = null;
  if (mv.medico) {
    const doc = await db('doctors')
      .whereRaw('upper(trim(name)) = ?', [mv.medico.trim().toUpperCase()])
      .first('id');
    doctorId = doc?.id ?? null;
  }

  let patientId: string | null = null;
  if (mv.cd_paciente) {
    const pat = await db('patients')
      .whereNull('deleted_at')
      .whereRaw('trim(medical_record) = ?', [mv.cd_paciente])
      .orderBy('created_at', 'asc')
      .first('id');
    patientId = pat?.id ?? null;
  }

  return res.json({ ...mv, diagnosisId, doctorId, patientId });
}));

// ─── Ajustes nas linhas do SoulMV ───────────────────────────────────────────
router.put('/mv/:cdPaciente', asyncHandler(async (req, res) => {
  const cd = cdPacienteSchema.parse(req.params.cdPaciente);
  const data = ajusteMvSchema.parse(req.body);
  const userId = req.auth?.sub ?? null;
  const before = await db('outras_especialidades_mv').where({ cd_paciente_mv: cd }).first();
  const [row] = await db('outras_especialidades_mv')
    .insert({ cd_paciente_mv: cd, ...data, oculto: false, created_by: userId, updated_by: userId })
    .onConflict('cd_paciente_mv')
    .merge({ ...data, oculto: false, updated_by: userId, updated_at: db.fn.now() })
    .returning('id');
  await auditService.log({
    req, tableName: 'outras_especialidades_mv', recordId: row.id,
    action: before ? 'UPDATE' : 'INSERT', oldValue: before, newValue: { cd_paciente_mv: cd, ...data },
  });
  res.status(204).send();
}));

router.delete('/mv/:cdPaciente', asyncHandler(async (req, res) => {
  const cd = cdPacienteSchema.parse(req.params.cdPaciente);
  const userId = req.auth?.sub ?? null;
  const before = await db('outras_especialidades_mv').where({ cd_paciente_mv: cd }).first();
  const [row] = await db('outras_especialidades_mv')
    .insert({ cd_paciente_mv: cd, oculto: true, created_by: userId, updated_by: userId })
    .onConflict('cd_paciente_mv')
    .merge({ oculto: true, updated_by: userId, updated_at: db.fn.now() })
    .returning('id');
  await auditService.log({
    req, tableName: 'outras_especialidades_mv', recordId: row.id,
    action: 'DELETE', oldValue: before ?? { cd_paciente_mv: cd },
  });
  res.status(204).send();
}));

// ─── Cadastros manuais ──────────────────────────────────────────────────────
type OeInput = z.infer<typeof outrasEspecialidadesSchema>;

/** Usa o patient_id informado ou acha/cria o paciente pelo prontuário do MV. */
async function resolverPaciente(trx: Knex.Transaction, data: OeInput, userId: string | null): Promise<string> {
  if (data.patient_id) return data.patient_id;
  const p = data.patient!;
  const prontuario = p.medical_record?.trim() || null;

  if (prontuario) {
    const existente = await trx('patients')
      .whereNull('deleted_at')
      .whereRaw('trim(medical_record) = ?', [prontuario])
      .orderBy('created_at', 'asc')
      .first('id');
    if (existente) return existente.id as string;
  }

  const [novo] = await trx('patients')
    .insert({
      name: p.name,
      birth_date: p.birth_date || null,
      soulmv_attendance: p.soulmv_attendance || null,
      medical_record: prontuario,
      created_by: userId,
      updated_by: userId,
    })
    .returning('id');
  return novo.id as string;
}

function camposRegistro(data: OeInput) {
  return {
    diagnosis_id: data.diagnosis_id,
    doctor_id: data.doctor_id,
    status_atual: data.status_atual,
    atividades: data.atividades,
    cd_atendimento_mv: data.cd_atendimento_mv,
    cd_cid_mv: data.cd_cid_mv,
    diagnosis_mv: data.diagnosis_mv,
    doctor_mv: data.doctor_mv,
    especialidade_mv: data.especialidade_mv,
  };
}

router.get('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const row = await db('outras_especialidades as oe')
    .leftJoin('patients as pat', 'pat.id', 'oe.patient_id')
    .leftJoin('diagnoses as diag', 'diag.id', 'oe.diagnosis_id')
    .leftJoin('doctors as doc', 'doc.id', 'oe.doctor_id')
    .whereNull('oe.deleted_at').where('oe.id', id)
    .select(MANUAL_SELECT)
    .first();
  if (!row) throw new NotFoundError('Registro não encontrado');
  res.json(manualToItem(row as ManualRow));
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = outrasEspecialidadesSchema.parse(req.body);
  const userId = req.auth?.sub ?? null;
  const row = await db.transaction(async (trx) => {
    const patientId = await resolverPaciente(trx, data, userId);
    const [r] = await trx('outras_especialidades')
      .insert({ patient_id: patientId, ...camposRegistro(data), created_by: userId, updated_by: userId })
      .returning('*');
    return r;
  });
  await auditService.log({ req, tableName: 'outras_especialidades', recordId: row.id, action: 'INSERT', newValue: data });
  res.status(201).json(row);
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const data = outrasEspecialidadesSchema.parse(req.body);
  const userId = req.auth?.sub ?? null;
  const before = await db('outras_especialidades').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db.transaction(async (trx) => {
    const patientId = await resolverPaciente(trx, data, userId);
    await trx('outras_especialidades').where({ id }).update({
      patient_id: patientId,
      ...camposRegistro(data),
      updated_by: userId,
      updated_at: db.fn.now(),
    });
  });
  await auditService.log({ req, tableName: 'outras_especialidades', recordId: id, action: 'UPDATE', oldValue: before, newValue: data });
  res.status(204).send();
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const before = await db('outras_especialidades').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db('outras_especialidades').where({ id }).update({ deleted_at: db.fn.now(), updated_by: req.auth?.sub ?? null });
  await auditService.log({ req, tableName: 'outras_especialidades', recordId: id, action: 'DELETE' });
  res.status(204).send();
}));

export default router;
