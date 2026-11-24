import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import AdminLayout from '../../components/layout/AdminLayout.jsx';
import { request } from '../../services/api.js';
import { downloadXlsx } from '../../services/xlsxExport.js';
import './reports.css';

const makeQuery = (filters) => {
  const query = new URLSearchParams();
  for (const key of ['month', 'sectorId', 'shiftId', 'teamId']) if (filters[key]) query.set(key, filters[key]);
  return query.size ? `?${query}` : '';
};
const fmt = (value, digits = 1) => value == null ? '—' : value.toLocaleString('pt-BR', { maximumFractionDigits: digits });

export default function ReportsPage() {
  const [data, setData] = useState(null);
  const [filters, setFilters] = useState({ month: '', sectorId: '', shiftId: '', teamId: '', status: '', type: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (nextFilters = filters) => {
    setLoading(true); setError('');
    try {
      const result = await request('GET', `/api/admin/dashboard${makeQuery(nextFilters)}`);
      if (!result.ok) { setError(result.body?.error ?? 'Não foi possível carregar os resultados.'); setData(null); }
      else setData(result.body);
    } catch { setError('Não foi possível conectar ao servidor.'); setData(null); }
    finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { load(); }, []); // initial snapshot load

  const rows = data?.rows ?? [];
  const answerRows = rows.filter((row) => row.kind === 'answer'
    && (filters.status === '' || row.status === filters.status)
    && (filters.type === '' || (filters.type === 'nps' ? row.isNps : !row.isNps)));
  const evaluations = rows.filter((row) => row.kind === 'evaluation' && (filters.status === '' || row.status === filters.status));
  const completed = evaluations.filter((row) => row.status === 'completed').reduce((sum, row) => sum + row.count, 0);
  const incomplete = evaluations.filter((row) => row.status === 'incomplete').reduce((sum, row) => sum + row.count, 0);
  const reportRows = useMemo(() => {
    const groups = new Map();
    for (const row of answerRows) {
      const key = `${row.sectorId}:${row.questionId}`;
      if (!groups.has(key)) groups.set(key, { sector: row.sector, question: row.question, isNps: row.isNps, values: [] });
      groups.get(key).values.push(row);
    }
    return [...groups.values()].map((group) => {
      const scored = group.values.filter((row) => row.value != null);
      const n = group.values.filter((row) => row.status === 'completed').reduce((sum, row) => sum + row.count, 0);
      const u = group.values.filter((row) => row.status === 'incomplete').reduce((sum, row) => sum + row.count, 0);
      if (group.isNps) {
        const completedScores = scored.filter((row) => row.status === 'completed');
        const total = completedScores.reduce((sum, row) => sum + row.count, 0);
        const promoters = completedScores.filter((row) => row.value >= 9).reduce((sum, row) => sum + row.count, 0);
        const detractors = completedScores.filter((row) => row.value <= 6).reduce((sum, row) => sum + row.count, 0);
        return { ...group, completed: n, incomplete: u, total: n + u, indicator: total ? Math.round((promoters - detractors) * 100 / total) : null, positiveRate: null };
      }
      const total = scored.reduce((sum, row) => sum + row.count, 0);
      const positive = scored.filter((row) => row.value >= 4).reduce((sum, row) => sum + row.count, 0);
      const average = total ? scored.reduce((sum, row) => sum + row.value * row.count, 0) / total : null;
      return { ...group, completed: n, incomplete: u, total: n + u, indicator: average, positiveRate: total ? positive * 100 / total : null };
    }).sort((a, b) => a.sector.localeCompare(b.sector) || a.question.localeCompare(b.question));
  }, [answerRows]);

  const exportReport = () => {
    const exportRows = [
      ['Setor', 'Pergunta', 'Tipo', 'Indicador', 'Avaliações completas', 'Respostas incompletas', 'Respostas positivas (%)'],
      ...reportRows.map((row) => [row.sector, row.question, row.isNps ? 'NPS 0–10' : 'Escala 1–5', row.indicator, row.completed, row.incomplete, row.positiveRate]),
    ];
    downloadXlsx('relatorio-experiencia-paciente.xlsx', 'Relatório', exportRows);
  };

  function change(field, value) { setFilters((current) => ({ ...current, [field]: value })); }
  function apply(event) { event.preventDefault(); load(filters); }
  function clearFilters() { const empty = { month: '', sectorId: '', shiftId: '', teamId: '', status: '', type: '' }; setFilters(empty); load(empty); }

  return <AdminLayout title="Relatórios"><div className="reports">
    <header className="reports__heading"><div><p className="eyebrow">Gestão da experiência</p><h1>Relatórios e exportação</h1><p>Prévia dos resultados e exportação Excel conforme as permissões do perfil.</p></div></header>
    <form className="reports__filters" onSubmit={apply}>
      <h2>Filtros do relatório</h2>
      <div className="reports__filter-grid">
        <Filter label="Período"><select value={filters.month} onChange={(event) => change('month', event.target.value)}><option value="">Todos os períodos</option>{(data?.availableMonths ?? []).map((month) => <option key={month} value={month}>{new Date(`${month}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</option>)}</select></Filter>
        {data?.scopeSectorId == null && <Filter label="Setor"><select value={filters.sectorId} onChange={(event) => change('sectorId', event.target.value)}><option value="">Todos autorizados</option>{(data?.sectors ?? []).map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}</select></Filter>}
        <Filter label="Tipo de pergunta"><select value={filters.type} onChange={(event) => change('type', event.target.value)}><option value="">Todos</option><option value="scale">Escala 1–5</option><option value="nps">NPS 0–10</option></select></Filter>
        <Filter label="Turno"><select value={filters.shiftId} onChange={(event) => change('shiftId', event.target.value)}><option value="">Todos</option>{(data?.shifts ?? []).map((shift) => <option key={shift.id} value={shift.id}>{shift.name}</option>)}</select></Filter>
        <Filter label="Equipe"><select value={filters.teamId} onChange={(event) => change('teamId', event.target.value)}><option value="">Todas</option>{(data?.teams ?? []).map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></Filter>
        <Filter label="Situação da avaliação"><select value={filters.status} onChange={(event) => change('status', event.target.value)}><option value="">Completas e incompletas</option><option value="completed">Completas</option><option value="incomplete">Incompletas</option></select></Filter>
      </div>
      <div className="reports__filter-actions"><button type="button" className="reports__clear" onClick={clearFilters}>Limpar filtros</button><button className="reports__primary">Aplicar filtros</button></div>
    </form>
    {error && <div className="reports__notice reports__notice--error" role="alert">{error}<button type="button" onClick={() => load(filters)}>Tentar novamente</button></div>}
    {loading && <div className="reports__notice" role="status">Carregando resultados…</div>}
    {!loading && !error && data && <>
      <section className="reports__export"><FileSpreadsheet size={28} aria-hidden="true" /><div><strong>{fmt(completed, 0)} avaliações completas</strong><p>{fmt(incomplete, 0)} avaliações incompletas • Snapshot de {new Date(data.refreshedAt).toLocaleString('pt-BR')}</p></div><button className="reports__primary" type="button" onClick={exportReport} disabled={!reportRows.length}><Download size={17} />Exportar Excel</button></section>
      <section className="reports__panel"><header><h2>Prévia tabular</h2><p>{reportRows.length} perguntas no recorte selecionado. Escalas consideram respostas registradas; o NPS usa avaliações completas.</p></header><div className="reports__table-wrap"><table><thead><tr><th>Setor</th><th>Pergunta</th><th>Tipo</th><th>Indicador</th><th>Completas</th><th>Incompletas</th><th>Positivas</th></tr></thead><tbody>{reportRows.map((row, index) => <tr key={`${row.sector}-${row.question}-${index}`}><td>{row.sector}</td><th>{row.question}</th><td>{row.isNps ? 'NPS 0–10' : 'Escala 1–5'}</td><td>{row.isNps ? `NPS ${row.indicator ?? '—'}` : `${fmt(row.indicator)} / 5`}</td><td>{fmt(row.completed, 0)}</td><td>{fmt(row.incomplete, 0)}</td><td>{row.positiveRate == null ? '—' : `${Math.round(row.positiveRate)}%`}</td></tr>)}</tbody></table>{!reportRows.length && <p className="reports__empty">Não há respostas para os filtros escolhidos.</p>}</div></section>
      <p className="reports__foot">Respostas incompletas aparecem separadamente. O NPS considera somente avaliações finalizadas; notas 4 e 5 em perguntas 1–5 contam como positivas.</p>
    </>}
  </div></AdminLayout>;
}

function Filter({ label, children }) { return <label className="reports__field"><span>{label}</span>{children}</label>; }
