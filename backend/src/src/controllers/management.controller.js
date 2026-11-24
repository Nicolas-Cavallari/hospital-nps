import * as managementService from '../services/management.service.js';
import { questionCreateSchema, questionUpdateSchema, sectorCreateSchema, sectorUpdateSchema, shiftSchema, shiftUpdateSchema, teamSchema, teamUpdateSchema } from '../validators/management.validator.js';

export async function createSector(req, res) { res.status(201).json({ sector: await managementService.createSector(req.user, sectorCreateSchema.parse(req.body)) }); }
export async function updateSector(req, res) { res.json({ sector: await managementService.updateSector(req.user, req.params.id, sectorUpdateSchema.parse(req.body)) }); }
export async function listShifts(req, res) { res.json({ shifts: await managementService.listShifts(req.user) }); }
export async function createShift(req, res) { res.status(201).json({ shift: await managementService.createShift(req.user, shiftSchema.parse(req.body)) }); }
export async function updateShift(req, res) { res.json({ shift: await managementService.updateShift(req.user, req.params.id, shiftUpdateSchema.parse(req.body)) }); }
export async function listTeams(req, res) { res.json({ teams: await managementService.listTeams(req.user) }); }
export async function createTeam(req, res) { res.status(201).json({ team: await managementService.createTeam(req.user, teamSchema.parse(req.body)) }); }
export async function updateTeam(req, res) { res.json({ team: await managementService.updateTeam(req.user, req.params.id, teamUpdateSchema.parse(req.body)) }); }
export async function listQuestions(req, res) { res.json({ questions: await managementService.listQuestions(req.user) }); }
export async function createQuestion(req, res) { res.status(201).json({ question: await managementService.createQuestion(req.user, questionCreateSchema.parse(req.body)) }); }
export async function updateQuestion(req, res) { res.json({ question: await managementService.updateQuestion(req.user, req.params.id, questionUpdateSchema.parse(req.body)) }); }
