/**
 * Conexão Oracle DBAMV.
 *
 * Usada para:
 * - Autenticar usuários no banco do SoulMV
 * - Consultar dados de paciente/atendimento
 */
import oracledb from 'oracledb';
import { env } from '../config/env';
import { logger } from '../utils/logger';

let pool: oracledb.Pool | undefined;

export async function getOraclePool(): Promise<oracledb.Pool> {
  if (pool) return pool;

  const connectString = `${env.oracle.host}:${env.oracle.port}/${env.oracle.service}`;

  pool = await oracledb.createPool({
    connectString,
    user: env.oracle.user,
    password: env.oracle.password,
    poolMin: 1,
    poolMax: 5,
    poolIncrement: 1,
  });

  logger.info(`[ORACLE] Pool criado — DSN ${connectString}`);
  return pool;
}

export async function closeOraclePool(): Promise<void> {
  if (pool) {
    try {
      await pool.close(5);
    } catch (err) {
      logger.warn('[ORACLE] Falha ao fechar pool', { msg: (err as Error).message });
    }
    pool = undefined;
  }
}

export async function validarUsuarioMV(
  cdUsuario: string,
  senha: string,
): Promise<{ cd_usuario: string; nome: string; email: string | null } | null> {
  const poolRef = await getOraclePool();
  let conn: oracledb.Connection | undefined;

  try {
    conn = await poolRef.getConnection();

    const raw = (cdUsuario.toUpperCase() + senha.toUpperCase())
      .substring(0, 30)
      .padEnd(30, 'K');

    const result = await conn.execute<{
      CD_USUARIO: string;
      NM_USUARIO: string;
      DS_EMAIL: string | null;
      SENHA_VALIDA: number;
    }>(
      `
      SELECT
        U.CD_USUARIO,
        U.NM_USUARIO,
        U.DS_EMAIL,
        CASE
          WHEN DBASGU.CRIPTO_DESCRIPTO(:rawparam, 'SMVCRIPTOS') = U.CD_SENHA
          THEN 1
          ELSE 0
        END AS SENHA_VALIDA
      FROM DBASGU.USUARIOS U
      WHERE U.CD_USUARIO = :cdusuario
      `,
      {
        rawparam: raw,
        cdusuario: cdUsuario.toUpperCase(),
      },
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );

    if (!result.rows || result.rows.length === 0) return null;

    const row = result.rows[0];

    if (Number(row.SENHA_VALIDA) !== 1) return null;

    return {
      cd_usuario: row.CD_USUARIO,
      nome: row.NM_USUARIO,
      email: row.DS_EMAIL || null,
    };
  } finally {
    if (conn) {
      try {
        await conn.close();
      } catch {
        /* ignore */
      }
    }
  }
}

export type AtendimentoMV = {
  atendimento: string;
  paciente: string;
  cd_paciente: string | null;
  dt_nascimento: string | null;
  medico: string | null;
};

export async function buscarAtendimentoMV(
  nrAtendimento: string | number,
): Promise<AtendimentoMV | null> {
  const atendimentoLimpo = String(nrAtendimento).trim().replace(/\D/g, '');

  if (!atendimentoLimpo || atendimentoLimpo.length > 20) {
    return null;
  }

  const poolRef = await getOraclePool();
  let conn: oracledb.Connection | undefined;

  try {
    conn = await poolRef.getConnection();

    const result = await conn.execute<{
      CD_ATENDIMENTO: number;
      NM_PACIENTE: string;
      CD_PACIENTE: number | null;
      DT_NASCIMENTO: string | null;
      MEDICO: string | null;
    }>(
      `
      SELECT
        A.CD_ATENDIMENTO,
        P.NM_PACIENTE,
        P.CD_PACIENTE,
        TO_CHAR(P.DT_NASCIMENTO, 'YYYY-MM-DD') AS DT_NASCIMENTO,
        PR.NM_PRESTADOR AS MEDICO
      FROM DBAMV.ATENDIME A
      JOIN DBAMV.PACIENTE P
        ON P.CD_PACIENTE = A.CD_PACIENTE
      LEFT JOIN DBAMV.PRESTADOR PR
        ON PR.CD_PRESTADOR = A.CD_PRESTADOR
      WHERE A.CD_ATENDIMENTO = :nratend
      FETCH FIRST 1 ROWS ONLY
      `,
      {
        nratend: Number(atendimentoLimpo),
      },
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );

    if (!result.rows || result.rows.length === 0) return null;

    const row = result.rows[0];

    return {
      atendimento: String(row.CD_ATENDIMENTO),
      paciente: row.NM_PACIENTE || '',
      cd_paciente: row.CD_PACIENTE ? String(row.CD_PACIENTE) : null,
      dt_nascimento: row.DT_NASCIMENTO || null,
      medico: row.MEDICO || null,
    };
  } finally {
    if (conn) {
      try {
        await conn.close();
      } catch {
        /* ignore */
      }
    }
  }
}

