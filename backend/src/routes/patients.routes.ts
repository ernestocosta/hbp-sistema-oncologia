import { Router } from 'express';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { requireRole } from '../middleware/authorize';
import { asyncHandler } from '../utils/async-handler';
import { auditService } from '../services/audit.service';
import { buscarAtendimentoMV } from '../services/oracle-mv.service';
import { patientListQuery, patientSchema, uuidSchema } from '../validators/schemas';
import { NotFoundError } from '../utils/errors';

const router = Router();

router.use(authenticate);

function emptyToNull<T>(v: T | '' | null | undefined): T | null {
  return v === '' || v === undefined ? null : (v as T | null);
}

// ---- Colunas de contato (telefone / plano de saude) ----
// Essas colunas foram adicionadas direto no banco de producao, fora do
// fluxo normal de migration (ver comentario em
// db/migrations/20260813000000_patient_contact_fields.ts). Confirmamos a
// existencia delas em runtime pra nunca quebrar esta rota se o nome real
// de alguma coluna em producao for diferente do que assumimos aqui
// (phone / health_plan) - nesse caso o campo correspondente volta null
// em vez de derrubar a rota inteira.
let contactColumnsCache: { phone: boolean; healthPlan: boolean } | null = null;
async function getContactColumns() {
  if (contactColumnsCache) return contactColumnsCache;
  const [phone, healthPlan] = await Promise.all([
    db.schema.hasColumn('patients', 'phone'),
    db.schema.hasColumn('patients', 'health_plan'),
  ]);
  contactColumnsCache = { phone, healthPlan };
  return contactColumnsCache;
}

/**
 * Busca atendimento SoulMV
 */
router.get(
  '/attendance/:nr',
  asyncHandler(async (req, res) => {
    const nr = String(req.params.nr).trim().replace(/\D/g, '');

    if (!nr || nr.length > 20) {
      return res.status(400).json({
        message: 'Número de atendimento inválido.',
      });
    }

    const dados = await buscarAtendimentoMV(nr);

    if (!dados) {
      return res.status(404).json({
        message: 'Atendimento não encontrado no SoulMV.',
      });
    }

    return res.json(dados);
  }),
);

