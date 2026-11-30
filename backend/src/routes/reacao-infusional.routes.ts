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

const reacaoSchema = z.object({
  patient_id: z.string().uuid(),
  data_reacao: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  medicacao_id: z.string().uuid().nullable().optional(),
  ciclo: z.string().max(50).nullable().optional(),
  gravidade_id: z.string().uuid().nullable().optional(),
  conduta_id: z.string().uuid().nullable().optional(),
  observacao: z.string().nullable().optional(),
});

router.get('/', asyncHandler(async (req, res) => {
  const { search, medicacao_id, gravidade_id, data_inicio, data_fim, page = '1', pageSize = '50' } = req.query as Record<string, string>;
  const p = Math.max(1, parseInt(page));
  const ps = Math.min(200, Math.max(1, parseInt(pageSize)));

  const buildBase = () => {
    let q = db('reacoes_infusionais as ri')
      .leftJoin('patients as pat', 'pat.id', 'ri.patient_id')
      .whereNull('ri.deleted_at');
    if (search) q = q.where('pat.name', 'ilike', `%${search}%`);
    if (medicacao_id) q = q.where('ri.medicacao_id', medicacao_id);
    if (gravidade_id) q = q.where('ri.gravidade_id', gravidade_id);
    if (data_inicio) q = q.where('ri.data_reacao', '>=', data_inicio);
    if (data_fim) q = q.where('ri.data_reacao', '<=', data_fim);
    return q;
  };

  const [totalRow, rows] = await Promise.all([
    buildBase().count('ri.id as c').first(),
    buildBase()
      .leftJoin('ri_medicacoes as med', 'med.id', 'ri.medicacao_id')
      .leftJoin('ri_graus_gravidade as grav', 'grav.id', 'ri.gravidade_id')
      .leftJoin('ri_condutas as cond', 'cond.id', 'ri.conduta_id')
      .select(
        'ri.*',
        'pat.name as patient_name', 'pat.medical_record',
        'med.nome as medicacao_nome', 'grav.nome as gravidade_nome', 'cond.nome as conduta_nome',
      )
      .orderBy('ri.data_reacao', 'desc')
      .limit(ps).offset((p - 1) * ps),
  ]);

  res.json({ data: rows, total: Number((totalRow as { c: string })?.c ?? 0), page: p, pageSize: ps });
}));

router.get('/dashboard', asyncHandler(async (_req, res) => {
  const total = await db('reacoes_infusionais').whereNull('deleted_at').count('id as c').first();

  const porMes = await db('reacoes_infusionais')
    .whereNull('deleted_at')
    .select(db.raw("TO_CHAR(data_reacao, 'YYYY-MM') as mes"))
    .count('id as total')
    .groupByRaw("TO_CHAR(data_reacao, 'YYYY-MM')")
    .orderByRaw("TO_CHAR(data_reacao, 'YYYY-MM') desc")
    .limit(12);

  const porMedicacao = await db('reacoes_infusionais as ri')
    .whereNull('ri.deleted_at')
    .leftJoin('ri_medicacoes as m', 'm.id', 'ri.medicacao_id')
    .select('m.nome as nome').count('ri.id as total')
    .groupBy('m.nome').orderBy('total', 'desc').limit(10);

  const porGravidade = await db('reacoes_infusionais as ri')
    .whereNull('ri.deleted_at')
    .leftJoin('ri_graus_gravidade as g', 'g.id', 'ri.gravidade_id')
    .select('g.nome as nome').count('ri.id as total')
    .groupBy('g.nome').orderBy('total', 'desc');

  res.json({ total: Number((total as { c: string })?.c ?? 0), porMes, porMedicacao, porGravidade });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const row = await db('reacoes_infusionais as ri')
    .leftJoin('patients as pat', 'pat.id', 'ri.patient_id')
    .leftJoin('ri_medicacoes as med', 'med.id', 'ri.medicacao_id')
    .leftJoin('ri_graus_gravidade as grav', 'grav.id', 'ri.gravidade_id')
    .leftJoin('ri_condutas as cond', 'cond.id', 'ri.conduta_id')
    .whereNull('ri.deleted_at').where('ri.id', id)
    .select(
      'ri.*',
      'pat.name as patient_name', 'pat.medical_record', 'pat.birth_date', 'pat.insurance as convenio',
      'med.nome as medicacao_nome', 'grav.nome as gravidade_nome', 'cond.nome as conduta_nome',
    )
    .first();
  if (!row) throw new NotFoundError('Registro não encontrado');
  res.json(row);
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = reacaoSchema.parse(req.body);
  const userId = req.auth?.sub ?? null;
  const [row] = await db('reacoes_infusionais').insert({ ...data, created_by: userId, updated_by: userId }).returning('*');
  await auditService.log({ req, tableName: 'reacoes_infusionais', recordId: row.id, action: 'INSERT', newValue: data });
  res.status(201).json(row);
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const data = reacaoSchema.parse(req.body);
  const before = await db('reacoes_infusionais').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db('reacoes_infusionais').where({ id }).update({ ...data, updated_by: req.auth?.sub ?? null, updated_at: db.fn.now() });
  await auditService.log({ req, tableName: 'reacoes_infusionais', recordId: id, action: 'UPDATE', oldValue: before, newValue: data });
  res.status(204).send();
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const before = await db('reacoes_infusionais').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db('reacoes_infusionais').where({ id }).update({ deleted_at: db.fn.now(), updated_by: req.auth?.sub ?? null });
  await auditService.log({ req, tableName: 'reacoes_infusionais', recordId: id, action: 'DELETE' });
  res.status(204).send();
}));

export default router;