export type AgendaOncologicaItem = {
  cd_agendamento_oncologico: number;
  dh_inicio: string;
  dh_final: string;
  box_sala: string;
  nm_paciente: string;
};

const QUERY_AGENDA_ONCOLOGICA_DO_DIA = `
  SELECT
    ao.CD_AGENDAMENTO_ONCOLOGICO,
    ao.DH_INICIO_AGENDAMENTO_ONC,
    ao.DH_FINAL_AGENDAMENTO_ONC,
    ro.DS_RECURSO_ONCOLOGICO,
    p.NM_PACIENTE
  FROM DBAMV.AGENDAMENTO_ONCOLOGICO ao
  INNER JOIN DBAMV.RECURSO_ONCOLOGICO ro ON ro.CD_RECURSO_ONCOLOGICO = ao.CD_RECURSO_ONCOLOGICO
  INNER JOIN DBAMV.PACIENTE p ON p.CD_PACIENTE = ao.CD_PACIENTE
  WHERE TRUNC(ao.DH_INICIO_AGENDAMENTO_ONC) = TRUNC(:data)
  ORDER BY ro.DS_RECURSO_ONCOLOGICO ASC, ao.DH_INICIO_AGENDAMENTO_ONC ASC
`;

// Agenda oncologica do dia (item 4.1 da spec GLPI #39422) - mesma query do
// confirma-onco-app, usando o pool/credenciais ja configurados aqui.
export async function buscarAgendaOncologicaDoDia(dataStr: string): Promise<AgendaOncologicaItem[]> {
  const poolRef = await getOraclePool();
  let conn: oracledb.Connection | undefined;

  try {
    conn = await poolRef.getConnection();
    const dataAlvo = new Date(`${dataStr}T00:00:00`);

    const result = await conn.execute<{
      CD_AGENDAMENTO_ONCOLOGICO: number;
      DH_INICIO_AGENDAMENTO_ONC: Date | string;
      DH_FINAL_AGENDAMENTO_ONC: Date | string;
      DS_RECURSO_ONCOLOGICO: string;
      NM_PACIENTE: string;
    }>(
      QUERY_AGENDA_ONCOLOGICA_DO_DIA,
      { data: dataAlvo },
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );

    return (result.rows ?? []).map((r) => ({
      cd_agendamento_oncologico: Number(r.CD_AGENDAMENTO_ONCOLOGICO),
      dh_inicio: r.DH_INICIO_AGENDAMENTO_ONC instanceof Date ? r.DH_INICIO_AGENDAMENTO_ONC.toISOString() : String(r.DH_INICIO_AGENDAMENTO_ONC),
      dh_final: r.DH_FINAL_AGENDAMENTO_ONC instanceof Date ? r.DH_FINAL_AGENDAMENTO_ONC.toISOString() : String(r.DH_FINAL_AGENDAMENTO_ONC),
      box_sala: r.DS_RECURSO_ONCOLOGICO,
      nm_paciente: r.NM_PACIENTE,
    }));
  } finally {
    if (conn) {
      try {
        await conn.close();
      } catch {
        /* ignore */
      }
    }
  }
}

