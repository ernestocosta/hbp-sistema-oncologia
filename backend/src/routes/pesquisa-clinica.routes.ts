import { Router } from 'express';
import type { Knex } from 'knex';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';
import { auditService } from '../services/audit.service';
import { buscarAtendimentoOutrasEspMV } from '../services/oracle-mv.service';
import { NotFoundError } from '../utils/errors';
import { z } from 'zod';

const router = Router();
router.use(authenticate);

// ─── Pesquisa Clínica ───────────────────────────────────────────────────────
// Colunas da tela: Paciente, Prontuário, Estudo, Diagnóstico Principal,
// Status Atual, Atividades e Médico Responsável. O cadastro é feito pelo
// número do atendimento SoulMV (igual à aba Pacientes): paciente, prontuário,
// diagnóstico (CID) e médico vêm do MV; Estudo, Status e Atividades são
// preenchidos pela equipe.

const uuidSchema = z.string().uuid();

const pesquisaClinicaSchema = z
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
    estudo: z.string().max(255).nullable().optional(),
    diagnosis_id: z.string().uuid().nullable().optional(),
    doctor_id: z.string().uuid().nullable().optional(),
    status_atual: z.string().max(150).nullable().optional(),
    atividades: z.string().nullable().optional(),
    cd_atendimento_mv: z.string().max(20).nullable().optional(),
    cd_cid_mv: z.string().max(10).nullable().optional(),
    diagnosis_mv: z.string().max(500).nullable().optional(),
    doctor_mv: z.string().max(200).nullable().optional(),
    especialidade_mv: z.string().max(150).nullable().optional(),
  })
  .refine((d) => Boolean(d.patient_id || d.patient), {
    message: 'Informe o paciente (busque pelo atendimento SoulMV)',
    path: ['patient_id'],
  });

type PcInput = z.infer<typeof pesquisaClinicaSchema>;

type PcRow = Record<string, unknown> & {
  diagnosis_name: string | null;
  diagnosis_mv: string | null;
  cd_cid_mv: string | null;
  doctor_name: string | null;
  doctor_mv: string | null;
};

/** Catálogo do sistema tem prioridade; senão mostra o que veio do MV. */
function comFallbackMv(r: PcRow): PcRow {
  const diagMv = r.diagnosis_mv ? (r.cd_cid_mv ? r.cd_cid_mv + ' - ' : '') + r.diagnosis_mv : null;
  return { ...r, diagnosis_name: r.diagnosis_name ?? diagMv, doctor_name: r.doctor_name ?? r.doctor_mv };
}

router.get('/', asyncHandler(async (req, res) => {
  const { search, doctor_id, diagnosis_id, page = '1', pageSize = '50' } = req.query as Record<string, string>;
  const p = Math.max(1, parseInt(page, 10) || 1);
  const ps = Math.min(200, Math.max(1, parseInt(pageSize, 10) || 50));

  const buildBase = () => {
    let q = db('pesquisa_clinica as pc')
      .leftJoin('patients as pat', 'pat.id', 'pc.patient_id')
      .whereNull('pc.deleted_at');
    if (search) {
      const termo = '%' + search.trim() + '%';
      q = q.where((w) => {
        w.where('pat.name', 'ilike', termo)
          .orWhere('pat.medical_record', 'ilike', termo)
          .orWhere('pc.cd_atendimento_mv', 'ilike', termo)
          .orWhere('pc.estudo', 'ilike', termo);
      });
    }
    if (doctor_id) q = q.where('pc.doctor_id', doctor_id);
    if (diagnosis_id) q = q.where('pc.diagnosis_id', diagnosis_id);
    return q;
  };

  const [totalRow, rows] = await Promise.all([
    buildBase().count('pc.id as c').first(),
    buildBase()
      .leftJoin('diagnoses as diag', 'diag.id', 'pc.diagnosis_id')
      .leftJoin('doctors as doc', 'doc.id', 'pc.doctor_id')
      .select(
        'pc.*',
        'pat.name as patient_name', 'pat.medical_record',
        'diag.name as diagnosis_name',
        'doc.name as doctor_name',
      )
      .orderBy('pc.created_at', 'desc')
      .limit(ps).offset((p - 1) * ps),
  ]);

  res.json({
    data: (rows as PcRow[]).map(comFallbackMv),
    total: Number((totalRow as { c: string })?.c ?? 0),
    page: p,
    pageSize: ps,
  });
}));

// ─── Busca pelo atendimento SoulMV (Novo Registro) ──────────────────────────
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

router.get('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const row = await db('pesquisa_clinica as pc')
    .leftJoin('patients as pat', 'pat.id', 'pc.patient_id')
    .leftJoin('diagnoses as diag', 'diag.id', 'pc.diagnosis_id')
    .leftJoin('doctors as doc', 'doc.id', 'pc.doctor_id')
    .whereNull('pc.deleted_at').where('pc.id', id)
    .select(
      'pc.*',
      'pat.name as patient_name', 'pat.medical_record', 'pat.birth_date',
      'diag.name as diagnosis_name',
      'doc.name as doctor_name',
    )
    .first();
  if (!row) throw new NotFoundError('Registro não encontrado');
  res.json(comFallbackMv(row as PcRow));
}));

/** Usa o patient_id informado ou acha/cria o paciente pelo prontuário do MV. */
async function resolverPaciente(trx: Knex.Transaction, data: PcInput, userId: string | null): Promise<string> {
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

function camposRegistro(data: PcInput) {
  return {
    estudo: data.estudo,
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

router.post('/', asyncHandler(async (req, res) => {
  const data = pesquisaClinicaSchema.parse(req.body);
  const userId = req.auth?.sub ?? null;
  const row = await db.transaction(async (trx) => {
    const patientId = await resolverPaciente(trx, data, userId);
    const [r] = await trx('pesquisa_clinica')
      .insert({ patient_id: patientId, ...camposRegistro(data), created_by: userId, updated_by: userId })
      .returning('*');
    return r;
  });
  await auditService.log({ req, tableName: 'pesquisa_clinica', recordId: row.id, action: 'INSERT', newValue: data });
  res.status(201).json(row);
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const data = pesquisaClinicaSchema.parse(req.body);
  const userId = req.auth?.sub ?? null;
  const before = await db('pesquisa_clinica').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db.transaction(async (trx) => {
    const patientId = await resolverPaciente(trx, data, userId);
    await trx('pesquisa_clinica').where({ id }).update({
      patient_id: patientId,
      ...camposRegistro(data),
      updated_by: userId,
      updated_at: db.fn.now(),
    });
  });
  await auditService.log({ req, tableName: 'pesquisa_clinica', recordId: id, action: 'UPDATE', oldValue: before, newValue: data });
  res.status(204).send();
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const before = await db('pesquisa_clinica').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db('pesquisa_clinica').where({ id }).update({ deleted_at: db.fn.now(), updated_by: req.auth?.sub ?? null });
  await auditService.log({ req, tableName: 'pesquisa_clinica', recordId: id, action: 'DELETE' });
  res.status(204).send();
}));

export default router;
