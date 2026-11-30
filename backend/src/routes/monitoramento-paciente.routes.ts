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
  data_monitoramento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  envio_orientacoes: z.boolean().optional().default(false),
  consulta_enfermagem: z.boolean().optional().default(false),
  avaliacao_48h: z.boolean().optional().default(false),
  avaliacao_semanal: z.boolean().optional().default(false),
  contato_telefonico: z.boolean().optional().default(false),
  observacoes: z.string().nullable().optional(),
});

router.get('/', asyncHandler(async (req, res) => {
  const { search, data_inicio, data_fim, page = '1', pageSize = '50' } = req.query as Record<string, string>;
  const p = Math.max(1, parseInt(page));
  const ps = Math.min(200, Math.max(1, parseInt(pageSize)));

  const buildBase = () => {
    let q = db('monitoramento_paciente as mp')
      .leftJoin('patients as pat', 'pat.id', 'mp.patient_id')
      .whereNull('mp.deleted_at');
    if (search) q = q.where('pat.name', 'ilike', `%${search}%`);
    if (data_inicio) q = q.where('mp.data_monitoramento', '>=', data_inicio);
    if (data_fim) q = q.where('mp.data_monitoramento', '<=', data_fim);
    return q;
  };

  const [totalRow, rows] = await Promise.all([
    buildBase().count('mp.id as c').first(),
    buildBase()
      .select('mp.*', 'pat.name as patient_name', 'pat.medical_record')
      .orderBy('mp.data_monitoramento', 'desc')
      .limit(ps).offset((p - 1) * ps),
  ]);

  res.json({ data: rows, total: Number((totalRow as { c: string })?.c ?? 0), page: p, pageSize: ps });
}));

router.get('/dashboard', asyncHandler(async (_req, res) => {
  const total = await db('monitoramento_paciente').whereNull('deleted_at').count('id as c').first();

  const porMes = await db('monitoramento_paciente')
    .whereNull('deleted_at')
    .select(db.raw("TO_CHAR(data_monitoramento, 'YYYY-MM') as mes"))
    .count('id as total')
    .groupByRaw("TO_CHAR(data_monitoramento, 'YYYY-MM')")
    .orderByRaw("TO_CHAR(data_monitoramento, 'YYYY-MM') desc")
    .limit(12);

  const totais = await db('monitoramento_paciente').whereNull('deleted_at')
    .select(
      db.raw('COUNT(*) as total'),
      db.raw('SUM(CASE WHEN envio_orientacoes THEN 1 ELSE 0 END) as envio_orientacoes'),
      db.raw('SUM(CASE WHEN consulta_enfermagem THEN 1 ELSE 0 END) as consulta_enfermagem'),
      db.raw('SUM(CASE WHEN avaliacao_48h THEN 1 ELSE 0 END) as avaliacao_48h'),
      db.raw('SUM(CASE WHEN avaliacao_semanal THEN 1 ELSE 0 END) as avaliacao_semanal'),
      db.raw('SUM(CASE WHEN contato_telefonico THEN 1 ELSE 0 END) as contato_telefonico'),
    )
    .first();

  res.json({ total: Number((total as { c: string })?.c ?? 0), porMes, totais });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const row = await db('monitoramento_paciente as mp')
    .leftJoin('patients as pat', 'pat.id', 'mp.patient_id')
    .whereNull('mp.deleted_at').where('mp.id', id)
    .select('mp.*', 'pat.name as patient_name', 'pat.medical_record', 'pat.birth_date')
    .first();
  if (!row) throw new NotFoundError('Registro não encontrado');
  res.json(row);
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = schema.parse(req.body);
  const userId = req.auth?.sub ?? null;
  const [row] = await db('monitoramento_paciente').insert({ ...data, created_by: userId, updated_by: userId }).returning('*');
  await auditService.log({ req, tableName: 'monitoramento_paciente', recordId: row.id, action: 'INSERT', newValue: data });
  res.status(201).json(row);
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const data = schema.parse(req.body);
  const before = await db('monitoramento_paciente').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db('monitoramento_paciente').where({ id }).update({ ...data, updated_by: req.auth?.sub ?? null, updated_at: db.fn.now() });
  await auditService.log({ req, tableName: 'monitoramento_paciente', recordId: id, action: 'UPDATE', oldValue: before, newValue: data });
  res.status(204).send();
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const before = await db('monitoramento_paciente').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db('monitoramento_paciente').where({ id }).update({ deleted_at: db.fn.now(), updated_by: req.auth?.sub ?? null });
  await auditService.log({ req, tableName: 'monitoramento_paciente', recordId: id, action: 'DELETE' });
  res.status(204).send();
}));

export default router;
