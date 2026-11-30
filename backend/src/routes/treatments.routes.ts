import { Router } from 'express';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { requireRole } from '../middleware/authorize';
import { asyncHandler } from '../utils/async-handler';
import { auditService } from '../services/audit.service';
import {
  treatmentSchema,
  treatmentUpdateSchema,
  treatmentWithPatientSchema,
  treatmentListQuery,
  uuidSchema,
} from '../validators/schemas';
import { NotFoundError } from '../utils/errors';

const router = Router();
router.use(authenticate);

function emptyToNull<T>(v: T | '' | null | undefined): T | null {
  return v === '' || v === undefined ? null : (v as T | null);
}

const SORT_MAP: Record<string, string> = {
  nextTreatmentDate: 't.next_treatment_date',
  patientName: 'p.name',
  referenceYear: 't.reference_year',
  createdAt: 't.created_at',
};

// Listar com filtros e paginação
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = treatmentListQuery.parse(req.query);

    let base = db('treatments as t')
      .leftJoin('patients as p', 'p.id', 't.patient_id')
      .leftJoin('doctors as d', 'd.id', 't.doctor_id')
      .leftJoin('diagnoses as dx', 'dx.id', 't.diagnosis_id')
      .leftJoin('protocols as pr', 'pr.id', 't.protocol_id')
      .whereNull('t.deleted_at')
      .whereNull('p.deleted_at');

    if (q.search) {
      const s = `%${q.search.toLowerCase()}%`;
      base = base.andWhere((b) => {
        b.whereRaw('lower(p.name) LIKE ?', [s])
          .orWhereRaw('lower(coalesce(p.medical_record,\'\')) LIKE ?', [s])
          .orWhereRaw('lower(coalesce(p.soulmv_attendance,\'\')) LIKE ?', [s]);
      });
    }
    if (q.month) base = base.andWhere('t.reference_month', q.month);
    if (q.year) base = base.andWhere('t.reference_year', q.year);
    if (q.doctorId) base = base.andWhere('t.doctor_id', q.doctorId);
    if (q.diagnosisId) base = base.andWhere('t.diagnosis_id', q.diagnosisId);
    if (q.protocolId) base = base.andWhere('t.protocol_id', q.protocolId);
    if (q.status) base = base.andWhere('t.status', q.status);

    const totalRow = await base.clone().count<{ count: string }[]>('t.id as count').first();
    const total = Number(totalRow?.count ?? 0);

    const order = SORT_MAP[q.sortBy] ?? 't.reference_year';
    let qry = base
      .orderBy(order, q.sortOrder)
      .limit(q.pageSize)
      .offset((q.page - 1) * q.pageSize)
      .select(
        't.*',
        'p.name as patient_name',
        'p.birth_date as patient_birth_date',
        'p.medical_record as patient_medical_record',
        'p.soulmv_attendance as patient_soulmv_attendance',
        'd.name as doctor_name',
        'dx.name as diagnosis_name',
        'pr.name as protocol_name',
      );

    // Critério secundário para evitar inversão em mesmo ano/mês
    if (q.sortBy === 'referenceYear') {
      qry = qry.orderBy('t.reference_month', q.sortOrder);
    }

    const rows = await qry;

    res.json({
      total,
      page: q.page,
      pageSize: q.pageSize,
      data: rows.map((t) => ({
        id: t.id,
        patientId: t.patient_id,
        patient: {
          id: t.patient_id,
          name: t.patient_name,
          birthDate: t.patient_birth_date,
          medicalRecord: t.patient_medical_record,
          soulmvAttendance: t.patient_soulmv_attendance,
        },
        diagnosisId: t.diagnosis_id,
        diagnosisName: t.diagnosis_name,
        protocolId: t.protocol_id,
        protocolName: t.protocol_name,
        doctorId: t.doctor_id,
        doctorName: t.doctor_name,
        cycle: t.cycle,
        startDate: t.start_date,
        lastTreatmentDate: t.last_treatment_date,
        nextTreatmentDate: t.next_treatment_date,
        observation: t.observation,
        status: t.status,
        referenceMonth: t.reference_month,
        referenceYear: t.reference_year,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
      })),
    });
  }),
);

