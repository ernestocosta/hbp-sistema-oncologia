/**
 * SoulMVAuthService
 * -----------------
 * Camada de autenticação isolada e plugável.
 *
 *   AUTH_PROVIDER=local   -> bcrypt local (homologação)
 *   AUTH_PROVIDER=soulmv  -> Oracle DBAMV via CRIPTO_DESCRIPTO (produção)
 *
 * Em modo SoulMV:
 *  - Valida usuário/senha no Oracle igual ao sistema da farmácia
 *  - Espelha o usuário na tabela local `users`
 *  - Se for o primeiro login e não houver perfil atribuído, o usuário
 *    entra no sistema com papel virtual "pendente" e cai em uma tela
 *    de boas-vindas explicando que precisa de liberação do admin.
 *  - Se o admin tiver excluído o usuário, ao logar de novo ele é
 *    reativado e cai como pendente — exigindo nova aprovação.
 *  - O admin vê uma fila de solicitações em /api/access-requests
 */
import bcrypt from 'bcryptjs';
import { db } from '../db/connection';
import { env } from '../config/env';
import { UnauthorizedError } from '../utils/errors';
import { logger } from '../utils/logger';
import { validarUsuarioMV } from './oracle-mv.service';
import type { AppRole, UserRecord } from '../types';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  roles: AppRole[];
  source: 'local' | 'soulmv';
  pending: boolean;
}

export interface AuthAdapter {
  readonly name: 'local' | 'soulmv';
  authenticate(identifier: string, password: string): Promise<AuthenticatedUser>;
}

// =========================================================
// Helper: garante espelho local + abre solicitação se preciso
// =========================================================
async function ensureLocalUserAndRequest(params: {
  email: string;
  fullName: string;
  soulmvUser?: string | null;
  authSource: 'local' | 'soulmv';
}): Promise<{ id: string; roles: AppRole[]; pending: boolean }> {
  const email = params.email.toLowerCase().trim();

  // Busca por soulmv_user (mais estável) OU email — INCLUINDO soft-deletados.
  // Se o admin "apagou" o usuário, precisamos reativá-lo no próximo login.
  let user = (await db('users')
    .where(function () {
      if (params.soulmvUser) {
        this.where({ soulmv_user: params.soulmvUser });
      }
      this.orWhere({ email });
    })
    .first()) as UserRecord | undefined;

  const wasDeleted = !!(user && user.deleted_at);
  const wasInactive = !!(user && !user.active);

  if (!user) {
    // Primeiro acesso de verdade — cria registro novo
    const [created] = await db('users')
      .insert({
        email,
        full_name: params.fullName,
        soulmv_user: params.soulmvUser ?? null,
        auth_source: params.authSource,
        password_hash: null,
        active: true,
      })
      .returning('*');
    user = created as UserRecord;
    logger.info(`[Auth] Novo usuário SoulMV espelhado: ${params.soulmvUser ?? email}`);
  } else if (wasDeleted || wasInactive) {
    // Usuário foi excluído ou desativado pelo admin. Como o SoulMV ainda
    // valida a senha, o reativamos e revogamos os papéis antigos —
    // forçando-o a passar por nova aprovação do admin.
    await db.transaction(async (trx) => {
      await trx('users')
        .where({ id: user!.id })
        .update({
          email,
          full_name: params.fullName,
          soulmv_user: params.soulmvUser ?? user!.soulmv_user,
          auth_source: params.authSource,
          active: true,
          deleted_at: null,
          last_login_at: trx.fn.now(),
        });
      // Remove papéis antigos — usuário começa do zero
      await trx('user_roles').where({ user_id: user!.id }).del();
      // Fecha solicitações antigas penduradas
      await trx('access_requests')
        .where({ user_id: user!.id, status: 'pending' })
        .update({
          status: 'rejected',
          review_notes: 'Usuário foi excluído. Nova solicitação será aberta no próximo login.',
          reviewed_at: trx.fn.now(),
        });
    });
    logger.info(
      `[Auth] Usuário reativado após exclusão: ${params.soulmvUser ?? email}`,
    );
  } else {
    // Login normal de usuário ativo — só atualiza dados de espelho
    await db('users')
      .where({ id: user.id })
      .update({
        full_name: params.fullName,
        soulmv_user: params.soulmvUser ?? user.soulmv_user,
        auth_source: params.authSource,
        last_login_at: db.fn.now(),
      });
  }

  // Recarrega o usuário com o estado mais recente
  user = (await db('users').where({ id: user.id }).first()) as UserRecord;

  const roles = (await db('user_roles').where({ user_id: user.id }).select('role')).map(
    (r) => r.role as AppRole,
  );

  const pending = roles.length === 0;
  if (pending) {
    const existing = await db('access_requests')
      .where({ user_id: user.id, status: 'pending' })
      .first();
    if (!existing) {
      await db('access_requests').insert({
        user_id: user.id,
        status: 'pending',
      });
      logger.info(`[Auth] Solicitação de acesso aberta para ${params.soulmvUser ?? email}`);
    }
  }

  return { id: user.id, roles, pending };
}

