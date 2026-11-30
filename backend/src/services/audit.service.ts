import { Request } from 'express';
import { db } from '../db/connection';
import { logger } from '../utils/logger';

export interface AuditInput {
  req?: Request;
  tableName: string;
  recordId?: string | null;
  action: 'INSERT' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'LOGOUT' | 'FAILED_LOGIN';
  fieldName?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
}

function pickIp(req?: Request): string | null {
  if (!req) return null;
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string' && xf.length > 0) return xf.split(',')[0].trim().slice(0, 60);
  return (req.ip ?? '').slice(0, 60) || null;
}

function safeStringify(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  try {
    return typeof v === 'string' ? v : JSON.stringify(v);
  } catch {
    return String(v);
  }
}

export const auditService = {
  async log(input: AuditInput): Promise<void> {
    try {
      await db('audit_logs').insert({
        table_name: input.tableName,
        record_id: input.recordId ?? null,
        action: input.action,
        field_name: input.fieldName ?? null,
        old_value: safeStringify(input.oldValue),
        new_value: safeStringify(input.newValue),
        user_id: input.req?.auth?.sub ?? null,
        user_name: input.req?.auth?.fullName ?? null,
        ip: pickIp(input.req),
      });
    } catch (err) {
      // Auditoria nunca quebra a operação principal.
      logger.error('Falha ao registrar auditoria', { msg: (err as Error).message });
    }
  },

  /** Compara dois objetos e gera um log por campo alterado. */
  async logDiff(params: {
    req: Request;
    tableName: string;
    recordId: string;
    before: Record<string, unknown>;
    after: Record<string, unknown>;
    keys: string[];
  }): Promise<void> {
    const { req, tableName, recordId, before, after, keys } = params;
    const promises: Promise<void>[] = [];
    for (const k of keys) {
      const o = before[k];
      const n = after[k];
      if (safeStringify(o) !== safeStringify(n)) {
        promises.push(
          this.log({
            req,
            tableName,
            recordId,
            action: 'UPDATE',
            fieldName: k,
            oldValue: o,
            newValue: n,
          }),
        );
      }
    }
    await Promise.all(promises);
  },
};
