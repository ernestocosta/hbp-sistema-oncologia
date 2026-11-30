import { Router } from 'express';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';
import { z } from 'zod';

const router = Router();
router.use(authenticate);

const querySchema = z.object({
  doctorId: z.string().uuid().optional(),
  protocolId: z.string().uuid().optional(),
  status: z.string().optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = querySchema.parse(req.query);
    let qry = db('treatments as t')
      .leftJoin('patients as p', 'p.id', 't.patient_id')
      .leftJoin('doctors as d', 'd.id', 't.doctor_id')
      .leftJoin('protocols as pr', 'pr.id', 't.protocol_id')
      .whereNull('t.deleted_at')
      .whereNull('p.deleted_at')
      .whereNotNull('t.next_treatment_date');

    if (q.doctorId) qry = qry.andWhere('t.doctor_id', q.doctorId);
    if (q.protocolId) qry = qry.andWhere('t.protocol_id', q.protocolId);
    if (q.status) qry = qry.andWhere('t.status', q.status);
    if (q.from) qry = qry.andWhere('t.next_treatment_date', '>=', q.from);
    if (q.to) qry = qry.andWhere('t.next_treatment_date', '<=', q.to);

    const rows = await qry
      .orderBy('t.next_treatment_date', 'asc')
      .select(
        't.id',
        't.patient_id',
        't.cycle',
        't.status',
        't.next_treatment_date',
        't.last_treatment_date',
        'p.name as patient_name',
        'd.name as doctor_name',
        'pr.name as protocol_name',
      );

    res.json(
      rows.map((r) => ({
        id: r.id,
        patientId: r.patient_id,
        patientName: r.patient_name,
        cycle: r.cycle,
        status: r.status,
        nextTreatmentDate: r.next_treatment_date,
        lastTreatmentDate: r.last_treatment_date,
        doctorName: r.doctor_name,
        protocolName: r.protocol_name,
      })),
    );
  }),
);

export default router;
