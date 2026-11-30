import type { Knex } from 'knex';

const DIAGNOSES = [
  { name: 'Câncer de mama', cid: 'C50' },
  { name: 'Câncer de pulmão', cid: 'C34' },
  { name: 'Câncer colorretal', cid: 'C18-C20' },
  { name: 'Câncer de próstata', cid: 'C61' },
  { name: 'Leucemia mieloide aguda', cid: 'C92.0' },
  { name: 'Linfoma não Hodgkin', cid: 'C85' },
];

const PROTOCOLS = [
  { name: 'AC-T (Doxorrubicina + Ciclofosfamida → Paclitaxel)', total_cycles: 8 },
  { name: 'FOLFOX', total_cycles: 12 },
  { name: 'FOLFIRI', total_cycles: 12 },
  { name: 'CHOP', total_cycles: 6 },
  { name: 'R-CHOP', total_cycles: 6 },
  { name: 'Carboplatina + Paclitaxel', total_cycles: 6 },
];

export async function seed(knex: Knex): Promise<void> {
  for (const d of DIAGNOSES) {
    const exists = await knex('diagnoses').whereRaw('lower(name) = lower(?)', [d.name]).whereNull('deleted_at').first();
    if (!exists) await knex('diagnoses').insert(d);
  }
  for (const p of PROTOCOLS) {
    const exists = await knex('protocols').whereRaw('lower(name) = lower(?)', [p.name]).whereNull('deleted_at').first();
    if (!exists) await knex('protocols').insert(p);
  }
}
