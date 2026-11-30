import { Router } from 'express';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { asyncHandler } from '../utils/async-handler';

const router = Router();
router.use(authenticate);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Wrapper fino sobre db.raw: tipa os parametros como any[] (nao unknown[])
// porque o Knex espera RawBinding[] | ValueDict em raw(sql, bindings), e um
// array unknown[] nao e atribuivel a isso mesmo contendo so
// strings/numeros/arrays em runtime (isso ja quebrou o build uma vez nesta
// mesma tela - ver commit "Corrige build: tipa params do db.raw..." em
// patients.routes.ts). Centralizar aqui evita repetir o erro.
async function raw<T = Record<string, unknown>>(sql: string, params: any[]): Promise<T[]> {
  const result = await db.raw(sql, params);
  return result.rows as T[];
}

interface Period {
  from: string;
  to: string;
  fromKey: number;
  toKey: number;
  toYear: number;
}

// Resolve o periodo (from/to) da query string. Default: 1o de janeiro do ano
// atual ate hoje - mesma janela mostrada por padrao no design de referencia.
// Internamente comparamos por (ano*12 + mes) porque os tratamentos ja
// carregam reference_month/reference_year (o "mes do ciclo"), o mesmo campo
// que a evolucao mensal sempre usou - manter essa granularidade evita ter
// duas nocoes diferentes de "o tratamento X pertence ao periodo Y".
function resolvePeriod(query: Record<string, unknown>): Period {
  const now = new Date();
  const defaultFrom = `${now.getFullYear()}-01-01`;
  const defaultTo = now.toISOString().slice(0, 10);

  const fromStr = typeof query.from === 'string' && DATE_RE.test(query.from) ? query.from : defaultFrom;
  const toStr = typeof query.to === 'string' && DATE_RE.test(query.to) ? query.to : defaultTo;

  const [fy, fm] = fromStr.split('-').map(Number);
  const [ty, tm] = toStr.split('-').map(Number);

  const fromKey = fy * 12 + fm;
  const toKey = ty * 12 + tm;

  if (fromKey <= toKey) {
    return { from: fromStr, to: toStr, fromKey, toKey, toYear: ty };
  }
  // Se vier invertido (from depois de to), trocamos em vez de devolver um
  // periodo vazio - mais tolerante a erro de digitação no filtro.
  return { from: toStr, to: fromStr, fromKey: toKey, toKey: fromKey, toYear: fy };
}

// Cada tratamento tem 1 de 7 status possiveis; a tela "Situação atual dos
// pacientes" so tem 6 categorias, entao "atrasado" (uma continuação vencida)
// entra junto de "continuando".
const STATUS_BUCKET: Record<string, string> = {
  inicio_tratamento: 'iniciandoAgora',
  continuacao_tratamento: 'continuando',
  atrasado: 'continuando',
  aguardando_retorno: 'aguardandoRetorno',
  tratamento_suspenso: 'suspensos',
  tratamento_finalizado: 'finalizados',
  obito: 'obitos',
};

const BUCKET_STATUSES: Record<string, string[]> = {
  iniciandoAgora: ['inicio_tratamento'],
  continuando: ['continuacao_tratamento', 'atrasado'],
  aguardandoRetorno: ['aguardando_retorno'],
  suspensos: ['tratamento_suspenso'],
  finalizados: ['tratamento_finalizado'],
  obitos: ['obito'],
};

const BUCKET_LABELS: Record<string, string> = {
  iniciandoAgora: 'Iniciando agora',
  continuando: 'Continuando',
  aguardandoRetorno: 'Aguardando retorno',
  suspensos: 'Suspensos',
  finalizados: 'Finalizados',
  obitos: 'Óbitos',
};

const STATUS_LABELS: Record<string, string> = {
  inicio_tratamento: 'Início de tratamento',
  continuacao_tratamento: 'Continuação de tratamento',
  tratamento_finalizado: 'Tratamento finalizado',
  tratamento_suspenso: 'Tratamento suspenso',
  obito: 'Óbito',
  aguardando_retorno: 'Aguardando retorno',
  atrasado: 'Atrasado',
};

