import { Router } from 'express';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';
import { auditService } from '../services/audit.service';
import { NotFoundError } from '../utils/errors';
import { z } from 'zod';

const router = Router();
router.use(authenticate);

const uuidSchema = z.string().uuid();

const derramamentoSchema = z.object({
  patient_id: z.string().uuid(),
  data_derramamento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  setor_id: z.string().uuid().nullable().optional(),
  medicamento_id: z.string().uuid().nullable().optional(),
  volume_estimado: z.string().max(100).nullable().optional(),
  causa_id: z.string().uuid().nullable().optional(),
  atingiu_profissional: z.boolean().optional().default(false),
  atingiu_paciente: z.boolean().optional().default(false),
  conduta_id: z.string().uuid().nullable().optional(),
  observacao: z.string().nullable().optional(),
  causa_texto: z.string().max(2000).nullable().optional()
    .transform((v) => (v && v.trim() ? v.trim() : null)),
  conduta_texto: z.string().max(2000).nullable().optional()
    .transform((v) => (v && v.trim() ? v.trim() : null)),
});

router.get('/', asyncHandler(async (req, res) => {
  const { search, medicamento_id, causa_id, data_inicio, data_fim, page = '1', pageSize = '50' } = req.query as Record<string, string>;
  const p = Math.max(1, parseInt(page));
  const ps = Math.min(200, Math.max(1, parseInt(pageSize)));

  const buildBase = () => {
    let q = db('derramamentos as d')
      .leftJoin('patients as pat', 'pat.id', 'd.patient_id')
      .whereNull('d.deleted_at');
    if (search) q = q.where('pat.name', 'ilike', `%${search}%`);
    if (medicamento_id) q = q.where('d.medicamento_id', medicamento_id);
    if (causa_id) q = q.where('d.causa_id', causa_id);
    if (data_inicio) q = q.where('d.data_derramamento', '>=', data_inicio);
    if (data_fim) q = q.where('d.data_derramamento', '<=', data_fim);
    return q;
  };

  const [totalRow, rows] = await Promise.all([
    buildBase().count('d.id as c').first(),
    buildBase()
      .leftJoin('der_setores as set', 'set.id', 'd.setor_id')
      .leftJoin('der_medicamentos as med', 'med.id', 'd.medicamento_id')
      .leftJoin('der_causas as cau', 'cau.id', 'd.causa_id')
      .leftJoin('der_condutas as con', 'con.id', 'd.conduta_id')
      .select(
        'd.*',
        'pat.name as patient_name', 'pat.medical_record',
        'set.nome as setor_nome', 'med.nome as medicamento_nome',
        'cau.nome as causa_nome', 'con.nome as conduta_nome',
      )
      .orderBy('d.data_derramamento', 'desc')
      .limit(ps).offset((p - 1) * ps),
  ]);

  res.json({ data: rows, total: Number((totalRow as { c: string })?.c ?? 0), page: p, pageSize: ps });
}));

router.get('/dashboard', asyncHandler(async (_req, res) => {
  const total = await db('derramamentos').whereNull('deleted_at').count('id as c').first();

  const porMes = await db('derramamentos')
    .whereNull('deleted_at')
    .select(db.raw("TO_CHAR(data_derramamento, 'YYYY-MM') as mes"))
    .count('id as total')
    .groupByRaw("TO_CHAR(data_derramamento, 'YYYY-MM')")
    .orderByRaw("TO_CHAR(data_derramamento, 'YYYY-MM') desc")
    .limit(12);

  const porMedicamento = await db('derramamentos as d')
    .whereNull('d.deleted_at')
    .leftJoin('der_medicamentos as m', 'm.id', 'd.medicamento_id')
    .select('m.nome as nome').count('d.id as total')
    .groupBy('m.nome').orderBy('total', 'desc').limit(10);

  const porCausa = await db('derramamentos as d')
    .whereNull('d.deleted_at')
    .leftJoin('der_causas as c', 'c.id', 'd.causa_id')
    .select(db.raw("COALESCE(NULLIF(TRIM(d.causa_texto), ''), c.nome, 'Não informada') as nome"))
    .count('d.id as total')
    .groupByRaw("COALESCE(NULLIF(TRIM(d.causa_texto), ''), c.nome, 'Não informada')")
    .orderBy('total', 'desc')
    .limit(10);

  const atingiuProfissional = await db('derramamentos').whereNull('deleted_at').where('atingiu_profissional', true).count('id as c').first();
  const atingiuPaciente = await db('derramamentos').whereNull('deleted_at').where('atingiu_paciente', true).count('id as c').first();

  res.json({
    total: Number((total as { c: string })?.c ?? 0),
    porMes, porMedicamento, porCausa,
    atingiuProfissional: Number((atingiuProfissional as { c: string })?.c ?? 0),
    atingiuPaciente: Number((atingiuPaciente as { c: string })?.c ?? 0),
  });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const row = await db('derramamentos as d')
    .leftJoin('patients as pat', 'pat.id', 'd.patient_id')
    .leftJoin('der_setores as set', 'set.id', 'd.setor_id')
    .leftJoin('der_medicamentos as med', 'med.id', 'd.medicamento_id')
    .leftJoin('der_causas as cau', 'cau.id', 'd.causa_id')
    .leftJoin('der_condutas as con', 'con.id', 'd.conduta_id')
    .whereNull('d.deleted_at').where('d.id', id)
    .select(
      'd.*',
      'pat.name as patient_name', 'pat.medical_record', 'pat.birth_date', 'pat.insurance as convenio',
      'set.nome as setor_nome', 'med.nome as medicamento_nome', 'cau.nome as causa_nome', 'con.nome as conduta_nome',
    )
    .first();
  if (!row) throw new NotFoundError('Registro não encontrado');
  res.json(row);
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = derramamentoSchema.parse(req.body);
  const userId = req.auth?.sub ?? null;
  const [row] = await db('derramamentos').insert({ ...data, created_by: userId, updated_by: userId }).returning('*');
  await auditService.log({ req, tableName: 'derramamentos', recordId: row.id, action: 'INSERT', newValue: data });
  res.status(201).json(row);
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const data = derramamentoSchema.parse(req.body);
  const before = await db('derramamentos').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db('derramamentos').where({ id }).update({ ...data, updated_by: req.auth?.sub ?? null, updated_at: db.fn.now() });
  await auditService.log({ req, tableName: 'derramamentos', recordId: id, action: 'UPDATE', oldValue: before, newValue: data });
  res.status(204).send();
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const before = await db('derramamentos').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db('derramamentos').where({ id }).update({ deleted_at: db.fn.now(), updated_by: req.auth?.sub ?? null });
  await auditService.log({ req, tableName: 'derramamentos', recordId: id, action: 'DELETE' });
  res.status(204).send();
}));

export default router;