// ─── Outras Especialidades Médica ──────────────────────────────────────────
//
// Pacientes NÃO oncológicos acompanhados pela unidade (ex.: dermato com
// imunobiológico, reumato...). Pacientes oncológicos ficam só na aba Pacientes.
//
// No MV o atendimento da aplicação fica registrado como Oncologia Clínica
// (origem REC AMB ONCOLOGICO / REC QUIMIOTERAPIA) e sem CID, então a regra é:
//   1. Entra quem passou na unidade (ORIGENS_UNIDADE_ONCO) nos últimos
//      MESES_JANELA_UNIDADE e teve atendimento em uma das ESPECIALIDADES_ALVO
//      nos últimos MESES_JANELA_ESPECIALIDADE;
//   2. Entram também os pacientes do sistema cujos tratamentos têm apenas
//      diagnóstico não oncológico (ex.: Psoríase, Osteoporose) — vêm em
//      `incluirProntuarios`;
//   3. Sai quem tem tratamento oncológico no sistema (`excluirProntuarios`),
//      inclusive por cadastro duplicado no MV (mesmo CPF ou nome + nascimento),
//      e quem tem CID de neoplasia maligna/in situ/incerta (C00–C97, D00–D09,
//      D37–D48) em algum atendimento do MV. Neoplasia benigna (D10–D36) não exclui.

export type OutraEspecialidadeMV = {
  id: string;
  /** CD_PACIENTE no MV (prontuário). */
  medicalRecord: string;
  cdPacienteMV: string;
  patientName: string;
  especialidade: string | null;
  statusAtual: string | null;
  /** Último atendimento na unidade de oncologia/quimioterapia. */
  dataSolicitacao: string | null;
  atividades: string | null;
  doctorName: string | null;
  diagnosisName: string | null;
};

/** Especialidades (DBAMV.ESPECIALID) que entram na aba: 16 Dermatologia, 41 Reumatologia. */
const ESPECIALIDADES_ALVO = [16, 41];
/** Origens (DBAMV.ORI_ATE) da unidade: 61 REC AMB ONCOLOGICO A 2, 67 REC A 2 QUIMIOTERAPIA. */
const ORIGENS_UNIDADE_ONCO = [61, 67];
const MESES_JANELA_UNIDADE = 12;
const MESES_JANELA_ESPECIALIDADE = 24;
const ORACLE_IN_LIMIT = 1000;
const CACHE_CADASTROS_TTL_MS = 30 * 60 * 1000;

const CPFS_INVALIDOS = Array.from({ length: 10 }, (_, d) => `'${String(d).repeat(11)}'`).join(',');

/** Monta "(col IN (..1000..) OR col IN (..))" — Oracle limita IN a 1000 itens. Só aceita inteiros. */
function inListNumerica(coluna: string, ids: number[]): string {
  const limpos = ids.filter((n) => Number.isSafeInteger(n) && n > 0);
  if (!limpos.length) return '1 = 0';
  const partes: string[] = [];
  for (let i = 0; i < limpos.length; i += ORACLE_IN_LIMIT) {
    partes.push(`${coluna} IN (${limpos.slice(i, i + ORACLE_IN_LIMIT).join(',')})`);
  }
  return `(${partes.join(' OR ')})`;
}

const cacheCadastrosMV = new Map<number, { cdsMV: number[]; expiraEm: number }>();

/**
 * Para cada CD_PACIENTE informado, devolve todos os CD_PACIENTE da mesma
 * pessoa no MV (mesmo CPF ou mesmo nome + data de nascimento).
 * Retorna mapa CD_PACIENTE duplicado -> CD_PACIENTE informado.
 */