// CTE base compartilhada por TODAS as consultas que precisam resolver
// "qual paciente é este de verdade" (pat/canon) - centralizada aqui pra
// nunca mais divergir entre o endpoint principal e o de drill-down (foi
// exatamente isso que causou a enfermeira ver "Antonio Alves dos Santos"
// duas vezes: um cadastro tinha prontuário preenchido, outro não, e cada
// um virava um grupo separado).
//
// group_key, em ordem de prioridade:
// 1) o próprio prontuário (medical_record), quando preenchido - igual
//    patients.routes.ts.
// 2) quando NÃO tem prontuário: procura outro cadastro com o mesmo nome
//    (normalizado - minúsculo, sem acento, pra cobrir o caso real de
//    "ANTONIO" import do SoulMV x "Antônio" digitado à mão) E a mesma data
//    de nascimento que TENHA prontuário - casamento por nome+nascimento é
//    seguro o suficiente pra unificar (evita juntar duas pessoas diferentes
//    que só coincidem no nome).
// 3) se não achou por nascimento (nascimento nulo ou sem bater): tenta
//    casar só pelo nome, mas SÓ quando aquele nome mapeia pra um único
//    prontuário no sistema inteiro (distinct_mr_count = 1) - se houver
//    mais de um paciente diferente com prontuário sob aquele mesmo nome,
//    não arrisca adivinhar qual é o certo e cai no passo 4.
// 4) senão, cada cadastro sem prontuário fica no seu próprio grupo
//    (comportamento anterior, nunca junta errado).
function basePatCanonCte(): string {
  return `
pat_raw AS (
  SELECT id, name, medical_record, birth_date, updated_at, created_at,
         LOWER(TRANSLATE(TRIM(name),
           'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
           'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'
         )) AS norm_name,
         NULLIF(TRIM(medical_record), '') AS mr
  FROM patients
  WHERE deleted_at IS NULL
),
name_candidates AS (
  SELECT norm_name, MIN(mr) AS mr, COUNT(DISTINCT mr) AS distinct_mr_count
  FROM pat_raw
  WHERE mr IS NOT NULL
  GROUP BY norm_name
),
birth_candidates AS (
  SELECT norm_name, birth_date, MIN(mr) AS mr, COUNT(DISTINCT mr) AS distinct_mr_count
  FROM pat_raw
  WHERE mr IS NOT NULL AND birth_date IS NOT NULL
  GROUP BY norm_name, birth_date
),
pat AS (
  SELECT pr.id, pr.name, pr.medical_record, pr.updated_at, pr.created_at,
    COALESCE(
      pr.mr,
      (
        SELECT bc.mr FROM birth_candidates bc
        WHERE bc.norm_name = pr.norm_name
          AND bc.birth_date = pr.birth_date
          AND bc.distinct_mr_count = 1
      ),
      (
        SELECT nc.mr FROM name_candidates nc
        WHERE nc.norm_name = pr.norm_name
          AND nc.distinct_mr_count = 1
      ),
      'PID:' || pr.id::text
    ) AS group_key
  FROM pat_raw pr
),
canon AS (
  -- Prioriza como "cadastro canônico" do grupo aquele que TEM prontuário
  -- preenchido (quando existe um no grupo) - senão, ao unificar um
  -- cadastro sem prontuário com outro que tem, a ficha podia acabar
  -- mostrando o prontuário em branco pro grupo inteiro.
  SELECT DISTINCT ON (group_key)
    group_key, id AS patient_id, name AS patient_name, medical_record
  FROM pat
  ORDER BY group_key, (medical_record IS NOT NULL AND TRIM(medical_record) <> '') DESC, updated_at DESC, created_at DESC
)`;
}

