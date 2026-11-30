import { Router } from 'express';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { requireAdmin } from '../middleware/authorize';
import { asyncHandler } from '../utils/async-handler';
import { auditService } from '../services/audit.service';
import { NotFoundError } from '../utils/errors';
import { z } from 'zod';

const router = Router();
router.use(authenticate);

const uuidSchema = z.string().uuid();
const nameSchema = z.object({ nome: z.string().min(1).max(300), active: z.boolean().optional() });

function makeCrud(tableName: string, label: string) {
  router.get(`/${tableName}`, asyncHandler(async (req, res) => {
    const onlyActive = String(req.query.onlyActive ?? 'false') === 'true';
    let q = db(tableName).whereNull('deleted_at');
    if (onlyActive) q = q.andWhere('active', true);
    res.json(await q.select('*').orderBy('nome'));
  }));

  router.post(`/${tableName}`, requireAdmin, asyncHandler(async (req, res) => {
    const data = nameSchema.parse(req.body);
    const [row] = await db(tableName).insert(data).returning('*');
    await auditService.log({ req, tableName, recordId: row.id, action: 'INSERT', newValue: data });
    res.status(201).json(row);
  }));

  router.put(`/${tableName}/:id`, requireAdmin, asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const data = nameSchema.parse(req.body);
    const before = await db(tableName).where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError(`${label} não encontrado`);
    await db(tableName).where({ id }).update(data);
    await auditService.log({ req, tableName, recordId: id, action: 'UPDATE', oldValue: before, newValue: data });
    res.status(204).send();
  }));

  router.patch(`/${tableName}/:id/active`, requireAdmin, asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const active = Boolean(req.body?.active);
    const before = await db(tableName).where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError(`${label} não encontrado`);
    await db(tableName).where({ id }).update({ active });
    await auditService.log({ req, tableName, recordId: id, action: 'UPDATE', fieldName: 'active', oldValue: before.active, newValue: active });
    res.status(204).send();
  }));

  router.delete(`/${tableName}/:id`, requireAdmin, asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const before = await db(tableName).where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError(`${label} não encontrado`);
    await db(tableName).where({ id }).update({ deleted_at: db.fn.now() });
    await auditService.log({ req, tableName, recordId: id, action: 'DELETE' });
    res.status(204).send();
  }));
}

// Extravasamento
makeCrud('ext_classificacoes', 'Classificação');
makeCrud('ext_medicamentos', 'Medicamento');
makeCrud('ext_vias_acesso', 'Via de acesso');
makeCrud('ext_dispositivos', 'Dispositivo');
makeCrud('ext_tipos_compressa', 'Tipo de compressa');
makeCrud('ext_antidotos', 'Antídoto');

// Reação Infusional
makeCrud('ri_medicacoes', 'Medicação');
makeCrud('ri_graus_gravidade', 'Grau de gravidade');
makeCrud('ri_condutas', 'Conduta');

// Derramamento
makeCrud('der_medicamentos', 'Medicamento');
makeCrud('der_causas', 'Causa');
makeCrud('der_condutas', 'Conduta');
makeCrud('der_setores', 'Setor/Unidade');

// Monitoramento Oral
makeCrud('mon_medicacoes_orais', 'Medicação Oral');

export default router;