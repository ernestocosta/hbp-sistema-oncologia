import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';
import { SPECIALTY_VALUES, STATUS_VALUES, csvList } from '../validators/schemas';

const router = Router();
router.use(authenticate);

// Filtros aceitam um valor (legado: doctorId=...) ou vários
// (doctorIds=a,b,c). Os dois formatos são somados.
const reportQuery = z.object({
  type: z
    .enum(['ativos', 'atrasados', 'obitos', 'proximos', 'realizados', 'todos'])
    .default('ativos'),
  month: z.coerce.number().int().min(1).max(12).optional(),
  year: z.coerce.number().int().optional(),
  doctorId: z.string().uuid().optional(),
  protocolId: z.string().uuid().optional(),
  diagnosisId: z.string().uuid().optional(),
  doctorIds: csvList(z.string().uuid()),
  protocolIds: csvList(z.string().uuid()),
  diagnosisIds: csvList(z.string().uuid()),
  statuses: csvList(z.enum(STATUS_VALUES)),
  specialty: z.enum(SPECIALTY_VALUES).optional(),
});

function merge(single?: string, many?: string[]): string[] {
  const set = new Set<string>(many ?? []);
  if (single) set.add(single);
  return Array.from(set);
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = reportQuery.parse(req.query);
    let qry = db('treatments as t')
      .leftJoin('patients as p', 'p.id', 't.patient_id')
      .leftJoin('doctors as d', 'd.id', 't.doctor_id')
      .leftJoin('protocols as pr', 'pr.id', 't.protocol_id')
      .leftJoin('diagnoses as dx', 'dx.id', 't.diagnosis_id')
      .whereNull('t.deleted_at')
      .whereNull('p.deleted_at');

    if (q.month) qry = qry.andWhere('t.reference_month', q.month);
    if (q.year) qry = qry.andWhere('t.reference_year', q.year);

    const doctorIds = merge(q.doctorId, q.doctorIds);
    const protocolIds = merge(q.protocolId, q.protocolIds);
    const diagnosisIds = merge(q.diagnosisId, q.diagnosisIds);
    if (doctorIds.length > 0) qry = qry.whereIn('t.doctor_id', doctorIds);
    if (protocolIds.length > 0) qry = qry.whereIn('t.protocol_id', protocolIds);
    if (diagnosisIds.length > 0) qry = qry.whereIn('t.diagnosis_id', diagnosisIds);
    if (q.statuses && q.statuses.length > 0) qry = qry.whereIn('t.status', q.statuses);
    if (q.specialty) qry = qry.whereRaw("COALESCE(dx.specialty, 'oncologia') = ?", [q.specialty]);

    const today = new Date().toISOString().slice(0, 10);
    if (q.type === 'ativos') {
      qry = qry.whereIn('t.status', ['inicio_tratamento', 'continuacao_tratamento', 'aguardando_retorno']);
    } else if (q.type === 'atrasados') {
      qry = qry.where(function () {
        this.where('t.status', 'atrasado').orWhere(function () {
          this.whereNotNull('t.next_treatment_date')
            .andWhere('t.next_treatment_date', '<', today)
            .andWhereNot('t.status', 'obito')
            .andWhereNot('t.status', 'tratamento_finalizado');
        });
      });
    } else if (q.type === 'obitos') {
      qry = qry.where('t.status', 'obito');
    } else if (q.type === 'proximos') {
      qry = qry.whereNotNull('t.next_treatment_date').andWhere('t.next_treatment_date', '>=', today);
    } else if (q.type === 'realizados') {
      qry = qry.whereNotNull('t.last_treatment_date');
    }

    const rows = await qry
      .orderBy([
        { column: 't.reference_year', order: 'desc' },
        { column: 't.reference_month', order: 'desc' },
        { column: 'p.name', order: 'asc' },
      ])
      .select(
        't.id',
        't.patient_id',
        't.status',
        't.cycle',
        't.start_date',
        't.last_treatment_date',
        't.next_treatment_date',
        't.reference_month',
        't.reference_year',
        't.observation',
        'p.name as patient_name',
        'p.medical_record',
        'p.soulmv_attendance',
        'd.name as doctor_name',
        'pr.name as protocol_name',
        'dx.name as diagnosis_name',
        db.raw("COALESCE(dx.specialty, 'oncologia') AS diagnosis_specialty"),
        // Mesmo critério de agrupamento da tela de Pacientes: prontuário;
        // sem prontuário, o próprio cadastro.
        db.raw("COALESCE(NULLIF(TRIM(p.medical_record), ''), 'PID:' || p.id::text) AS patient_key"),
      );

    res.json({
      total: rows.length,
      filters: q,
      data: rows.map((r) => ({
        id: r.id,
        patientId: r.patient_id,
        patientKey: r.patient_key,
        patientName: r.patient_name,
        medicalRecord: r.medical_record,
        soulmvAttendance: r.soulmv_attendance,
        diagnosisName: r.diagnosis_name,
        diagnosisSpecialty: r.diagnosis_specialty,
        protocolName: r.protocol_name,
        doctorName: r.doctor_name,
        cycle: r.cycle,
        startDate: r.start_date,
        lastTreatmentDate: r.last_treatment_date,
        nextTreatmentDate: r.next_treatment_date,
        observation: r.observation,
        status: r.status,
        referenceMonth: r.reference_month,
        referenceYear: r.reference_year,
      })),
    });
  }),
);

export default router;