// Criar tratamento (com ou sem novo paciente)
router.post(
  '/',
  requireRole('admin', 'editor'),
  asyncHandler(async (req, res) => {
    const data = treatmentWithPatientSchema.parse(req.body);
    const userId = req.auth!.sub;

    const result = await db.transaction(async (trx) => {
      let patientId = data.patient.id;
      if (!patientId) {
        const [p] = await trx('patients')
          .insert({
            name: data.patient.name,
            birth_date: emptyToNull(data.patient.birthDate),
            soulmv_attendance: emptyToNull(data.patient.soulmvAttendance),
            medical_record: emptyToNull(data.patient.medicalRecord),
            created_by: userId,
            updated_by: userId,
          })
          .returning('id');
        patientId = p.id;
      } else {
        await trx('patients')
          .where({ id: patientId })
          .update({
            name: data.patient.name,
            birth_date: emptyToNull(data.patient.birthDate),
            soulmv_attendance: emptyToNull(data.patient.soulmvAttendance),
            medical_record: emptyToNull(data.patient.medicalRecord),
            updated_by: userId,
          });
      }

      const now = new Date();
      const [tr] = await trx('treatments')
        .insert({
          patient_id: patientId,
          diagnosis_id: data.treatment.diagnosisId ?? null,
          protocol_id: data.treatment.protocolId ?? null,
          doctor_id: data.treatment.doctorId ?? null,
          cycle: emptyToNull(data.treatment.cycle),
          start_date: emptyToNull(data.treatment.startDate),
          last_treatment_date: emptyToNull(data.treatment.lastTreatmentDate),
          next_treatment_date: emptyToNull(data.treatment.nextTreatmentDate),
          observation: emptyToNull(data.treatment.observation),
          status: data.treatment.status ?? 'inicio_tratamento',
          reference_month: data.treatment.referenceMonth ?? now.getMonth() + 1,
          reference_year: data.treatment.referenceYear ?? now.getFullYear(),
          created_by: userId,
          updated_by: userId,
        })
        .returning('*');
      return { patientId, treatment: tr };
    });

    await auditService.log({
      req,
      tableName: 'treatments',
      recordId: result.treatment.id,
      action: 'INSERT',
      newValue: { patientId: result.patientId, ...data.treatment },
    });

    res.status(201).json(result.treatment);
  }),
);

// Atualizar tratamento (e dados do paciente se enviados)
router.put(
  '/:id',
  requireRole('admin', 'editor'),
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const data = treatmentUpdateSchema.parse(req.body);
    const before = await db('treatments').where({ id }).whereNull('deleted_at').first();
    if (!before) throw new NotFoundError('Tratamento não encontrado');

    const updates: Record<string, unknown> = { updated_by: req.auth!.sub };
    if (data.patientId) updates.patient_id = data.patientId;
    if (data.diagnosisId !== undefined) updates.diagnosis_id = data.diagnosisId;
    if (data.protocolId !== undefined) updates.protocol_id = data.protocolId;
    if (data.doctorId !== undefined) updates.doctor_id = data.doctorId;
    if (data.cycle !== undefined) updates.cycle = emptyToNull(data.cycle);
    if (data.startDate !== undefined) updates.start_date = emptyToNull(data.startDate);
    if (data.lastTreatmentDate !== undefined) updates.last_treatment_date = emptyToNull(data.lastTreatmentDate);
    if (data.nextTreatmentDate !== undefined) updates.next_treatment_date = emptyToNull(data.nextTreatmentDate);
    if (data.observation !== undefined) updates.observation = emptyToNull(data.observation);
    if (data.status) updates.status = data.status;
    if (data.referenceMonth) updates.reference_month = data.referenceMonth;
    if (data.referenceYear) updates.reference_year = data.referenceYear;

    await db('treatments').where({ id }).update(updates);

    await auditService.logDiff({
      req,
      tableName: 'treatments',
      recordId: id,
      before: {
        status: before.status,
        cycle: before.cycle,
        startDate: before.start_date,
        lastTreatmentDate: before.last_treatment_date,
        nextTreatmentDate: before.next_treatment_date,
        observation: before.observation,
        diagnosisId: before.diagnosis_id,
        protocolId: before.protocol_id,
        doctorId: before.doctor_id,
      },
      after: data,
      keys: [
        'status',
        'cycle',
        'startDate',
        'lastTreatmentDate',
        'nextTreatmentDate',
        'observation',
        'diagnosisId',
        'protocolId',
        'doctorId',
      ],
    });

    res.status(204).send();
  }),
);

// Soft delete
router.delete(
  '/:id',
  requireRole('admin'),
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    await db('treatments').where({ id }).update({ deleted_at: db.fn.now() });
    await auditService.log({ req, tableName: 'treatments', recordId: id, action: 'DELETE' });
    res.status(204).send();
  }),
);

export default router;

// Validador exportado para reuso, evita warning de import não usado
export const _treatmentSchemaRef = treatmentSchema;
