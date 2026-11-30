import jwt, { SignOptions } from 'jsonwebtoken';
import crypto from 'crypto';
import { env } from '../config/env';
import { db } from '../db/connection';
import { UnauthorizedError } from '../utils/errors';
import type { AuthUserPayload, AppRole } from '../types';

interface RefreshTokenRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseDurationToMs(input: string): number {
  const m = /^(\d+)\s*([smhd])$/.exec(input.trim());
  if (!m) return 7 * 24 * 60 * 60 * 1000; // fallback 7d
  const n = Number(m[1]);
  const unit = m[2];
  const mult = unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
  return n * mult;
}

export const tokenService = {
  signAccess(payload: AuthUserPayload): string {
    return jwt.sign(payload, env.jwt.secret, { expiresIn: env.jwt.expiresIn } as SignOptions);
  },

  verifyAccess(token: string): AuthUserPayload {
    try {
      return jwt.verify(token, env.jwt.secret) as AuthUserPayload;
    } catch {
      throw new UnauthorizedError('Token inválido ou expirado');
    }
  },

  async issueRefresh(
    userId: string,
    meta: { userAgent?: string; ip?: string } = {},
  ): Promise<{ token: string; expiresAt: Date }> {
    const raw = crypto.randomBytes(48).toString('hex');
    const expiresAt = new Date(Date.now() + parseDurationToMs(env.jwt.refreshExpiresIn));

    await db('refresh_tokens').insert({
      user_id: userId,
      token_hash: hashToken(raw),
      user_agent: meta.userAgent?.slice(0, 250) ?? null,
      ip: meta.ip?.slice(0, 60) ?? null,
      expires_at: expiresAt,
    });

    return { token: raw, expiresAt };
  },

  async rotateRefresh(rawToken: string): Promise<{ userId: string; newRefresh: { token: string; expiresAt: Date } }> {
    const row = (await db('refresh_tokens')
      .where({ token_hash: hashToken(rawToken) })
      .first()) as RefreshTokenRow | undefined;
    if (!row) throw new UnauthorizedError('Refresh token inválido');
    if (row.revoked_at) throw new UnauthorizedError('Refresh token revogado');
    if (new Date(row.expires_at) < new Date()) throw new UnauthorizedError('Refresh token expirado');

    await db('refresh_tokens').where({ id: row.id }).update({ revoked_at: db.fn.now() });

    const newRefresh = await this.issueRefresh(row.user_id);
    return { userId: row.user_id, newRefresh };
  },

  async revokeRefresh(rawToken: string): Promise<void> {
    await db('refresh_tokens').where({ token_hash: hashToken(rawToken) }).update({ revoked_at: db.fn.now() });
  },

  async revokeAllForUser(userId: string): Promise<void> {
    await db('refresh_tokens').where({ user_id: userId }).whereNull('revoked_at').update({ revoked_at: db.fn.now() });
  },

  async loadUserForToken(userId: string): Promise<AuthUserPayload | null> {
    const user = await db('users').where({ id: userId }).whereNull('deleted_at').first();
    if (!user || !user.active) return null;
    const roles = (await db('user_roles').where({ user_id: userId }).select('role')).map((r) => r.role as AppRole);
    return {
      sub: user.id,
      email: user.email,
      fullName: user.full_name,
      roles,
      pending: roles.length === 0,
    };
  },
};