// CTE compartilhada por todas as consultas do dashboard que dependem do
// período selecionado:
// - pat/canon: ver basePatCanonCte() acima.
// - period_treatments: tratamentos (não deletados) cujo mês/ano de
//   referência cai dentro do período selecionado.
// - ranked: dentro do período, o tratamento mais recente de cada paciente
//   (usado pra decidir o status "atual" dele no período).
function periodCte() {
  return `
WITH ${basePatCanonCte()},
period_treatments AS (
  SELECT t.*, pat.group_key
  FROM treatments t
  JOIN pat ON pat.id = t.patient_id
  WHERE t.deleted_at IS NULL
    AND (t.reference_year * 12 + t.reference_month) BETWEEN ? AND ?
),
ranked AS (
  SELECT pt.*,
    ROW_NUMBER() OVER (
      PARTITION BY pt.group_key
      ORDER BY pt.reference_year DESC, pt.reference_month DESC, pt.updated_at DESC
    ) AS rn
  FROM period_treatments pt
)
`;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const period = resolvePeriod(req.query as Record<string, unknown>);
    const cte = periodCte();
    const p = [period.fromKey, period.toKey];

    // Total de pacientes (distintos) com alguma atividade no período.
    const [totalRow] = await raw<{ total: number }>(
      `${cte} SELECT COUNT(DISTINCT group_key)::int AS total FROM period_treatments`,
      p,
    );
    const totalPatients = totalRow?.total ?? 0;

    // Situação atual: pra cada paciente, olha só o tratamento mais recente
    // dele no período (ranked, rn = 1) e conta o status desse tratamento -
    // cada paciente cai em exatamente 1 categoria, a soma bate com o total.
    const statusRows = await raw<{ status: string; count: number }>(
      `${cte} SELECT status, COUNT(*)::int AS count FROM ranked WHERE rn = 1 GROUP BY status`,
      p,
    );

    const situacaoAtual = {
      iniciandoAgora: 0,
      continuando: 0,
      aguardandoRetorno: 0,
      suspensos: 0,
      finalizados: 0,
      obitos: 0,
    };
    for (const row of statusRows) {
      const bucket = STATUS_BUCKET[row.status];
      if (bucket) situacaoAtual[bucket as keyof typeof situacaoAtual] += Number(row.count);
    }

    // Eventos do período: "início de tratamento" conta um EVENTO (todo
    // paciente que começou algum protocolo em algum mês do período), não um
    // status - por isso o paciente entra aqui mesmo se ele já tiver
    // avançado pra "continuando" na categorização acima. Não somar os dois.
    const [inicioRow] = await raw<{ total: number }>(
      `${cte} SELECT COUNT(DISTINCT group_key)::int AS total FROM period_treatments WHERE status = 'inicio_tratamento'`,
      p,
    );
    const inicioTratamento = inicioRow?.total ?? 0;

    // Tratamentos hoje / próximos / médicos ativos: métricas operacionais
    // em tempo real, independentes do filtro de período (sempre "hoje" de
    // verdade, não o "hoje" dentro do período escolhido).
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);

    const [{ todayCount }] = (await db('treatments as t')
      .leftJoin('patients as p', 'p.id', 't.patient_id')
      .whereNull('t.deleted_at')
      .whereNull('p.deleted_at')
      .whereRaw('t.next_treatment_date::date = ?::date', [todayStr])
      .count<{ todayCount: string }[]>('t.id as todayCount')) as { todayCount: string }[];

    const [{ upcomingCount }] = (await db('treatments as t')
      .leftJoin('patients as p', 'p.id', 't.patient_id')
      .whereNull('t.deleted_at')
      .whereNull('p.deleted_at')
      .whereRaw('t.next_treatment_date::date > ?::date', [todayStr])
      .count<{ upcomingCount: string }[]>('t.id as upcomingCount')) as { upcomingCount: string }[];

    const [{ activeDoctors }] = (await db('doctors')
      .whereNull('deleted_at')
      .andWhere('active', true)
      .count<{ activeDoctors: string }[]>('id as activeDoctors')) as { activeDoctors: string }[];

    // Gráficos, filtrados pelo período selecionado.
    const topProtocols = await raw<{ name: string; count: number }>(
      `${cte}
      SELECT COALESCE(pr.name, '—') AS name, COUNT(pt.id)::int AS count
      FROM period_treatments pt
      LEFT JOIN protocols pr ON pr.id = pt.protocol_id
      GROUP BY pr.id, pr.name
      ORDER BY count DESC
      LIMIT 8`,
      p,
    );

    const topDiagnoses = await raw<{ name: string; count: number }>(
      `${cte}
      SELECT COALESCE(dx.name, '—') AS name, COUNT(pt.id)::int AS count
      FROM period_treatments pt
      LEFT JOIN diagnoses dx ON dx.id = pt.diagnosis_id
      GROUP BY dx.id, dx.name
      ORDER BY count DESC
      LIMIT 8`,
      p,
    );

    // Pacientes por médico: pacientes DISTINTOS (não registros de
    // tratamento) - esse era o mesmo bug de contagem da tela de pacientes,
    // só que aqui (chegava a mostrar 217 "pacientes" pra 1 médico só, num
    // sistema com 80 pacientes no total).
    const byDoctor = await raw<{ name: string; count: number }>(
      `${cte}
      SELECT COALESCE(d.name, '—') AS name, COUNT(DISTINCT pt.group_key)::int AS count
      FROM period_treatments pt
      LEFT JOIN doctors d ON d.id = pt.doctor_id
      GROUP BY d.id, d.name
      ORDER BY count DESC`,
      p,
    );

    const monthly = await raw<{ month: number; count: number }>(
      `${cte}
      SELECT reference_month AS month, COUNT(*)::int AS count
      FROM period_treatments
      WHERE reference_year = ?
      GROUP BY reference_month
      ORDER BY reference_month`,
      [...p, period.toYear],
    );

    const monthlyEvolution = Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      count: monthly.find((m) => Number(m.month) === i + 1)?.count ?? 0,
    }));

    res.json({
      period: { from: period.from, to: period.to },
      totals: {
        totalPatients,
        emTratamentoAgora: situacaoAtual.iniciandoAgora + situacaoAtual.continuando,
        novosIniciados: inicioTratamento,
      },
      situacaoAtual,
      eventos: {
        inicioTratamento,
        todayCount: Number(todayCount),
        upcomingCount: Number(upcomingCount),
        activeDoctors: Number(activeDoctors),
      },
      topProtocols,
      topDiagnoses,
      byDoctor,
      monthlyEvolution,
    });
  }),
);

