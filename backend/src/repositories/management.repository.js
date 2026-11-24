import { getPool } from '../config/db.js';

const run = (db) => db ?? getPool();

export async function listShifts(db) {
  return (await run(db).query('select * from public.shifts order by start_time, name')).rows;
}

export async function insertShift(input, db) {
  return (await run(db).query(
    `insert into public.shifts (name, start_time, end_time)
     values ($1, $2, $3) returning *`,
    [input.name, input.startTime, input.endTime],
  )).rows[0];
}

export async function updateShift(id, input, db) {
  return (await run(db).query(
    `update public.shifts set name = $2, start_time = $3, end_time = $4, is_active = $5
     where id = $1 returning *`,
    [id, input.name, input.startTime, input.endTime, input.isActive],
  )).rows[0] ?? null;
}

export async function listTeams(db) {
  return (await run(db).query(
    `select t.*, s.name as sector_name, sh.name as shift_name
       from public.teams t join public.sectors s on s.id = t.sector_id
       join public.shifts sh on sh.id = t.shift_id
      order by s.name, sh.start_time, t.name`,
  )).rows;
}

export async function insertTeam(input, db) {
  return (await run(db).query(
    `insert into public.teams (sector_id, shift_id, name) values ($1, $2, $3)
     returning *`,
    [input.sectorId, input.shiftId, input.name],
  )).rows[0];
}

export async function updateTeam(id, input, db) {
  return (await run(db).query(
    `update public.teams set name = $2, is_active = $3 where id = $1 returning *`,
    [id, input.name, input.isActive],
  )).rows[0] ?? null;
}

const questionSelect = `select q.id, q.sector_id, q.is_nps, q.text, q.description, q.is_required,
       q.is_active, q.position, s.name as sector_name,
       coalesce(jsonb_agg(jsonb_build_object('value', qo.value, 'label', qo.label, 'isActive', qo.is_active)
         order by qo.value) filter (where qo.question_id is not null), '[]'::jsonb) as options
  from public.questions q left join public.sectors s on s.id = q.sector_id
  left join public.question_options qo on qo.question_id = q.id`;

export async function listQuestions({ sectorId, all }, db) {
  const params = [];
  let where = '';
  if (!all) {
    params.push(sectorId);
    where = 'where (q.sector_id = $1 or q.is_nps = true)';
  }
  return (await run(db).query(
    `${questionSelect} ${where} group by q.id, s.name order by q.is_nps desc, s.name, q.position, q.created_at`,
    params,
  )).rows;
}

export async function findQuestion(id, db) {
  return (await run(db).query(`${questionSelect} where q.id = $1 group by q.id, s.name`, [id])).rows[0] ?? null;
}

export async function insertQuestion(input, db) {
  return (await run(db).query(
    `insert into public.questions (sector_id, is_nps, text, description, is_required, position)
     values ($1, $2, $3, $4, $5, $6) returning *`,
    [input.sectorId ?? null, input.isNps, input.text, input.description ?? null, input.isRequired, input.position],
  )).rows[0];
}

export async function updateQuestion(id, input, db) {
  return (await run(db).query(
    `update public.questions set text = $2, description = $3, is_required = $4,
       is_active = $5, position = $6 where id = $1 returning *`,
    [id, input.text, input.description ?? null, input.isRequired, input.isActive, input.position],
  )).rows[0] ?? null;
}

export async function saveOptions(questionId, options, db) {
  const values = options.map((option) => option.value);
  for (const option of options) {
    await run(db).query(
      `insert into public.question_options (question_id, value, label, is_active)
       values ($1, $2, $3, true)
       on conflict (question_id, value) do update set label = excluded.label, is_active = true`,
      [questionId, option.value, option.label ?? null],
    );
  }
  await run(db).query(
    `update public.question_options set is_active = false
      where question_id = $1 and not (value = any($2::smallint[]))`,
    [questionId, values],
  );
}
