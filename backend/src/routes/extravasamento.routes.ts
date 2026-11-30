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

const extravasamentoSchema = z.object({
  patient_id: z.string().uuid(),
  data_extravasamento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  medicamento_id: z.string().uuid().nullable().optional(),
  classificacao_id: z.string().uuid().nullable().optional(),
  via_acesso_id: z.string().uuid().nullable().optional(),
  dispositivo_id: z.string().uuid().nullable().optional(),
  sinais_sintomas: z.string().nullable().optional(),
  tipo_compressa_id: z.string().uuid().nullable().optional(),
  antidoto_id: z.string().uuid().nullable().optional(),
  observacao: z.string().nullable().optional(),
});

router.get('/', asyncHandler(async (req, res) => {
  const { search, medicamento_id, classificacao_id, data_inicio, data_fim, page = '1', pageSize = '50' } = req.query as Record<string, string>;
  const p = Math.max(1, parseInt(page));
  const ps = Math.min(200, Math.max(1, parseInt(pageSize)));

  const buildBase = () => {
    let q = db('extravasamentos as e')
      .leftJoin('patients as pat', 'pat.id', 'e.patient_id')
      .whereNull('e.deleted_at');
    if (search) q = q.where('pat.name', 'ilike', `%${search}%`);
    if (medicamento_id) q = q.where('e.medicamento_id', medicamento_id);
    if (classificacao_id) q = q.where('e.classificacao_id', classificacao_id);
    if (data_inicio) q = q.where('e.data_extravasamento', '>=', data_inicio);
    if (data_fim) q = q.where('e.data_extravasamento', '<=', data_fim);
    return q;
  };

  const [totalRow, rows] = await Promise.all([
    buildBase().count('e.id as c').first(),
    buildBase()
      .leftJoin('ext_medicamentos as med', 'med.id', 'e.medicamento_id')
      .leftJoin('ext_classificacoes as cl', 'cl.id', 'e.classificacao_id')
      .leftJoin('ext_vias_acesso as va', 'va.id', 'e.via_acesso_id')
      .leftJoin('ext_dispositivos as disp', 'disp.id', 'e.dispositivo_id')
      .leftJoin('ext_tipos_compressa as tc', 'tc.id', 'e.tipo_compressa_id')
      .leftJoin('ext_antidotos as ant', 'ant.id', 'e.antidoto_id')
      .select(
        'e.*',
        'pat.name as patient_name', 'pat.medical_record',
        'med.nome as medicamento_nome', 'cl.nome as classificacao_nome',
        'va.nome as via_acesso_nome', 'disp.nome as dispositivo_nome',
        'tc.nome as tipo_compressa_nome', 'ant.nome as antidoto_nome',
      )
      .orderBy('e.data_extravasamento', 'desc')
      .limit(ps).offset((p - 1) * ps),
  ]);

  res.json({ data: rows, total: Number((totalRow as { c: string })?.c ?? 0), page: p, pageSize: ps });
}));

router.get('/dashboard', asyncHandler(async (_req, res) => {
  const total = await db('extravasamentos').whereNull('deleted_at').count('id as c').first();

  const porMes = await db('extravasamentos')
    .whereNull('deleted_at')
    .select(db.raw("TO_CHAR(data_extravasamento, 'YYYY-MM') as mes"))
    .count('id as total')
    .groupByRaw("TO_CHAR(data_extravasamento, 'YYYY-MM')")
    .orderByRaw("TO_CHAR(data_extravasamento, 'YYYY-MM') desc")
    .limit(12);

  const porMedicamento = await db('extravasamentos as e')
    .whereNull('e.deleted_at')
    .leftJoin('ext_medicamentos as m', 'm.id', 'e.medicamento_id')
    .select('m.nome as nome').count('e.id as total')
    .groupBy('m.nome').orderBy('total', 'desc').limit(10);

  const porClassificacao = await db('extravasamentos as e')
    .whereNull('e.deleted_at')
    .leftJoin('ext_classificacoes as c', 'c.id', 'e.classificacao_id')
    .select('c.nome as nome').count('e.id as total')
    .groupBy('c.nome').orderBy('total', 'desc');

  const porDispositivo = await db('extravasamentos as e')
    .whereNull('e.deleted_at')
    .leftJoin('ext_dispositivos as d', 'd.id', 'e.dispositivo_id')
    .select('d.nome as nome').count('e.id as total')
    .groupBy('d.nome').orderBy('total', 'desc');

  res.json({ total: Number((total as { c: string })?.c ?? 0), porMes, porMedicamento, porClassificacao, porDispositivo });
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const row = await db('extravasamentos as e')
    .leftJoin('patients as pat', 'pat.id', 'e.patient_id')
    .leftJoin('ext_medicamentos as med', 'med.id', 'e.medicamento_id')
    .leftJoin('ext_classificacoes as cl', 'cl.id', 'e.classificacao_id')
    .leftJoin('ext_vias_acesso as va', 'va.id', 'e.via_acesso_id')
    .leftJoin('ext_dispositivos as disp', 'disp.id', 'e.dispositivo_id')
    .leftJoin('ext_tipos_compressa as tc', 'tc.id', 'e.tipo_compressa_id')
    .leftJoin('ext_antidotos as ant', 'ant.id', 'e.antidoto_id')
    .whereNull('e.deleted_at').where('e.id', id)
    .select(
      'e.*',
      'pat.name as patient_name', 'pat.medical_record', 'pat.birth_date', 'pat.insurance as convenio',
      'med.nome as medicamento_nome', 'cl.nome as classificacao_nome',
      'va.nome as via_acesso_nome', 'disp.nome as dispositivo_nome',
      'tc.nome as tipo_compressa_nome', 'ant.nome as antidoto_nome',
    )
    .first();
  if (!row) throw new NotFoundError('Registro não encontrado');
  res.json(row);
}));

router.post('/', asyncHandler(async (req, res) => {
  const data = extravasamentoSchema.parse(req.body);
  const userId = req.auth?.sub ?? null;
  const [row] = await db('extravasamentos').insert({ ...data, created_by: userId, updated_by: userId }).returning('*');
  await auditService.log({ req, tableName: 'extravasamentos', recordId: row.id, action: 'INSERT', newValue: data });
  res.status(201).json(row);
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const data = extravasamentoSchema.parse(req.body);
  const before = await db('extravasamentos').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db('extravasamentos').where({ id }).update({ ...data, updated_by: req.auth?.sub ?? null, updated_at: db.fn.now() });
  await auditService.log({ req, tableName: 'extravasamentos', recordId: id, action: 'UPDATE', oldValue: before, newValue: data });
  res.status(204).send();
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const id = uuidSchema.parse(req.params.id);
  const before = await db('extravasamentos').where({ id }).whereNull('deleted_at').first();
  if (!before) throw new NotFoundError('Registro não encontrado');
  await db('extravasamentos').where({ id }).update({ deleted_at: db.fn.now(), updated_by: req.auth?.sub ?? null });
  await auditService.log({ req, tableName: 'extravasamentos', recordId: id, action: 'DELETE' });
  res.status(204).send();
}));

export default router;