async function resolverCadastrosMV(
  conn: oracledb.Connection,
  prontuarios: number[],
): Promise<Map<number, number>> {
  const agora = Date.now();
  const faltando = prontuarios.filter((p) => {
    const c = cacheCadastrosMV.get(p);
    return !c || c.expiraEm < agora;
  });

  for (let i = 0; i < faltando.length; i += ORACLE_IN_LIMIT) {
    const lote = faltando.slice(i, i + ORACLE_IN_LIMIT);
    const result = await conn.execute<{ CD_ONCO: number; CD_MV: number }>(
      `
      WITH onco AS (
        SELECT CD_PACIENTE, NM_PACIENTE, DT_NASCIMENTO, NR_CPF,
               REGEXP_REPLACE(NR_CPF, '[^0-9]', '') AS CPF_DIGITOS
        FROM DBAMV.PACIENTE
        WHERE ${inListNumerica('CD_PACIENTE', lote)}
      )
      SELECT o.CD_PACIENTE AS CD_ONCO, p.CD_PACIENTE AS CD_MV
      FROM onco o
      JOIN DBAMV.PACIENTE p ON p.NR_CPF = o.NR_CPF
      WHERE LENGTH(o.CPF_DIGITOS) = 11
        AND o.CPF_DIGITOS NOT IN (${CPFS_INVALIDOS})
      UNION
      SELECT o.CD_PACIENTE, p.CD_PACIENTE
      FROM onco o
      JOIN DBAMV.PACIENTE p ON p.NM_PACIENTE = o.NM_PACIENTE
                           AND TRUNC(p.DT_NASCIMENTO) = TRUNC(o.DT_NASCIMENTO)
      WHERE o.DT_NASCIMENTO IS NOT NULL
      `,
      {},
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );

    const porOnco = new Map<number, Set<number>>();
    for (const p of lote) porOnco.set(p, new Set([p]));
    for (const r of result.rows ?? []) {
      porOnco.get(Number(r.CD_ONCO))?.add(Number(r.CD_MV));
    }
    for (const [p, cds] of porOnco) {
      cacheCadastrosMV.set(p, { cdsMV: [...cds], expiraEm: agora + CACHE_CADASTROS_TTL_MS });
    }
  }

  const mapa = new Map<number, number>();
  for (const p of prontuarios) {
    for (const cd of cacheCadastrosMV.get(p)?.cdsMV ?? [p]) {
      if (!mapa.has(cd)) mapa.set(cd, p);
    }
  }
  return mapa;
}

/** 'YYYY-MM-DDTHH:MI:SS' (TO_CHAR do Oracle) -> 'DD/MM/YYYY'. */
function fmtData(v: string | null): string | null {
  if (!v) return null;
  const [a, m, d] = v.slice(0, 10).split('-');
  return d && m && a ? `${d}/${m}/${a}` : v;
}

