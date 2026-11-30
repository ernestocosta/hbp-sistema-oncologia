import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { requireAdmin } from '../middleware/authorize';
import { asyncHandler } from '../utils/async-handler';
import { auditService } from '../services/audit.service';
import { tokenService } from '../services/token.service';
import { NotFoundError, BadRequestError } from '../utils/errors';
import { ALL_ROLES } from '../types';

const router = Router();
router.use(authenticate);

// ─────────────────────────────────────────────────────────────
// USUÁRIO LOGADO PENDENTE
// ─────────────────────────────────────────────────────────────

// GET minha solicitação atual (status)
router.get(
  '/me',
  asyncHandler(async (req, res) => {
    const userId = req.auth!.sub;
    const row = await db('access_requests')
      .where({ user_id: userId })
      .orderBy('created_at', 'desc')
      .first();
    res.json(row ?? null);
  }),
);

// POST atualizar minha justificativa / perfil desejado
router.post(
  '/me',
  asyncHandler(async (req, res) => {
    const userId = req.auth!.sub;
    const schema = z.object({
      justification: z.string().max(2000).optional().nullable(),
      requestedRole: z.string().max(32).optional().nullable(),
    });
    const data = schema.parse(req.body);

    const existing = await db('access_requests')
      .where({ user_id: userId, status: 'pending' })
      .first();

    if (existing) {
      await db('access_requests')
        .where({ id: existing.id })
        .update({
          justification: data.justification ?? null,
          requested_role: data.requestedRole ?? null,
        });
      const updated = await db('access_requests').where({ id: existing.id }).first();
      return res.json(updated);
    }

    const [row] = await db('access_requests')
      .insert({
        user_id: userId,
        justification: data.justification ?? null,
        requested_role: data.requestedRole ?? null,
        status: 'pending',
      })
      .returning('*');
    res.status(201).json(row);
  }),
);

// ─────────────────────────────────────────────────────────────
// ADMIN — fila de pendências
// ─────────────────────────────────────────────────────────────

// GET listar (com filtro de status)
router.get(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const status = String(req.query.status ?? 'pending');
    const rows = await db('access_requests as ar')
      .leftJoin('users as u', 'u.id', 'ar.user_id')
      .where(status === 'all' ? {} : { 'ar.status': status })
      .orderBy('ar.created_at', 'desc')
      .select(
        'ar.id',
        'ar.status',
        'ar.justification',
        'ar.requested_role as requestedRole',
        'ar.reviewed_role as reviewedRole',
        'ar.review_notes as reviewNotes',
        'ar.reviewed_at as reviewedAt',
        'ar.created_at as createdAt',
        'ar.updated_at as updatedAt',
        'u.id as userId',
        'u.full_name as fullName',
        'u.email',
        'u.soulmv_user as soulmvUser',
        'u.auth_source as authSource',
        'u.last_login_at as lastLoginAt',
      );
    res.json(rows);
  }),
);

// POST aprovar (atribui o perfil escolhido)
router.post(
  '/:id/approve',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      role: z.enum(ALL_ROLES as [string, ...string[]]),
      notes: z.string().max(2000).optional().nullable(),
    });
    const data = schema.parse(req.body);

    const reqRow = await db('access_requests').where({ id: req.params.id }).first();
    if (!reqRow) throw new NotFoundError('Solicitação não encontrada');
    if (reqRow.status !== 'pending') {
      throw new BadRequestError('Esta solicitação já foi processada.');
    }

    await db.transaction(async (trx) => {
      await trx('user_roles')
        .insert({ user_id: reqRow.user_id, role: data.role })
        .onConflict(['user_id', 'role'])
        .ignore();
      await trx('access_requests')
        .where({ id: reqRow.id })
        .update({
          status: 'approved',
          reviewed_by: req.auth!.sub,
          reviewed_role: data.role,
          review_notes: data.notes ?? null,
          reviewed_at: trx.fn.now(),
        });
    });

    // Invalida todas as sessões do usuário aprovado para que ele
    // precise relogar e receber um JWT já com o perfil ativo.
    await tokenService.revokeAllForUser(reqRow.user_id);

    await auditService.log({
      req,
      tableName: 'access_requests',
      recordId: reqRow.id,
      action: 'UPDATE',
      fieldName: 'status',
      oldValue: 'pending',
      newValue: `approved (role=${data.role})`,
    });

    res.status(204).send();
  }),
);

// POST rejeitar
router.post(
  '/:id/reject',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const schema = z.object({ notes: z.string().max(2000).optional().nullable() });
    const data = schema.parse(req.body);

    const reqRow = await db('access_requests').where({ id: req.params.id }).first();
    if (!reqRow) throw new NotFoundError('Solicitação não encontrada');
    if (reqRow.status !== 'pending') {
      throw new BadRequestError('Esta solicitação já foi processada.');
    }

    await db('access_requests')
      .where({ id: reqRow.id })
      .update({
        status: 'rejected',
        reviewed_by: req.auth!.sub,
        review_notes: data.notes ?? null,
        reviewed_at: db.fn.now(),
      });

    await tokenService.revokeAllForUser(reqRow.user_id);

    await auditService.log({
      req,
      tableName: 'access_requests',
      recordId: reqRow.id,
      action: 'UPDATE',
      fieldName: 'status',
      oldValue: 'pending',
      newValue: 'rejected',
    });

    res.status(204).send();
  }),
);

export default router;
