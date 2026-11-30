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

const schema = z.object({
  patient_id: z.string().uuid(),
  medicacao_id: z.string().uuid().nullable().optional(),
  ciclo: z.string().max(100).nullable().optional(),
  data_inicio_ciclo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  avaliacao_1a_semana: z.boolean().optional().default(false),
  observacoes: z.string().nullable().optional(),
});

router.get('/', asyncHandler(async (req, res) => {
  const { search, medicacao_id, page = '1', pageSize = '50' } = req.query as Record<string, string>;
  const p = Math.max(1, parseInt(page));
  const ps = Math.min(200, Math.max(1, parseInt(pageSize)));

  // Query de dados
  let q = db('monitoramento_oral as mo')
    .leftJoin('patients as pat', 'pat.id', 'mo.patient_id')
    .leftJoin('mon_medicacoes_orais as med', 'med.id', 'mo.medicacao_id')
    .whereNull('mo.deleted_at')
    .select('mo.*', 'pat.name as patient_name', 'pat.medical_record', 'med.nome as medicacao_nome');

  if (search) q = q.where('pat.name', 'ilike', `%${search}%`);
  if (medicacao_id) q = q.where('mo.medicacao_id', medicacao_id);

  // Query de total separada (sem select de colunas)
  let countQ = db('monitoramento_oral as mo')
    .leftJoin('patients as pat', 'pat.id', 'mo.patient_id')
    .whereNull('mo.deleted_at');

  if (search) countQ = countQ.where('pat.name', 'ilike', `%${search}%`);
  if (medicacao_id) countQ = countQ.where('mo.medicacao_id', medicacao_id);

  const [totalRow, rows] = await Promise.all([
    countQ.count('mo.id as c').first(),
    q.orderBy('mo.created_at', 'desc').limit(ps).offset((p - 1) * ps),
  ]);

  res.json({ data: rows, total: Number((totalRow as { c: string })?.c ?? 0), page: p, pageSize: ps });
}));

router.get('/dashboard', asyncHandler(async (_req, res) => {
  const total = await db('monitoramento_oral').whereNull('deleted_at').count('id as c').first();

  const porMedicacao = await db('monitoramento_oral as mo')
    .whereNull('mo.deleted_at')
    .leftJoin('mon_medicacoes_orais as m', 'm.id', 'mo.medicacao_id')
    .select('m.nome as nome')
    .count('mo.id as total')
    .groupBy('m.nome')
    .orderBy('total', 'desc')
    .limit(10);

  const avaliados = await db('monitoramento_oral')
    .whereNull('deleted_at')
    .where('avaliacao_1a_semana', true)
    .count('id as c')
    .first();

  res.json({ total: Number((total as { c: string })?.c ?? 0), porMedicacao, avaliados: Number((avaliados as { c: string })?.c ?? 0) });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const row = await db('monitoramento_oral as mo')
    .leftJoin('patients as pat', 'pat.id', 'mo.patient_id')
    .leftJoin('mon_medicacoes_orais as med', 'med.id', 'mo.medicacao_id')
    .whereNull('mo.deleted_at')
    .where('mo.id', id)
    .select('mo.*', 'pat.name as patient_name', 'pat.medical_record', 'pat.birth_date', 'med.nome as medicacao_nome')
    .first();
  if (!row) throw new NotFoundError('Registro não encontrado');
  res.json(row);
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = schema.parse(req.body);
  const userId = req.auth?.sub ?? null;
  const [row] = await db('monitoramento_oral').insert({ ...data, created_by: userId, updated_by: userId }).returning('*');
  await auditService.log({ req, tableName: 'monitoramento_oral', recordId: row.id, action: 'INSERT', newValue: data });
  res.status(201).json(row);
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const data = schema.parse(req.body);
  const before = await db('monitoramento_oral').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db('monitoramento_oral').where({ id }).update({ ...data, updated_by: req.auth?.sub ?? null, updated_at: db.fn.now() });
  await auditService.log({ req, tableName: 'monitoramento_oral', recordId: id, action: 'UPDATE', oldValue: before, newValue: data });
  res.status(204).send();
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const before = await db('monitoramento_oral').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db('monitoramento_oral').where({ id }).update({ deleted_at: db.fn.now(), updated_by: req.auth?.sub ?? null });
  await auditService.log({ req, tableName: 'monitoramento_oral', recordId: id, action: 'DELETE' });
  res.status(204).send();
}));

export default router;