// =========================================================
// Adapter LOCAL
// =========================================================
class LocalAuthAdapter implements AuthAdapter {
  readonly name = 'local' as const;

  async authenticate(identifier: string, password: string): Promise<AuthenticatedUser> {
    const email = identifier.toLowerCase().trim();
    const user = (await db('users')
      .where({ email })
      .whereNull('deleted_at')
      .first()) as UserRecord | undefined;

    if (!user) throw new UnauthorizedError('Usuário ou senha inválidos');
    if (!user.active) throw new UnauthorizedError('Usuário inativo. Contate o administrador.');
    if (!user.password_hash) throw new UnauthorizedError('Este usuário utiliza autenticação externa.');

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) throw new UnauthorizedError('Usuário ou senha inválidos');

    const roles = (await db('user_roles').where({ user_id: user.id }).select('role')).map(
      (r) => r.role as AppRole,
    );

    await db('users').where({ id: user.id }).update({ last_login_at: db.fn.now() });

    return {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      roles,
      source: 'local',
      pending: roles.length === 0,
    };
  }
}

// =========================================================
// Adapter SoulMV (Oracle DBAMV)
// =========================================================
class SoulMVAuthAdapter implements AuthAdapter {
  readonly name = 'soulmv' as const;

  async authenticate(identifier: string, password: string): Promise<AuthenticatedUser> {
    const cdUsuario = String(identifier).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
    if (!cdUsuario || cdUsuario.length > 30) {
      throw new UnauthorizedError('Usuário ou senha inválidos');
    }

    let mv: { cd_usuario: string; nome: string; email: string | null } | null = null;
    try {
      mv = await validarUsuarioMV(cdUsuario, String(password));
    } catch (err) {
      logger.error('[SoulMV] Erro de comunicação com Oracle', { msg: (err as Error).message });
      throw new UnauthorizedError('Falha na autenticação SoulMV. Verifique conexão com o MV.');
    }

    if (!mv) throw new UnauthorizedError('Usuário ou senha inválidos');

    const email = (mv.email ?? `${mv.cd_usuario.toLowerCase()}@soulmv.local`).toLowerCase().trim();

    const mirror = await ensureLocalUserAndRequest({
      email,
      fullName: mv.nome || mv.cd_usuario,
      soulmvUser: mv.cd_usuario,
      authSource: 'soulmv',
    });

    return {
      id: mirror.id,
      email,
      fullName: mv.nome || mv.cd_usuario,
      roles: mirror.roles,
      source: 'soulmv',
      pending: mirror.pending,
    };
  }
}

// =========================================================
// Serviço público
// =========================================================
class SoulMVAuthService {
  private adapter: AuthAdapter;

  constructor() {
    this.adapter = env.auth.provider === 'soulmv' ? new SoulMVAuthAdapter() : new LocalAuthAdapter();
    logger.info(`SoulMVAuthService inicializado com provider: ${this.adapter.name}`);
  }

  get providerName(): 'local' | 'soulmv' {
    return this.adapter.name;
  }

  authenticate(identifier: string, password: string): Promise<AuthenticatedUser> {
    return this.adapter.authenticate(identifier, password);
  }
}

export const authService = new SoulMVAuthService();