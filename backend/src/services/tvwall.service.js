import * as dashboardRepository from '../repositories/dashboard.repository.js';
import { HttpError } from '../utils/http-error.js';

function nps(rows) {
  const evaluations = rows.filter((row) => row.kind === 'evaluation' && row.status === 'completed' && row.value != null);
  const counts = evaluations.reduce((result, row) => {
    result.total += row.count;
    if (row.value <= 6) result.detractors += row.count;
    else if (row.value <= 8) result.passives += row.count;
    else result.promoters += row.count;
    return result;
  }, { total: 0, promoters: 0, passives: 0, detractors: 0 });
  return { ...counts, value: counts.total ? Math.round((counts.promoters - counts.detractors) * 100 / counts.total) : null };
}

function rating(rows) {
  const answers = rows.filter((row) => row.kind === 'answer' && !row.isNps && row.value != null);
  const total = answers.reduce((sum, row) => sum + row.count, 0);
  return total ? answers.reduce((sum, row) => sum + row.value * row.count, 0) / total : null;
}

function positive(rows) {
  const answers = rows.filter((row) => row.kind === 'answer' && !row.isNps && row.value != null);
  const total = answers.reduce((sum, row) => sum + row.count, 0);
  const positiveAnswers = answers.filter((row) => row.value >= 4).reduce((sum, row) => sum + row.count, 0);
  return { positiveAnswers, positiveRate: total ? positiveAnswers * 100 / total : null };
}

export function aggregateTvWall(snapshot) {
  const rows = snapshot.rows;
  const completed = rows.filter((row) => row.kind === 'evaluation' && row.status === 'completed');
  const incomplete = rows.filter((row) => row.kind === 'evaluation' && row.status === 'incomplete');
  const months = [...new Set(completed.map((row) => row.month))].sort();
  const trend = months.slice(-6).map((month) => ({
    month,
    nps: nps(completed.filter((row) => row.month === month)).value,
  }));
  const sectorIds = [...new Set(rows.filter((row) => row.sectorId).map((row) => row.sectorId))];
  const sectors = sectorIds.map((id) => {
    const sectorRows = completed.filter((row) => row.sectorId === id);
    const sectorIncomplete = incomplete.filter((row) => row.sectorId === id);
    const sectorAllRows = rows.filter((row) => row.sectorId === id);
    return {
      id,
      name: sectorAllRows[0]?.sector,
      responses: sectorRows.reduce((sum, row) => sum + row.count, 0),
      incompleteResponses: sectorIncomplete.reduce((sum, row) => sum + row.count, 0),
      nps: nps(sectorRows).value,
      rating: rating(sectorAllRows),
      positiveRate: positive(sectorAllRows).positiveRate,
    };
  }).sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1));

  return {
    refreshedAt: snapshot.refreshed_at,
    month: months.at(-1) ?? null,
    overview: {
      responses: completed.reduce((sum, row) => sum + row.count, 0),
      incompleteResponses: incomplete.reduce((sum, row) => sum + row.count, 0),
      nps: nps(completed),
      rating: rating(rows),
      ...positive(rows),
    },
    trend,
    sectors,
  };
}

export async function getTvWall() {
  let snapshot;
  try {
    snapshot = await dashboardRepository.latest();
    if (!snapshot) snapshot = await dashboardRepository.refresh();
  } catch (error) {
    if (error.code === '42P01') throw new HttpError(503, 'O painel ainda não foi inicializado. Aplique as migrações e reinicie o servidor.', { code: 'TV_WALL_NOT_READY' });
    throw error;
  }
  return aggregateTvWall(snapshot);
}