export async function listarOutrasEspecialidadesMV(params: {
  /** Prontuários do sistema com tratamento oncológico — nunca entram na aba. */
  excluirProntuarios: number[];
  /** Prontuários do sistema só com diagnóstico não oncológico — entram sempre. */
  incluirProntuarios: number[];
  /** Linhas removidas pela enfermagem na tela (tabela outras_especialidades_mv). */
  ocultarProntuarios?: number[];
  search?: string;
  page: number;
  pageSize: number;
}): Promise<{ data: OutraEspecialidadeMV[]; total: number }> {
  const poolRef = await getOraclePool();
  let conn: oracledb.Connection | undefined;

  try {
    conn = await poolRef.getConnection();

    const result = await conn.execute<{
      CD_PACIENTE: number;
      PACIENTE: string;
      ULT_UNIDADE: string | null;
      ESPECIALIDADE: string | null;
      DT_ESP: string | null;
      MEDICO: string | null;
      DIAGNOSTICO: string | null;
      CID_ONCO: number;
    }>(
      `
      WITH unid AS (
        SELECT a.CD_PACIENTE, MAX(a.DT_ATENDIMENTO) AS ULT
        FROM DBAMV.ATENDIME a
        WHERE a.CD_ORI_ATE IN (${ORIGENS_UNIDADE_ONCO.join(',')})
          AND a.DT_ATENDIMENTO >= ADD_MONTHS(TRUNC(SYSDATE), -${MESES_JANELA_UNIDADE})
        GROUP BY a.CD_PACIENTE
      ),
      esp AS (
        SELECT a.CD_PACIENTE, a.CD_ESPECIALID,
               MAX(a.DT_ATENDIMENTO) AS DT_ESP,
               MAX(pr.NM_PRESTADOR) KEEP (DENSE_RANK LAST ORDER BY a.DT_ATENDIMENTO) AS MEDICO,
               MAX(a.CD_CID) KEEP (DENSE_RANK LAST ORDER BY a.DT_ATENDIMENTO) AS CD_CID
        FROM DBAMV.ATENDIME a
        LEFT JOIN DBAMV.PRESTADOR pr ON pr.CD_PRESTADOR = a.CD_PRESTADOR
        WHERE a.CD_ESPECIALID IN (${ESPECIALIDADES_ALVO.join(',')})
          AND a.DT_ATENDIMENTO >= ADD_MONTHS(TRUNC(SYSDATE), -${MESES_JANELA_ESPECIALIDADE})
        GROUP BY a.CD_PACIENTE, a.CD_ESPECIALID
      ),
      alvo AS (
        SELECT u.CD_PACIENTE FROM unid u
        WHERE EXISTS (SELECT 1 FROM esp e WHERE e.CD_PACIENTE = u.CD_PACIENTE)
        UNION
        SELECT p.CD_PACIENTE FROM DBAMV.PACIENTE p
        WHERE ${inListNumerica('p.CD_PACIENTE', params.incluirProntuarios)}
      )
      SELECT al.CD_PACIENTE,
             pac.NM_PACIENTE AS PACIENTE,
             TO_CHAR(u.ULT, 'YYYY-MM-DD"T"HH24:MI:SS') AS ULT_UNIDADE,
             es.DS_ESPECIALID AS ESPECIALIDADE,
             TO_CHAR(e.DT_ESP, 'YYYY-MM-DD"T"HH24:MI:SS') AS DT_ESP,
             TRIM(e.MEDICO) AS MEDICO,
             cid.DS_CID AS DIAGNOSTICO,
             CASE WHEN EXISTS (
               SELECT 1 FROM DBAMV.ATENDIME ax
               WHERE ax.CD_PACIENTE = al.CD_PACIENTE
                 AND (ax.CD_CID LIKE 'C%' OR ax.CD_CID LIKE 'D0%'
                      OR (ax.CD_CID >= 'D37' AND ax.CD_CID < 'D49'))
             ) THEN 1 ELSE 0 END AS CID_ONCO
      FROM alvo al
      JOIN DBAMV.PACIENTE pac ON pac.CD_PACIENTE = al.CD_PACIENTE
      LEFT JOIN unid u ON u.CD_PACIENTE = al.CD_PACIENTE
      LEFT JOIN esp e ON e.CD_PACIENTE = al.CD_PACIENTE
      LEFT JOIN DBAMV.ESPECIALID es ON es.CD_ESPECIALID = e.CD_ESPECIALID
      LEFT JOIN DBAMV.CID cid ON cid.CD_CID = e.CD_CID
      `,
      {},
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );

    // Agrupa por paciente (pode ter mais de uma especialidade).
    type Grupo = {
      cd: number;
      nome: string;
      ultUnidade: string | null;
      cidOnco: boolean;
      esps: { nome: string; dt: string | null; medico: string | null; diag: string | null }[];
    };
    const grupos = new Map<number, Grupo>();
    for (const r of result.rows ?? []) {
      const cd = Number(r.CD_PACIENTE);
      let g = grupos.get(cd);
      if (!g) {
        g = { cd, nome: r.PACIENTE, ultUnidade: r.ULT_UNIDADE, cidOnco: Number(r.CID_ONCO) === 1, esps: [] };
        grupos.set(cd, g);
      }
      if (r.ESPECIALIDADE) {
        g.esps.push({ nome: r.ESPECIALIDADE, dt: r.DT_ESP, medico: r.MEDICO, diag: r.DIAGNOSTICO });
      }
    }

    // Exclui pacientes oncológicos do sistema, inclusive por cadastro duplicado no MV.
    const excluir = new Set(params.excluirProntuarios);
    const incluir = new Set(params.incluirProntuarios);
    const candidatos = [...grupos.keys()];
    const dupParaCandidato = await resolverCadastrosMV(conn, candidatos);
    const descartados = new Set<number>(params.ocultarProntuarios ?? []);
    for (const g of grupos.values()) {
      if (g.cidOnco && !incluir.has(g.cd)) descartados.add(g.cd);
    }
    for (const [dup, cand] of dupParaCandidato) {
      if (excluir.has(dup) && !incluir.has(cand)) descartados.add(cand);
      // Mesmo paciente com dois cadastros: fica só o do sistema.
      if (dup !== cand && incluir.has(dup) && grupos.has(dup) && !incluir.has(cand)) descartados.add(cand);
    }

    const termo = params.search?.trim().toUpperCase();
    const lista = [...grupos.values()]
      .filter((g) => !descartados.has(g.cd))
      .filter((g) => !termo || g.nome.toUpperCase().includes(termo) || String(g.cd).includes(termo))
      .sort((a, b) => (b.ultUnidade ?? '').localeCompare(a.ultUnidade ?? '') || a.nome.localeCompare(b.nome));

    const total = lista.length;
    const offset = Math.max(0, (params.page - 1) * params.pageSize);

    const data: OutraEspecialidadeMV[] = lista.slice(offset, offset + params.pageSize).map((g) => {
      const esps = [...g.esps].sort((a, b) => (b.dt ?? '').localeCompare(a.dt ?? ''));
      const recente = esps[0];
      const atividades = [
        ...esps.map((e) =>
          `${e.nome}: último atendimento em ${fmtData(e.dt) ?? '—'}${e.medico ? ` (${e.medico})` : ''}`),
        g.ultUnidade ? `Último atendimento na unidade de Oncologia/Quimioterapia: ${fmtData(g.ultUnidade)}` : null,
      ].filter(Boolean).join('\n') || null;

      return {
        id: `mv-${g.cd}`,
        medicalRecord: String(g.cd),
        cdPacienteMV: String(g.cd),
        patientName: g.nome,
        especialidade: esps.map((e) => e.nome).join(', ') || null,
        statusAtual: g.ultUnidade ? 'Em acompanhamento na unidade' : 'Sem atendimento recente na unidade',
        dataSolicitacao: g.ultUnidade,
        atividades,
        doctorName: recente?.medico ?? null,
        diagnosisName: recente?.diag ?? null,
      };
    });

    return { data, total };
  } finally {
    if (conn) {
      try {
        await conn.close();
      } catch {
        /* ignore */
      }
    }
  }
}


