import { withTransaction } from '../config/db.js';
import { hasPermission, sectorScope } from '../config/permissions.js';
import * as managementRepository from '../repositories/management.repository.js';
import * as sectorsRepository from '../repositories/sectors.repository.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/http-error.js';
import { uuidSchema } from '../validators/common.js';
import { toSector } from './user.mapper.js';

const asSector = (row) => ({ ...toSector(row) });
const asShift = (row) => ({ id: row.id, name: row.name, startTime: String(row.start_time).slice(0, 5), endTime: String(row.end_time).slice(0, 5), isActive: row.is_active });
const asTeam = (row) => ({ id: row.id, name: row.name, sectorId: row.sector_id, shiftId: row.shift_id, sectorName: row.sector_name, shiftName: row.shift_name, isActive: row.is_active });
const asQuestion = (row) => ({ id: row.id, sectorId: row.sector_id, sectorName: row.sector_name, isNps: row.is_nps, text: row.text, description: row.description, isRequired: row.is_required, isActive: row.is_active, position: row.position, options: row.options });

function handleDatabaseError(error, label) {
  if (error.code === '23505') throw conflict(`Já existe um registro com esse nome ou identificador de ${label}.`);
  if (error.code === '23503') throw badRequest('Setor, turno ou pergunta relacionado não encontrado.');
  if (error.code === '23514') throw badRequest('Os dados informados não atendem às regras do cadastro.');
  if (error.code === '23502') throw badRequest('Preencha os campos obrigatórios.');
  throw error;
}

function requireSuperAdmin(user) {
  if (!hasPermission(user, 'users:manage')) throw forbidden();
}

function questionScope(user) {
  const scope = sectorScope(user, { allPermission: 'questions:manage:all', ownPermission: 'questions:manage:own' });
  if (!scope) throw forbidden();
  return scope;
}

export async function createSector(user, input) {
  requireSuperAdmin(user);
  try { return asSector(await sectorsRepository.insert(input)); }
  catch (error) { handleDatabaseError(error, 'setor'); }
}

export async function updateSector(user, id, input) {
  requireSuperAdmin(user);
  if (!uuidSchema.safeParse(id).success) throw notFound();
  try {
    const row = await sectorsRepository.update(id, input);
    if (!row) throw notFound();
    return asSector(row);
  } catch (error) { handleDatabaseError(error, 'setor'); }
}

export async function listShifts(user) {
  requireSuperAdmin(user);
  return (await managementRepository.listShifts()).map(asShift);
}

export async function createShift(user, input) {
  requireSuperAdmin(user);
  try { return asShift(await managementRepository.insertShift(input)); }
  catch (error) { handleDatabaseError(error, 'turno'); }
}

export async function updateShift(user, id, input) {
  requireSuperAdmin(user);
  if (!uuidSchema.safeParse(id).success) throw notFound();
  try {
    const row = await managementRepository.updateShift(id, input);
    if (!row) throw notFound();
    return asShift(row);
  } catch (error) { handleDatabaseError(error, 'turno'); }
}

export async function listTeams(user) {
  requireSuperAdmin(user);
  return (await managementRepository.listTeams()).map(asTeam);
}

export async function createTeam(user, input) {
  requireSuperAdmin(user);
  try { return asTeam(await managementRepository.insertTeam(input)); }
  catch (error) { handleDatabaseError(error, 'equipe'); }
}

export async function updateTeam(user, id, input) {
  requireSuperAdmin(user);
  if (!uuidSchema.safeParse(id).success) throw notFound();
  try {
    const row = await managementRepository.updateTeam(id, input);
    if (!row) throw notFound();
    return asTeam(row);
  } catch (error) { handleDatabaseError(error, 'equipe'); }
}

export async function listQuestions(user) {
  const scope = questionScope(user);
  return (await managementRepository.listQuestions(scope)).map(asQuestion);
}

function ensureQuestionInScope(question, scope) {
  if (!question || (!scope.all && question.sector_id !== scope.sectorId)) throw notFound();
}

export async function createQuestion(user, input) {
  const scope = questionScope(user);
  if (input.isNps && !scope.all) throw forbidden();
  if (!scope.all && input.sectorId !== scope.sectorId) throw forbidden();
  try {
    return await withTransaction(async (tx) => {
      const question = await managementRepository.insertQuestion(input, tx);
      await managementRepository.saveOptions(question.id, input.options, tx);
      return asQuestion(await managementRepository.findQuestion(question.id, tx));
    });
  } catch (error) { handleDatabaseError(error, 'pergunta'); }
}

export async function updateQuestion(user, id, input) {
  const scope = questionScope(user);
  if (!uuidSchema.safeParse(id).success) throw notFound();
  try {
    return await withTransaction(async (tx) => {
      const current = await managementRepository.findQuestion(id, tx);
      ensureQuestionInScope(current, scope);
      if (current.is_nps && !scope.all) throw forbidden();
      if (input.isNps !== current.is_nps) throw badRequest('O tipo e o escopo da pergunta não podem ser alterados.');
      if (current.is_nps && current.is_active && !input.isActive) throw badRequest('A pergunta NPS global deve permanecer ativa; edite o texto para atualizá-la.');
      const question = await managementRepository.updateQuestion(id, input, tx);
      return asQuestion(await managementRepository.findQuestion(id, tx));
    });
  } catch (error) { handleDatabaseError(error, 'pergunta'); }
}