// Listar agrupado por paciente (usa o prontuário como chave de
// agrupamento). Cada protocolo/ciclo do paciente é um registro na tabela
// `treatments`; antes esta rota devolvia 1 linha por `treatment`, o que
// fazia o mesmo paciente aparecer várias vezes na tela. Além disso,
// cadastros de paciente duplicados (mesmo prontuário, ids diferentes,
// por reentrada manual/SoulMV) agora são unificados numa única linha.
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = patientListQuery.parse(req.query);
    const cols = await getContactColumns();

    const phoneSelect = cols.phone ? 'canon.phone' : 'NULL::varchar';
    const healthPlanSelect = cols.healthPlan ? 'canon.health_plan' : 'NULL::varchar';

    const cte = `
      WITH pat AS (
        SELECT *,
          COALESCE(NULLIF(TRIM(medical_record), ''), 'PID:' || id::text) AS group_key
        FROM patients
        WHERE deleted_at IS NULL
      ),
      ranked AS (
        SELECT pat.*,
          ROW_NUMBER() OVER (PARTITION BY group_key ORDER BY updated_at DESC, created_at DESC) AS rn
        FROM pat
      ),
      canon AS (
        SELECT * FROM ranked WHERE rn = 1
      ),
      group_members AS (
        SELECT group_key, id AS patient_id FROM pat
      ),
      tstats AS (
        SELECT
          gm.group_key,
          COUNT(DISTINCT t.protocol_id) FILTER (WHERE t.protocol_id IS NOT NULL) AS protocols_count,
          COUNT(t.id) AS treatments_count,
          MAX(t.updated_at) AS last_treatment_update
        FROM group_members gm
        JOIN treatments t ON t.patient_id = gm.patient_id AND t.deleted_at IS NULL
        GROUP BY gm.group_key
      ),
      latest AS (
        SELECT DISTINCT ON (gm.group_key)
          gm.group_key,
          t.status,
          t.next_treatment_date,
          dx.name AS diagnosis_name,
      COALESCE(dx.specialty, 'oncologia') AS diagnosis_specialty,
          pr.name AS protocol_name,
          d.name AS doctor_name
        FROM group_members gm
        JOIN treatments t ON t.patient_id = gm.patient_id AND t.deleted_at IS NULL
        LEFT JOIN doctors d ON d.id = t.doctor_id
        LEFT JOIN diagnoses dx ON dx.id = t.diagnosis_id
        LEFT JOIN protocols pr ON pr.id = t.protocol_id
        ORDER BY gm.group_key, t.reference_year DESC, t.reference_month DESC, t.updated_at DESC
      ),
      dupcount AS (
        SELECT group_key, COUNT(*) AS records_count
        FROM pat
        GROUP BY group_key
      )
    `;

    // Filtros de texto (nome/prontuário/soulmv) - vale se QUALQUER cadastro
    // duplicado do grupo bater com a busca.
    // any[] (não unknown[]) porque o Knex tipa `raw(sql, bindings)` esperando
    // RawBinding[] | ValueDict; um array unknown[] não é atribuível a isso
    // mesmo contendo só strings/números/uuids em runtime (TS2769 no build).
    const searchParams: any[] = [];
    let searchFilter = '';
    if (q.search) {
      const s = `%${q.search.toLowerCase()}%`;
      searchFilter = `
        AND EXISTS (
          SELECT 1 FROM pat p2
          WHERE p2.group_key = canon.group_key
          AND (
            lower(p2.name) LIKE ? OR
            lower(coalesce(p2.medical_record,'')) LIKE ? OR
            lower(coalesce(p2.soulmv_attendance,'')) LIKE ?
          )
        )
      `;
      searchParams.push(s, s, s);
    }

    // Filtros a nível de tratamento (mês/ano/médico/diagnóstico/protocolo/
    // status) - o grupo entra no resultado se tiver PELO MENOS UM
    // tratamento que bate com TODOS os filtros ativos ao mesmo tempo.
    const treatmentConds: string[] = [];
    const treatmentParams: any[] = [];
    if (q.month) { treatmentConds.push('t2.reference_month = ?'); treatmentParams.push(q.month); }
    if (q.year) { treatmentConds.push('t2.reference_year = ?'); treatmentParams.push(q.year); }
    // Filtros de lista (vários médicos/diagnósticos/protocolos/status).
    // O valor único legado (doctorId=...) continua aceito e é somado.
    const merge = (single?: string, many?: string[]) => {
      const set = new Set<string>(many ?? []);
      if (single) set.add(single);
      return Array.from(set);
    };
    const inList = (col: string, values: string[]) => {
      if (values.length === 0) return;
      treatmentConds.push(`${col} IN (${values.map(() => '?').join(', ')})`);
      treatmentParams.push(...values);
    };
    inList('t2.doctor_id', merge(q.doctorId, q.doctorIds));
    inList('t2.diagnosis_id', merge(q.diagnosisId, q.diagnosisIds));
    inList('t2.protocol_id', merge(q.protocolId, q.protocolIds));
    inList('t2.status', merge(q.status, q.statuses));
    if (q.specialty) {
      treatmentConds.push(
        "COALESCE((SELECT dx2.specialty FROM diagnoses dx2 WHERE dx2.id = t2.diagnosis_id), 'oncologia') = ?",
      );
      treatmentParams.push(q.specialty);
    }

    let treatmentFilter = '';
    if (treatmentConds.length > 0) {
      treatmentFilter = `
        AND EXISTS (
          SELECT 1 FROM group_members gm2
          JOIN treatments t2 ON t2.patient_id = gm2.patient_id AND t2.deleted_at IS NULL
          WHERE gm2.group_key = canon.group_key
          AND ${treatmentConds.join(' AND ')}
        )
      `;
    }

    const whereClause = `WHERE 1=1 ${searchFilter} ${treatmentFilter}`;
    const filterParams = [...searchParams, ...treatmentParams];

    const countSql = `${cte} SELECT COUNT(*)::int AS total FROM canon ${whereClause}`;
    const countResult = await db.raw(countSql, filterParams);
    const total: number = countResult.rows[0]?.total ?? 0;

    // Ordenação por "Próximo": usa a data de retorno do tratamento mais
    // recente do paciente (mesmo registro usado para status/diagnóstico/
    // protocolo/médico), e não o MIN() entre todos os ciclos já feitos -
    // isso é o que causava datas retroativas aparecendo como "próximo
    // tratamento" (ciclos antigos/concluídos guardam next_treatment_date
    // do próprio mês deles, e o MIN() sempre pegava o mais antigo).
    const orderBy = q.sortBy === 'nextTreatmentDate'
      ? 'latest.next_treatment_date ASC NULLS LAST, canon.name ASC'
      : 'canon.name ASC';

    const dataSql = `
      ${cte}
      SELECT
        canon.id,
        canon.name,
        canon.birth_date,
        canon.medical_record,
        canon.soulmv_attendance,
        ${phoneSelect} AS phone,
        ${healthPlanSelect} AS health_plan,
        canon.updated_at AS patient_updated_at,
        COALESCE(tstats.protocols_count, 0) AS protocols_count,
        COALESCE(tstats.treatments_count, 0) AS treatments_count,
        tstats.last_treatment_update,
        latest.next_treatment_date,
        latest.status,
        latest.diagnosis_name,
      latest.diagnosis_specialty,
        latest.protocol_name,
        latest.doctor_name,
        dupcount.records_count
      FROM canon
      LEFT JOIN tstats ON tstats.group_key = canon.group_key
      LEFT JOIN latest ON latest.group_key = canon.group_key
      LEFT JOIN dupcount ON dupcount.group_key = canon.group_key
      ${whereClause}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `;
    const dataParams = [...filterParams, q.pageSize, (q.page - 1) * q.pageSize];
    const dataResult = await db.raw(dataSql, dataParams);

    res.json({
      total,
      page: q.page,
      pageSize: q.pageSize,
      data: dataResult.rows.map((r: Record<string, unknown>) => ({
        id: r.id,
        name: r.name,
        birthDate: r.birth_date,
        medicalRecord: r.medical_record,
        soulmvAttendance: r.soulmv_attendance,
        phone: r.phone,
        healthPlan: r.health_plan,
        diagnosisName: r.diagnosis_name,
        diagnosisSpecialty: r.diagnosis_specialty,
        protocolName: r.protocol_name,
        doctorName: r.doctor_name,
        status: r.status,
        nextTreatmentDate: r.next_treatment_date,
        protocolsCount: Number(r.protocols_count ?? 0),
        treatmentsCount: Number(r.treatments_count ?? 0),
        duplicateRecordsCount: Math.max(0, Number(r.records_count ?? 1) - 1),
        updatedAt: r.last_treatment_update ?? r.patient_updated_at,
      })),
    });
  }),
);

