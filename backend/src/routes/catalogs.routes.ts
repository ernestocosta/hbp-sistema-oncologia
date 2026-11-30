import { Router } from 'express';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { requireAdmin } from '../middleware/authorize';
import { asyncHandler } from '../utils/async-handler';
import { auditService } from '../services/audit.service';
import { doctorSchema, diagnosisSchema, protocolSchema, uuidSchema } from '../validators/schemas';
import { NotFoundError, ConflictError } from '../utils/errors';

const router = Router();
router.use(authenticate);

/**
 * Verifica se um catálogo está em uso por algum tratamento.
 * Retorna lista de até 10 pacientes vinculados para mensagem amigável.
 */
async function checkInUse(
  fk: 'doctor_id' | 'diagnosis_id' | 'protocol_id',
  id: string,
): Promise<{ count: number; samples: { name: string; medicalRecord: string | null }[] }> {
  const countRow = await db('treatments')
    .where(fk, id)
    .whereNull('deleted_at')
    .count<{ c: string }[]>('id as c')
    .first();
  const count = Number(countRow?.c ?? 0);
  if (count === 0) return { count: 0, samples: [] };

  const samples = await db('treatments as t')
    .innerJoin('patients as p', 'p.id', 't.patient_id')
    .where(`t.${fk}`, id)
    .whereNull('t.deleted_at')
    .whereNull('p.deleted_at')
    .limit(10)
    .select('p.name', 'p.medical_record as medicalRecord');
  return { count, samples };
}

function buildInUseMessage(
  entity: string,
  data: { count: number; samples: { name: string; medicalRecord: string | null }[] },
): string {
  const list = data.samples
    .map((s) => (s.medicalRecord ? `${s.name} (prontuário ${s.medicalRecord})` : s.name))
    .join(', ');
  const extra = data.count > data.samples.length ? ` e mais ${data.count - data.samples.length}` : '';
  return `Não é possível excluir: este ${entity} está em uso em ${data.count} tratamento(s). Pacientes: ${list}${extra}. Para impedir novos usos, utilize Desativar.`;
}

// =====================================================================
// DOCTORS
// =====================================================================
router.get(
  '/doctors',
  asyncHandler(async (req, res) => {
    const onlyActive = String(req.query.onlyActive ?? 'false') === 'true';
    let q = db('doctors').whereNull('deleted_at');
    if (onlyActive) q = q.andWhere('active', true);
    const rows = await q.select('*').orderBy('name');
    res.json(rows);
  }),
);

router.post(
  '/doctors',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const data = doctorSchema.parse(req.body);
    const [row] = await db('doctors').insert(data).returning('*');
    await auditService.log({ req, tableName: 'doctors', recordId: row.id, action: 'INSERT', newValue: data });
    res.status(201).json(row);
  }),
);

router.put(
  '/doctors/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const data = doctorSchema.parse(req.body);
    const before = await db('doctors').where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError('Médico não encontrado');
    await db('doctors').where({ id }).update(data);
    await auditService.logDiff({
      req,
      tableName: 'doctors',
      recordId: id,
      before,
      after: { ...before, ...data },
      keys: ['name', 'crm', 'specialty', 'active'],
    });
    res.status(204).send();
  }),
);

router.patch(
  '/doctors/:id/active',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const active = Boolean(req.body?.active);
    const before = await db('doctors').where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError('Médico não encontrado');
    await db('doctors').where({ id }).update({ active });
    await auditService.log({
      req,
      tableName: 'doctors',
      recordId: id,
      action: 'UPDATE',
      fieldName: 'active',
      oldValue: before.active,
      newValue: active,
    });
    res.status(204).send();
  }),
);

router.delete(
  '/doctors/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const before = await db('doctors').where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError('Médico não encontrado');
    const inUse = await checkInUse('doctor_id', id);
    if (inUse.count > 0) throw new ConflictError(buildInUseMessage('médico', inUse));
    await db('doctors').where({ id }).update({ deleted_at: db.fn.now() });
    await auditService.log({ req, tableName: 'doctors', recordId: id, action: 'DELETE' });
    res.status(204).send();
  }),
);