// ─── Outras Especialidades: busca pelo número do atendimento ────────────────
// Mesmo fluxo da aba Pacientes: a enfermagem digita o atendimento e o sistema
// puxa paciente, prontuário, CID/diagnóstico, médico e especialidade do MV.
export type AtendimentoOutrasEspMV = {
  atendimento: string;
  paciente: string;
  cd_paciente: string | null;
  dt_nascimento: string | null;
  cd_cid: string | null;
  diagnostico: string | null;
  medico: string | null;
  especialidade: string | null;
  dt_atendimento: string | null;
  proximo_agendamento: string | null;
};

const QUERY_ATENDIMENTO_OUTRAS_ESP = [
  'SELECT',
  '  A.CD_ATENDIMENTO,',
  '  P.NM_PACIENTE,',
  '  P.CD_PACIENTE,',
  "  TO_CHAR(P.DT_NASCIMENTO, 'YYYY-MM-DD') AS DT_NASCIMENTO,",
  '  A.CD_CID,',
  '  C.DS_CID AS DIAGNOSTICO,',
  '  TRIM(PR.NM_PRESTADOR) AS MEDICO,',
  '  ES.DS_ESPECIALID AS ESPECIALIDADE,',
  "  TO_CHAR(A.DT_ATENDIMENTO, 'YYYY-MM-DD') AS DT_ATENDIMENTO",
  'FROM DBAMV.ATENDIME A',
  'JOIN DBAMV.PACIENTE P ON P.CD_PACIENTE = A.CD_PACIENTE',
  'LEFT JOIN DBAMV.CID C ON C.CD_CID = A.CD_CID',
  'LEFT JOIN DBAMV.PRESTADOR PR ON PR.CD_PRESTADOR = A.CD_PRESTADOR',
  'LEFT JOIN DBAMV.ESPECIALID ES ON ES.CD_ESPECIALID = A.CD_ESPECIALID',
  'WHERE A.CD_ATENDIMENTO = :nratend',
  'FETCH FIRST 1 ROWS ONLY',
].join('\n');

