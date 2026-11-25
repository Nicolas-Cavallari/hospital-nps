import ExcelJS from 'exceljs';
import { withTransaction, getPool } from '../config/db.js';
import { forbidden, badRequest } from '../utils/http-error.js';
import { hasPermission } from '../config/permissions.js';
import * as repository from '../repositories/schedule-imports.repository.js';

const normalize = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

function dateCell(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000);
    return date.toISOString().slice(0, 10);
  }
  if (value && typeof value === 'object' && value.result !== undefined) return dateCell(value.result);
  const text = String(value ?? '').trim();
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (match) {
    const parsed = new Date(`${text}T00:00:00Z`);
    if (Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === text) return text;
  }
  match = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(text);
  if (match) {
    const iso = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
    const parsed = new Date(`${iso}T00:00:00Z`);
    if (Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === iso) return iso;
  }
  return null;
}

async function parseWorkbook(file, referenceMonth, sectorId, db) {
  const workbook = new ExcelJS.Workbook();
  try { await workbook.xlsx.load(file.buffer); }
  catch { throw badRequest('O arquivo não é uma planilha .xlsx válida ou está corrompido.'); }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw badRequest('A planilha não contém uma aba para importar.');
  if (sheet.rowCount > 1502) throw badRequest('A planilha excede o limite de 1.500 registros.');
  const header = sheet.getRow(1).values.slice(1).map(normalize);
  const indexes = { data: header.indexOf('data'), turno: header.indexOf('turno'), equipe: header.indexOf('equipe') };
  if (Object.values(indexes).some((index) => index < 0) || header.length !== 3) {
    throw badRequest('Use o modelo com exatamente estas colunas: Data, Turno e Equipe.');
  }
  const { rows: teams } = await (db ?? getPool()).query(
    `select t.id, t.name, t.shift_id, sh.name as shift_name
       from public.teams t join public.shifts sh on sh.id = t.shift_id
      where t.sector_id = $1 and t.is_active and sh.is_active`, [sectorId],
  );
  const teamByPair = new Map(teams.map((team) => [`${normalize(team.shift_name)}|${normalize(team.name)}`, team]));
  const seen = new Set();
  const entries = [];
  const [year, month] = referenceMonth.split('-').map(Number);
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    if (row.values.slice(1).every((value) => value === null || value === undefined || String(value).trim() === '')) continue;
    const workDate = dateCell(row.getCell(indexes.data + 1).value);
    const shiftName = normalize(row.getCell(indexes.turno + 1).text || row.getCell(indexes.turno + 1).value);
    const teamName = normalize(row.getCell(indexes.equipe + 1).text || row.getCell(indexes.equipe + 1).value);
    if (!workDate || Number(workDate.slice(0, 4)) !== year || Number(workDate.slice(5, 7)) !== month) {
      throw badRequest(`Data inválida ou fora do mês de referência na linha ${rowNumber}.`);
    }
    const team = teamByPair.get(`${shiftName}|${teamName}`);
    if (!team) throw badRequest(`Turno/equipe não encontrados ou inativos na linha ${rowNumber}.`);
    const key = `${workDate}|${team.shift_id}`;
    if (seen.has(key)) throw badRequest(`Data e turno duplicados na linha ${rowNumber}.`);
    seen.add(key);
    entries.push({ workDate, shiftId: team.shift_id, teamId: team.id });
  }
  if (!entries.length) throw badRequest('A planilha não contém registros válidos para importar.');
  return entries;
}

export async function list(user, filters) {
  if (!hasPermission(user, 'teams-shifts:manage')) throw forbidden();
  return repository.listImports(filters);
}

export async function importMonthly(user, { sectorId, referenceMonth, file }) {
  if (!hasPermission(user, 'teams-shifts:manage')) throw forbidden();
  if (!/^[0-9a-f-]{36}$/i.test(sectorId ?? '')) throw badRequest('Selecione um setor válido.');
  if (!monthPattern.test(referenceMonth ?? '')) throw badRequest('Informe um mês de referência válido.');
  if (!file || !file.buffer || !file.originalname.toLowerCase().endsWith('.xlsx')) throw badRequest('Selecione uma planilha Excel (.xlsx).');
  return withTransaction(async (tx) => {
    const { rows: sectors } = await tx.query('select id from public.sectors where id = $1 and is_active', [sectorId]);
    if (!sectors.length) throw badRequest('Setor inválido ou inativo.');
    const entries = await parseWorkbook(file, referenceMonth, sectorId, tx);
    const id = await repository.insertImport({ sectorId, referenceMonth, filename: file.originalname.slice(0, 255), importedBy: user.id, entries }, tx);
    return { id, recordCount: entries.length };
  });
}

export async function createTemplate() {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Escala mensal');
  sheet.addRow(['Data', 'Turno', 'Equipe']);
  sheet.getRow(1).font = { bold: true };
  sheet.getColumn(1).width = 16;
  sheet.getColumn(1).numFmt = 'dd/mm/yyyy';
  sheet.getColumn(2).width = 22;
  sheet.getColumn(3).width = 30;
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