// =====================================================================
// DIAGNOSES
// =====================================================================
router.get(
  '/diagnoses',
  asyncHandler(async (req, res) => {
    const onlyActive = String(req.query.onlyActive ?? 'false') === 'true';
    let q = db('diagnoses').whereNull('deleted_at');
    if (onlyActive) q = q.andWhere('active', true);
    const rows = await q.select('*').orderBy('name');
    res.json(rows);
  }),
);

router.post(
  '/diagnoses',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const data = diagnosisSchema.parse(req.body);
    const [row] = await db('diagnoses').insert(data).returning('*');
    await auditService.log({ req, tableName: 'diagnoses', recordId: row.id, action: 'INSERT', newValue: data });
    res.status(201).json(row);
  }),
);

router.put(
  '/diagnoses/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const data = diagnosisSchema.parse(req.body);
    const before = await db('diagnoses').where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError('Diagnóstico não encontrado');
    await db('diagnoses').where({ id }).update(data);
    await auditService.logDiff({
      req,
      tableName: 'diagnoses',
      recordId: id,
      before,
      after: { ...before, ...data },
      keys: ['name', 'cid', 'description', 'specialty', 'active'],
    });
    res.status(204).send();
  }),
);

router.patch(
  '/diagnoses/:id/active',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const active = Boolean(req.body?.active);
    const before = await db('diagnoses').where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError('Diagnóstico não encontrado');
    await db('diagnoses').where({ id }).update({ active });
    await auditService.log({
      req,
      tableName: 'diagnoses',
      recordId: id,
      action: 'UPDATE',
      fieldName: 'active',
      oldValue: before.active,
      newValue: active,
    });
    res.status(204).send();
  }),
);

router.delete(
  '/diagnoses/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const before = await db('diagnoses').where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError('Diagnóstico não encontrado');
    const inUse = await checkInUse('diagnosis_id', id);
    if (inUse.count > 0) throw new ConflictError(buildInUseMessage('diagnóstico', inUse));
    await db('diagnoses').where({ id }).update({ deleted_at: db.fn.now() });
    await auditService.log({ req, tableName: 'diagnoses', recordId: id, action: 'DELETE' });
    res.status(204).send();
  }),
);

// =====================================================================
// PROTOCOLS
// =====================================================================
router.get(
  '/protocols',
  asyncHandler(async (req, res) => {
    const onlyActive = String(req.query.onlyActive ?? 'false') === 'true';
    let q = db('protocols').whereNull('deleted_at');
    if (onlyActive) q = q.andWhere('active', true);
    const rows = await q.select('*').orderBy('name');
    res.json(rows.map((r) => ({ ...r, totalCycles: r.total_cycles })));
  }),
);

router.post(
  '/protocols',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const data = protocolSchema.parse(req.body);
    const [row] = await db('protocols')
      .insert({
        name: data.name,
        description: data.description,
        total_cycles: data.totalCycles ?? null,
        active: data.active ?? true,
      })
      .returning('*');
    await auditService.log({ req, tableName: 'protocols', recordId: row.id, action: 'INSERT', newValue: data });
    res.status(201).json(row);
  }),
);

router.put(
  '/protocols/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const data = protocolSchema.parse(req.body);
    const before = await db('protocols').where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError('Protocolo não encontrado');
    await db('protocols')
      .where({ id })
      .update({
        name: data.name,
        description: data.description,
        total_cycles: data.totalCycles ?? null,
        active: data.active ?? before.active,
      });
    await auditService.log({ req, tableName: 'protocols', recordId: id, action: 'UPDATE', newValue: data });
    res.status(204).send();
  }),
);

router.patch(
  '/protocols/:id/active',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const active = Boolean(req.body?.active);
    const before = await db('protocols').where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError('Protocolo não encontrado');
    await db('protocols').where({ id }).update({ active });
    await auditService.log({
      req,
      tableName: 'protocols',
      recordId: id,
      action: 'UPDATE',
      fieldName: 'active',
      oldValue: before.active,
      newValue: active,
    });
    res.status(204).send();
  }),
);

router.delete(
  '/protocols/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const before = await db('protocols').where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError('Protocolo não encontrado');
    const inUse = await checkInUse('protocol_id', id);
    if (inUse.count > 0) throw new ConflictError(buildInUseMessage('protocolo', inUse));
    await db('protocols').where({ id }).update({ deleted_at: db.fn.now() });
    await auditService.log({ req, tableName: 'protocols', recordId: id, action: 'DELETE' });
    res.status(204).send();
  }),
);

export default router;