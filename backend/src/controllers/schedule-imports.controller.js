import * as service from '../services/schedule-imports.service.js';

export async function list(req, res) {
  const { sectorId, referenceMonth } = req.query;
  res.json({ imports: await service.list(req.user, { sectorId, referenceMonth }) });
}

export async function create(req, res) {
  res.status(201).json({ imported: await service.importMonthly(req.user, { ...req.body, file: req.file }) });
}

export async function template(_req, res) {
  const buffer = await service.createTemplate();
  res.set('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.set('Content-Disposition', 'attachment; filename="modelo-escala-mensal.xlsx"');
  res.send(buffer);
}
