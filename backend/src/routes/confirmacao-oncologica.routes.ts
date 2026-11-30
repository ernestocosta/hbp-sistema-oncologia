import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/connection';
import { authenticate } from '../middleware/authenticate';
import { requireRole } from '../middleware/authorize';
import { asyncHandler } from '../utils/async-handler';
import { auditService } from '../services/audit.service';
import { buscarAgendaOncologicaDoDia } from '../services/oracle-mv.service';

const router = Router();
router.use(authenticate);

const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;

function hojeISO(): string {
const d = new Date();
return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// GET /api/confirmacao-oncologica?data=YYYY-MM-DD
// Agenda oncologica do dia direto do MV SOUL (item 4.1 da spec GLPI #39422),
// mesclada com o status confirmado pela enfermagem (gravado no Postgres - o
// MV SOUL nao tem campo pra isso). Sincroniza a cada consulta: pacientes
// incluidos/remarcados/removidos no MV SOUL ja aparecem certo na proxima
// atualizacao (item 4.1), seja pelo polling automatico do front ou pelo
// botao "Atualizar agenda".
router.get('/', asyncHandler(async (req, res) => {
const dataPedida = REGEX_DATA.test((req.query.data as string) || '') ? (req.query.data as string) : hojeISO();

const linhas = await buscarAgendaOncologicaDoDia(dataPedida);
const ids = linhas.map((l) => l.cd_agendamento_oncologico);

const confirmacoes = ids.length
? await db('confirmacao_oncologica').whereIn('cd_agendamento_oncologico', ids)
: [];
const porId = new Map(confirmacoes.map((c) => [Number(c.cd_agendamento_oncologico), c]));

const agenda = linhas.map((l) => {
const c = porId.get(l.cd_agendamento_oncologico);
return {
id: l.cd_agendamento_oncologico,
inicio: l.dh_inicio,
fim: l.dh_final,
boxSala: l.box_sala,
paciente: l.nm_paciente,
status: c?.status ?? 'PENDENTE',
pesoKg: c?.peso_kg != null ? Number(c.peso_kg) : null,
observacao: c?.observacao ?? null,
atualizadoEm: c?.updated_at ?? null,
};
});

res.json({ data: dataPedida, hoje: hojeISO(), agenda });
}));

const patchSchema = z.object({
status: z.enum(['CONFIRMADO', 'EM_ESPERA', 'ADIADO', 'PENDENTE']),
pesoKg: z.number().nullable().optional(),
observacao: z.string().nullable().optional(),
});

// PATCH /api/confirmacao-oncologica/:cdAgendamento - enfermagem confirma /
// coloca em espera / adia (item 4.2). So editor/admin gravam.
router.patch('/:cdAgendamento', requireRole('editor'), asyncHandler(async (req, res) => {
const cdAgendamento = Number(req.params.cdAgendamento);
if (!Number.isInteger(cdAgendamento)) {
res.status(400).json({ error: 'Id do agendamento invalido.' });
return;
}
const data = patchSchema.parse(req.body);

const antes = await db('confirmacao_oncologica').where({ cd_agendamento_oncologico: cdAgendamento }).first();
  if (data.status === 'PENDENTE') {
      if (antes) {
          await db('confirmacao_oncologica').where({ cd_agendamento_oncologico: cdAgendamento }).del();
          await auditService.log({
              req,
              tableName: 'confirmacao_oncologica',
              recordId: antes.id,
              action: 'DELETE',
              oldValue: antes,
              newValue: undefined,
          });
      }
      res.json({
          cd_agendamento_oncologico: cdAgendamento,
          status: 'PENDENTE',
          peso_kg: null,
          observacao: null,
      });
      return;
  }

const [row] = await db('confirmacao_oncologica')
.insert({
cd_agendamento_oncologico: cdAgendamento,
status: data.status,
peso_kg: data.pesoKg ?? null,
observacao: data.observacao ?? null,
updated_by: req.auth?.sub ?? null,
})
.onConflict('cd_agendamento_oncologico')
.merge({
status: data.status,
peso_kg: data.pesoKg ?? null,
observacao: data.observacao ?? null,
updated_by: req.auth?.sub ?? null,
updated_at: db.fn.now(),
})
.returning('*');

await auditService.log({
req,
tableName: 'confirmacao_oncologica',
recordId: row.id,
action: antes ? 'UPDATE' : 'INSERT',
oldValue: antes ?? undefined,
newValue: row,
});

res.json(row);
}));

export default router;
