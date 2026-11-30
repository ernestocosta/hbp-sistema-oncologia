import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { db } from '../db/connection';
import { authService } from '../services/soulmv-auth.service';
import { tokenService } from '../services/token.service';
import { auditService } from '../services/audit.service';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';
import {
  loginSchema,
  refreshSchema,
  changePasswordSchema,
  requestPasswordResetSchema,
  performPasswordResetSchema,
} from '../validators/schemas';
import { BadRequestError, UnauthorizedError, NotFoundError } from '../utils/errors';

const router = Router();

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const { identifier, password } = loginSchema.parse(req.body);
    try {
      const user = await authService.authenticate(identifier, password);
      const access = tokenService.signAccess({
        sub: user.id,
        email: user.email,
        fullName: user.fullName,
        roles: user.roles,
        pending: user.pending,
      });
      const refresh = await tokenService.issueRefresh(user.id, {
        userAgent: req.headers['user-agent'],
        ip: req.ip,
      });

      await auditService.log({ req, tableName: 'users', recordId: user.id, action: 'LOGIN' });

      res.json({
        accessToken: access,
        refreshToken: refresh.token,
        refreshExpiresAt: refresh.expiresAt,
        user: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          roles: user.roles,
          source: user.source,
          pending: user.pending,
        },
        authProvider: authService.providerName,
      });
    } catch (err) {
      await auditService.log({
        req,
        tableName: 'users',
        action: 'FAILED_LOGIN',
        newValue: { identifier },
      });
      throw err;
    }
  }),
);

router.post(
  '/refresh',
  asyncHandler(async (req, res) => {
    const { refreshToken } = refreshSchema.parse(req.body);
    const { userId, newRefresh } = await tokenService.rotateRefresh(refreshToken);
    const payload = await tokenService.loadUserForToken(userId);
    if (!payload) throw new UnauthorizedError('Usuário inativo ou inexistente');
    const access = tokenService.signAccess(payload);
    res.json({
      accessToken: access,
      refreshToken: newRefresh.token,
      refreshExpiresAt: newRefresh.expiresAt,
      user: { id: payload.sub, email: payload.email, fullName: payload.fullName, roles: payload.roles },
    });
  }),
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const { refreshToken } = (req.body ?? {}) as { refreshToken?: string };
    if (refreshToken) await tokenService.revokeRefresh(refreshToken);
    if (req.auth) await auditService.log({ req, tableName: 'users', recordId: req.auth.sub, action: 'LOGOUT' });
    res.status(204).send();
  }),
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const payload = await tokenService.loadUserForToken(req.auth!.sub);
    if (!payload) throw new UnauthorizedError('Sessão inválida');
    res.json({
      id: payload.sub,
      email: payload.email,
      fullName: payload.fullName,
      roles: payload.roles,
      pending: payload.pending,
      authProvider: authService.providerName,
    });
  }),
);

router.post(
  '/change-password',
  authenticate,
  asyncHandler(async (req, res) => {
    if (authService.providerName !== 'local') {
      throw new BadRequestError('Troca de senha indisponível para autenticação externa (SoulMV).');
    }
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
    const user = await db('users').where({ id: req.auth!.sub }).first();
    if (!user || !user.password_hash) throw new UnauthorizedError('Usuário inválido');
    const ok = await bcrypt.compare(currentPassword, user.password_hash);
    if (!ok) throw new UnauthorizedError('Senha atual incorreta');
    const hash = await bcrypt.hash(newPassword, 12);
    await db('users').where({ id: user.id }).update({ password_hash: hash });
    await tokenService.revokeAllForUser(user.id);
    await auditService.log({
      req,
      tableName: 'users',
      recordId: user.id,
      action: 'UPDATE',
      fieldName: 'password_hash',
      newValue: '***',
    });
    res.status(204).send();
  }),
);

router.post(
  '/forgot-password',
  asyncHandler(async (req, res) => {
    if (authService.providerName !== 'local') {
      return res.status(204).send();
    }
    const { email } = requestPasswordResetSchema.parse(req.body);
    const user = await db('users').where({ email: email.toLowerCase().trim() }).whereNull('deleted_at').first();
    // Resposta neutra (não revelar existência)
    if (!user || !user.active) return res.status(204).send();

    const raw = crypto.randomBytes(32).toString('hex');
    const hash = crypto.createHash('sha256').update(raw).digest('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1h
    await db('password_resets').insert({ user_id: user.id, token_hash: hash, expires_at: expiresAt });

    // Em ambiente hospitalar interno, exibimos o token na resposta para
    // o administrador entregar manualmente. (Em produção real, integrar SMTP.)
    res.json({ resetToken: raw, expiresAt, message: 'Token gerado. Entregue ao usuário com segurança.' });
  }),
);

router.post(
  '/reset-password',
  asyncHandler(async (req, res) => {
    const { token, newPassword } = performPasswordResetSchema.parse(req.body);
    const hash = crypto.createHash('sha256').update(token).digest('hex');
    const row = await db('password_resets').where({ token_hash: hash }).first();
    if (!row) throw new BadRequestError('Token de recuperação inválido');
    if (row.used_at) throw new BadRequestError('Token já utilizado');
    if (new Date(row.expires_at) < new Date()) throw new BadRequestError('Token expirado');

    const newHash = await bcrypt.hash(newPassword, 12);
    await db.transaction(async (trx) => {
      await trx('users').where({ id: row.user_id }).update({ password_hash: newHash });
      await trx('password_resets').where({ id: row.id }).update({ used_at: trx.fn.now() });
    });
    await tokenService.revokeAllForUser(row.user_id);
    res.status(204).send();
  }),
);

export default router;

// Expor função utilitária para o middleware authenticate opcional do logout
export const __forNotFound = () => {
  // marcador para evitar import circular
  if (false) throw new NotFoundError();
};