// Drill-down: "se tu apertar em qualquer card, mostra quais pacientes fazem
// parte daquela somatória, com status e o motivo de estarem ali".
router.get(
  '/patients',
  asyncHandler(async (req, res) => {
    const period = resolvePeriod(req.query as Record<string, unknown>);
    const metric = String(req.query.metric ?? 'total');
    const cte = periodCte();
    const p = [period.fromKey, period.toKey];

    // "Tratamentos hoje" e "Próximos tratamentos" são métricas operacionais
    // em tempo real (não dependem do período selecionado no filtro - ver
    // periodCte acima), então usam sua própria consulta simples em vez da
    // CTE de período (mas reaproveitam o mesmo pat/canon, pra nunca mais
    // divergir na deduplicação de cadastros).
    if (metric === 'tratamentosHoje' || metric === 'proximosTratamentos') {
      const today = new Date();
      const todayStr = today.toISOString().slice(0, 10);
      const cond =
        metric === 'tratamentosHoje'
          ? 't.next_treatment_date::date = ?::date'
          : 't.next_treatment_date::date > ?::date';

      const rows = await raw<{
        patient_id: string;
        patient_name: string;
        medical_record: string | null;
        status: string;
        reference_month: number;
        reference_year: number;
        next_treatment_date: string | null;
        protocol_name: string | null;
      }>(
        `WITH ${basePatCanonCte()}
        SELECT canon.patient_id, canon.patient_name, canon.medical_record,
          t.status, t.reference_month, t.reference_year, t.next_treatment_date,
          (SELECT pr.name FROM protocols pr WHERE pr.id = t.protocol_id) AS protocol_name
        FROM treatments t
        JOIN pat ON pat.id = t.patient_id
        JOIN canon ON canon.group_key = pat.group_key
        WHERE t.deleted_at IS NULL AND ${cond}
        ORDER BY t.next_treatment_date ASC, canon.patient_name`,
        [todayStr],
      );

      res.json({
        metric,
        label: metric === 'tratamentosHoje' ? 'Tratamentos de hoje' : 'Próximos tratamentos',
        patients: rows.map((r) => ({
          id: r.patient_id,
          name: r.patient_name,
          medicalRecord: r.medical_record,
          status: r.status,
          statusLabel: STATUS_LABELS[r.status] ?? r.status,
          protocolName: r.protocol_name,
          referenceMonth: r.reference_month,
          referenceYear: r.reference_year,
          nextTreatmentDate: r.next_treatment_date,
        })),
      });
      return;
    }

    if (metric === 'inicioTratamento') {
      const rows = await raw<{
        patient_id: string;
        patient_name: string;
        medical_record: string | null;
        reference_month: number;
        reference_year: number;
        protocol_name: string | null;
      }>(
        `${cte}
        SELECT DISTINCT ON (pt.group_key)
          canon.patient_id, canon.patient_name, canon.medical_record,
          pt.reference_month, pt.reference_year,
          (SELECT pr.name FROM protocols pr WHERE pr.id = pt.protocol_id) AS protocol_name
        FROM period_treatments pt
        JOIN canon ON canon.group_key = pt.group_key
        WHERE pt.status = 'inicio_tratamento'
        ORDER BY pt.group_key, pt.reference_year ASC, pt.reference_month ASC`,
        p,
      );

      res.json({
        metric,
        label: 'Início de tratamento no período',
        patients: rows.map((r) => ({
          id: r.patient_id,
          name: r.patient_name,
          medicalRecord: r.medical_record,
          status: 'inicio_tratamento',
          statusLabel: STATUS_LABELS.inicio_tratamento,
          protocolName: r.protocol_name,
          referenceMonth: r.reference_month,
          referenceYear: r.reference_year,
          nextTreatmentDate: null,
        })),
      });
      return;
    }

    const statuses = metric === 'total' ? null : BUCKET_STATUSES[metric];
    if (metric !== 'total' && !statuses) {
      res.status(400).json({ message: 'Métrica inválida.' });
      return;
    }

    const rows = await raw<{
      patient_id: string;
      patient_name: string;
      medical_record: string | null;
      status: string;
      reference_month: number;
      reference_year: number;
      next_treatment_date: string | null;
      protocol_name: string | null;
    }>(
      `${cte}
      SELECT canon.patient_id, canon.patient_name, canon.medical_record,
        ranked.status, ranked.reference_month, ranked.reference_year, ranked.next_treatment_date,
        (SELECT pr.name FROM protocols pr WHERE pr.id = ranked.protocol_id) AS protocol_name
      FROM ranked
      JOIN canon ON canon.group_key = ranked.group_key
      WHERE ranked.rn = 1 ${statuses ? 'AND ranked.status::text = ANY(?)' : ''}
      ORDER BY canon.patient_name`,
      statuses ? [...p, statuses] : p,
    );

    res.json({
      metric,
      label: metric === 'total' ? 'Pacientes no período' : BUCKET_LABELS[metric] ?? metric,
      patients: rows.map((r) => ({
        id: r.patient_id,
        name: r.patient_name,
        medicalRecord: r.medical_record,
        status: r.status,
        statusLabel: STATUS_LABELS[r.status] ?? r.status,
        protocolName: r.protocol_name,
        referenceMonth: r.reference_month,
        referenceYear: r.reference_year,
        nextTreatmentDate: r.next_treatment_date,
      })),
    });
  }),
);

export default router;
