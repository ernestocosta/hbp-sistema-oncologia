import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { requireAdmin } from '../middleware/authorize';
import { asyncHandler } from '../utils/async-handler';

const router = Router();
router.use(authenticate, requireAdmin);

const querySchema = z.object({
  tableName: z.string().optional(),
  recordId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  action: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(100),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = querySchema.parse(req.query);
    let qry = db('audit_logs');
    if (q.tableName) qry = qry.andWhere('table_name', q.tableName);
    if (q.recordId) qry = qry.andWhere('record_id', q.recordId);
    if (q.userId) qry = qry.andWhere('user_id', q.userId);
    if (q.action) qry = qry.andWhere('action', q.action);
    if (q.from) qry = qry.andWhere('created_at', '>=', q.from);
    if (q.to) qry = qry.andWhere('created_at', '<=', q.to);

    const totalRow = await qry.clone().count<{ count: string }[]>('id as count').first();
    const total = Number(totalRow?.count ?? 0);

    const rows = await qry
      .orderBy('created_at', 'desc')
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize);

    res.json({ total, page: q.page, pageSize: q.pageSize, data: rows });
  }),
);

export default router;