// Detalhe: junta todos os cadastros de paciente que compartilham o mesmo
// prontuário (cadastros duplicados) e todos os tratamentos/protocolos
// deles numa única ficha.
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);
    const cols = await getContactColumns();

    const p = await db('patients').where({ id }).whereNull('deleted_at').first();

    if (!p) {
      throw new NotFoundError('Paciente não encontrado');
    }

    const groupKey = p.medical_record && String(p.medical_record).trim() !== ''
      ? String(p.medical_record).trim()
      : null;

    const groupPatients = groupKey
      ? await db('patients')
        .whereNull('deleted_at')
        .whereRaw('trim(medical_record) = ?', [groupKey])
        .orderBy('updated_at', 'desc')
      : [p];

    const canonical = groupPatients.find((gp) => gp.id === id) ?? p;
    const patientIds = groupPatients.map((gp) => gp.id);

    const treatments = await db('treatments as t')
      .leftJoin('doctors as d', 'd.id', 't.doctor_id')
      .leftJoin('diagnoses as dx', 'dx.id', 't.diagnosis_id')
      .leftJoin('protocols as pr', 'pr.id', 't.protocol_id')
      .whereIn('t.patient_id', patientIds)
      .whereNull('t.deleted_at')
      .orderBy([
        { column: 't.reference_year', order: 'desc' },
        { column: 't.reference_month', order: 'desc' },
        { column: 't.updated_at', order: 'desc' },
      ])
      .select(
        't.*',
        'd.name as doctor_name',
        'dx.name as diagnosis_name',
        'pr.name as protocol_name',
      );

    const treatmentIds = treatments.map((t) => t.id);

    const audit = await db('audit_logs')
      .where((b) => {
        b.where('table_name', 'patients').whereIn('record_id', patientIds);
      })
      .orWhere((b) => {
        if (treatmentIds.length > 0) {
          b.where('table_name', 'treatments').whereIn('record_id', treatmentIds);
        } else {
          b.whereRaw('1 = 0');
        }
      })
      .orderBy('created_at', 'desc')
      .limit(150);

    res.json({
      patient: {
        id: canonical.id,
        name: canonical.name,
        birthDate: canonical.birth_date,
        soulmvAttendance: canonical.soulmv_attendance,
        medicalRecord: canonical.medical_record,
        phone: cols.phone ? canonical.phone : null,
        healthPlan: cols.healthPlan ? canonical.health_plan : null,
        createdAt: canonical.created_at,
        updatedAt: canonical.updated_at,
      },

      duplicateRecords: groupPatients
        .filter((gp) => gp.id !== canonical.id)
        .map((gp) => ({
          id: gp.id,
          name: gp.name,
          soulmvAttendance: gp.soulmv_attendance,
          createdAt: gp.created_at,
        })),

      protocolsCount: new Set(
        treatments.filter((t) => t.protocol_id).map((t) => t.protocol_id),
      ).size,

      treatments: treatments.map((t) => ({
        id: t.id,
        patientId: t.patient_id,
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

      audit,
    });
  }),
);

