import { getPool } from '../config/db.js';

const run = (db) => db ?? getPool();
let missingMigrationWarningLogged = false;

export async function listImports({ sectorId, referenceMonth } = {}) {
  const params = [];
  const where = [];
  if (sectorId) { params.push(sectorId); where.push(`i.sector_id = $${params.length}`); }
  if (referenceMonth) { params.push(`${referenceMonth}-01`); where.push(`i.reference_month = $${params.length}::date`); }
  const { rows } = await run().query(
    `select i.id, i.sector_id, s.name as sector_name, i.reference_month, i.original_filename,
            i.record_count, i.imported_at, u.full_name as imported_by,
            case when i.id = first_value(i.id) over (partition by i.sector_id, i.reference_month order by i.imported_at desc, i.id desc)
                 then 'Concluída' else 'Histórico' end as status
       from public.schedule_imports i join public.sectors s on s.id = i.sector_id
       join public.users u on u.id = i.imported_by
      ${where.length ? `where ${where.join(' and ')}` : ''}
      order by i.reference_month desc, i.imported_at desc`, params,
  );
  return rows;
}

export async function insertImport({ sectorId, referenceMonth, filename, importedBy, entries }, db) {
  const { rows: [importRow] } = await run(db).query(
    `insert into public.schedule_imports(sector_id, reference_month, original_filename, record_count, imported_by)
     values ($1, $2::date, $3, $4, $5) returning id`,
    [sectorId, `${referenceMonth}-01`, filename, entries.length, importedBy],
  );
  for (const entry of entries) {
    await run(db).query(
      `insert into public.schedule_import_entries(import_id, sector_id, work_date, shift_id, team_id)
       values ($1, $2, $3::date, $4, $5)`,
      [importRow.id, sectorId, entry.workDate, entry.shiftId, entry.teamId],
    );
  }
  await run(db).query(
    `update public.evaluations e set team_id = ent.team_id
      from public.schedule_import_entries ent
     where ent.import_id = $1 and e.sector_id = ent.sector_id
       and e.visit_date = ent.work_date and e.shift_id = ent.shift_id and e.team_id is null`,
    [importRow.id],
  );
  return importRow.id;
}

export async function findScheduledTeam(sectorId, workDate, shiftId, db) {
  try {
    const { rows } = await run(db).query(
      `select ent.team_id
         from public.schedule_import_entries ent
         join public.schedule_imports i on i.id = ent.import_id
        where ent.sector_id = $1 and ent.work_date = $2::date and ent.shift_id = $3
          and i.id = (select latest.id from public.schedule_imports latest
                       where latest.sector_id = $1 and latest.reference_month = date_trunc('month', $2::date)::date
                       order by latest.imported_at desc, latest.id desc limit 1)
        limit 1`, [sectorId, workDate, shiftId],
    );
    return rows[0]?.team_id ?? null;
  } catch (error) {
    // Permite atualizar o backend antes de aplicar a migração sem interromper a pesquisa pública.
    if (error.code !== '42P01') throw error;
    if (!missingMigrationWarningLogged) {
      console.warn('[escala] tabelas de escala mensal ausentes; usando a atribuição padrão de equipes até aplicar a migração.');
      missingMigrationWarningLogged = true;
    }
    return null;
  }
}
