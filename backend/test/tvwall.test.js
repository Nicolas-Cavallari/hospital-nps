import assert from 'node:assert/strict';
import test from 'node:test';
import { aggregateTvWall } from '../src/services/tvwall.service.js';

const base = { sectorId: 'sector-1', sector: 'Enfermagem', month: '2026-11', count: 1 };

test('TV Wall calcula NPS só com avaliações completas e separa incompletas', () => {
  const scores = [0, 6, 7, 8, 9, 10].map((value) => ({ ...base, kind: 'evaluation', status: 'completed', value }));
  const rows = [
    ...scores,
    { ...base, kind: 'evaluation', status: 'incomplete', value: 10, count: 100 },
    { ...base, kind: 'answer', status: 'completed', isNps: false, value: 3 },
    { ...base, kind: 'answer', status: 'completed', isNps: false, value: 4 },
    { ...base, kind: 'answer', status: 'incomplete', isNps: false, value: 5 },
  ];

  const dashboard = aggregateTvWall({ refreshed_at: '2026-11-24T12:00:00Z', rows });

  assert.deepEqual(dashboard.overview.nps, { total: 6, promoters: 2, passives: 2, detractors: 2, value: 0 });
  assert.equal(dashboard.overview.responses, 6);
  assert.equal(dashboard.overview.incompleteResponses, 100);
  assert.equal(dashboard.overview.rating, 4);
  assert.equal(dashboard.overview.positiveAnswers, 2);
  assert.equal(Math.round(dashboard.overview.positiveRate), 67);
  assert.equal(dashboard.sectors[0].responses, 6);
  assert.equal(dashboard.sectors[0].incompleteResponses, 100);
  assert.equal(dashboard.sectors[0].nps, 0);
  assert.equal(dashboard.sectors[0].rating, 4);
  assert.equal('rows' in dashboard, false, 'não devolve registros individuais');
});
