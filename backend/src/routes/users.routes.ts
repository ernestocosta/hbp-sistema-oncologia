import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { requireAdmin } from '../middleware/authorize';
import { asyncHandler } from '../utils/async-handler';
import { auditService } from '../services/audit.service';
import { createUserSchema, updateUserSchema, uuidSchema } from '../validators/schemas';
import { NotFoundError, BadRequestError } from '../utils/errors';
import { ALL_ROLES, type AppRole } from '../types';

const router = Router();
router.use(authenticate);

// Listar
router.get(
  '/',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const users = await db('users')
      .whereNull('deleted_at')
      .select('id', 'email', 'full_name as fullName', 'active', 'auth_source as authSource', 'last_login_at as lastLoginAt', 'created_at as createdAt')
      .orderBy('full_name');

    const userIds = users.map((u) => u.id);
    const rolesRows = userIds.length
      ? await db('user_roles').whereIn('user_id', userIds).select('user_id', 'role')
      : [];
    const rolesByUser = new Map<string, AppRole[]>();
    for (const r of rolesRows) {
      const list = rolesByUser.get(r.user_id) ?? [];
      list.push(r.role as AppRole);
      rolesByUser.set(r.user_id, list);
    }
    res.json(users.map((u) => ({ ...u, roles: rolesByUser.get(u.id) ?? [] })));
  }),
);

// Listar papéis disponíveis
router.get('/roles/catalog', requireAdmin, (_req, res) => {
  res.json(ALL_ROLES);
});

// Criar
router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const data = createUserSchema.parse(req.body);
    const email = data.email.toLowerCase().trim();
    const existing = await db('users').where({ email }).whereNull('deleted_at').first();
    if (existing) throw new BadRequestError('Já existe um usuário com este e-mail.');

    const hash = await bcrypt.hash(data.password, 12);
    const created = await db.transaction(async (trx) => {
      const [u] = await trx('users')
        .insert({
          email,
          full_name: data.fullName,
          password_hash: hash,
          auth_source: 'local',
          active: data.active ?? true,
        })
        .returning(['id', 'email', 'full_name', 'active']);
      await trx('user_roles').insert(data.roles.map((role) => ({ user_id: u.id, role })));
      return u;
    });

    await auditService.log({
      req,
      tableName: 'users',
      recordId: created.id,
      action: 'INSERT',
      newValue: { email, fullName: data.fullName, roles: data.roles },
    });

    res.status(201).json({
      id: created.id,
      email: created.email,
      fullName: created.full_name,
      active: created.active,
      roles: data.roles,
    });
  }),
);

// Atualizar
router.put(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const data = updateUserSchema.parse(req.body);
    const before = await db('users').where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError('Usuário não encontrado');

    const updates: Record<string, unknown> = {};
    if (data.fullName !== undefined) updates.full_name = data.fullName;
    if (data.active !== undefined) updates.active = data.active;
    if (data.password) updates.password_hash = await bcrypt.hash(data.password, 12);

    await db.transaction(async (trx) => {
      if (Object.keys(updates).length) {
        await trx('users').where({ id }).update(updates);
      }
      if (data.roles) {
        await trx('user_roles').where({ user_id: id }).del();
        await trx('user_roles').insert(data.roles.map((role) => ({ user_id: id, role })));
      }
    });

    await auditService.logDiff({
      req,
      tableName: 'users',
      recordId: id,
      before: { fullName: before.full_name, active: before.active },
      after: { fullName: data.fullName ?? before.full_name, active: data.active ?? before.active },
      keys: ['fullName', 'active'],
    });
    if (data.roles) {
      await auditService.log({
        req,
        tableName: 'users',
        recordId: id,
        action: 'UPDATE',
        fieldName: 'roles',
        newValue: data.roles,
      });
    }
    res.status(204).send();
  }),
);

// Soft delete
router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    if (id === req.auth!.sub) throw new BadRequestError('Você não pode excluir o próprio usuário.');
    const before = await db('users').where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError('Usuário não encontrado');
    await db('users').where({ id }).update({ deleted_at: db.fn.now(), active: false });
    await auditService.log({ req, tableName: 'users', recordId: id, action: 'DELETE', oldValue: before.email });
    res.status(204).send();
  }),
);

export default router;