// Criar
router.post(
  '/',
  requireRole('admin', 'editor'),
  asyncHandler(async (req, res) => {
    const data = patientSchema.parse(req.body);
    const cols = await getContactColumns();

    const insertData: Record<string, unknown> = {
      name: data.name,
      birth_date: emptyToNull(data.birthDate),
      soulmv_attendance: emptyToNull(data.soulmvAttendance),
      medical_record: emptyToNull(data.medicalRecord),
      created_by: req.auth!.sub,
      updated_by: req.auth!.sub,
    };
    if (cols.phone) insertData.phone = emptyToNull(data.phone);
    if (cols.healthPlan) insertData.health_plan = emptyToNull(data.healthPlan);

    const [row] = await db('patients').insert(insertData).returning('*');

    await auditService.log({
      req,
      tableName: 'patients',
      recordId: row.id,
      action: 'INSERT',
      newValue: data,
    });

    res.status(201).json({
      id: row.id,
      name: row.name,
      birthDate: row.birth_date,
      soulmvAttendance: row.soulmv_attendance,
      medicalRecord: row.medical_record,
      phone: cols.phone ? row.phone : null,
      healthPlan: cols.healthPlan ? row.health_plan : null,
    });
  }),
);

// Atualizar
router.put(
  '/:id',
  requireRole('admin', 'editor'),
  asyncHandler(async (req, res) => {
    const id = uuidSchema.parse(req.params.id);

    const data = patientSchema.parse(req.body);
    const cols = await getContactColumns();

    const before = await db('patients')
      .where({ id })
      .whereNull('deleted_at')
      .first();

    if (!before) {
      throw new NotFoundError('Paciente não encontrado');
    }

    const updateData: Record<string, unknown> = {
      name: data.name,
      birth_date: emptyToNull(data.birthDate),
      soulmv_attendance: emptyToNull(data.soulmvAttendance),
      medical_record: emptyToNull(data.medicalRecord),
      updated_by: req.auth!.sub,
    };
    if (cols.phone) updateData.phone = emptyToNull(data.phone);
    if (cols.healthPlan) updateData.health_plan = emptyToNull(data.healthPlan);

    await db('patients').where({ id }).update(updateData);

    const beforeCompare: Record<string, unknown> = {
      name: before.name,
      birthDate: before.birth_date,
      soulmvAttendance: before.soulmv_attendance,
      medicalRecord: before.medical_record,
    };
    const keys = ['name', 'birthDate', 'soulmvAttendance', 'medicalRecord'];
    if (cols.phone) { beforeCompare.phone = before.phone; keys.push('phone'); }
    if (cols.healthPlan) { beforeCompare.healthPlan = before.health_plan; keys.push('healthPlan'); }

    await auditService.logDiff({
      req,
      tableName: 'patients',
      recordId: id,
      before: beforeCompare,
      after: data,
      keys,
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

    await db('patients')
      .where({ id })
      .update({
        deleted_at: db.fn.now(),
      });

    await auditService.log({
      req,
      tableName: 'patients',
      recordId: id,
      action: 'DELETE',
    });

    res.status(204).send();
  }),
);

export default router;