const QUERY_PROXIMO_AGENDAMENTO = [
  "SELECT TO_CHAR(MIN(IT.HR_AGENDA), 'YYYY-MM-DD HH24:MI') AS PROXIMO",
  'FROM DBAMV.IT_AGENDA_CENTRAL IT',
  'WHERE IT.CD_PACIENTE = :cdpac',
  '  AND IT.HR_AGENDA >= SYSDATE',
].join('\n');

export async function buscarAtendimentoOutrasEspMV(
  nrAtendimento: string | number,
): Promise<AtendimentoOutrasEspMV | null> {
  const atendimentoLimpo = String(nrAtendimento).trim().replace(/\D/g, '');
  if (!atendimentoLimpo || atendimentoLimpo.length > 20) return null;

  const poolRef = await getOraclePool();
  let conn: oracledb.Connection | undefined;

  try {
    conn = await poolRef.getConnection();

    const result = await conn.execute<{
      CD_ATENDIMENTO: number;
      NM_PACIENTE: string;
      CD_PACIENTE: number | null;
      DT_NASCIMENTO: string | null;
      CD_CID: string | null;
      DIAGNOSTICO: string | null;
      MEDICO: string | null;
      ESPECIALIDADE: string | null;
      DT_ATENDIMENTO: string | null;
    }>(
      QUERY_ATENDIMENTO_OUTRAS_ESP,
      { nratend: Number(atendimentoLimpo) },
      { outFormat: oracledb.OUT_FORMAT_OBJECT },
    );

    if (!result.rows || result.rows.length === 0) return null;
    const row = result.rows[0];

    // Próximo agendamento (agenda central) é só complemento: se falhar,
    // a busca do atendimento continua funcionando.
    let proximo: string | null = null;
    if (row.CD_PACIENTE) {
      try {
        const ag = await conn.execute<{ PROXIMO: string | null }>(
          QUERY_PROXIMO_AGENDAMENTO,
          { cdpac: Number(row.CD_PACIENTE) },
          { outFormat: oracledb.OUT_FORMAT_OBJECT },
        );
        proximo = ag.rows?.[0]?.PROXIMO ?? null;
      } catch (err) {
        logger.warn('[OUTRAS-ESPECIALIDADES] Falha ao consultar próximo agendamento', {
          msg: (err as Error).message,
        });
      }
    }

    return {
      atendimento: String(row.CD_ATENDIMENTO),
      paciente: row.NM_PACIENTE || '',
      cd_paciente: row.CD_PACIENTE ? String(row.CD_PACIENTE) : null,
      dt_nascimento: row.DT_NASCIMENTO || null,
      cd_cid: row.CD_CID ? String(row.CD_CID).trim() : null,
      diagnostico: row.DIAGNOSTICO || null,
      medico: row.MEDICO || null,
      especialidade: row.ESPECIALIDADE || null,
      dt_atendimento: row.DT_ATENDIMENTO || null,
      proximo_agendamento: proximo,
    };
  } finally {
    if (conn) {
      try {
        await conn.close();
      } catch {
        /* ignore */
      }
    }
  }
}
