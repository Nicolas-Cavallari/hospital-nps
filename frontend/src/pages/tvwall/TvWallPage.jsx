import { useCallback, useEffect, useState } from 'react';
import { LogOut, RefreshCw } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext.jsx';
import Logo from '../../components/brand/Logo.jsx';
import { request } from '../../services/api.js';
import './tvwall.css';

const REFRESH_MS = 8 * 60 * 60 * 1000;
const number = (value, digits = 1) => value == null ? '—' : value.toLocaleString('pt-BR', { maximumFractionDigits: digits });
const percent = (value) => value == null ? '—' : `${Math.round(value)}%`;

export default function TvWallPage() {
  const { signOut } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [lastChecked, setLastChecked] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await request('GET', '/api/tv-wall');
      if (!result.ok) setError(result.body?.error ?? 'Não foi possível carregar os indicadores.');
      else setData(result.body);
    } catch {
      setError('Não foi possível conectar ao servidor.');
    } finally {
      setLastChecked(new Date()); setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const timer = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  const updatedAt = data?.refreshedAt ? new Date(data.refreshedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—';
  const monthLabel = data?.month ? new Date(`${data.month}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : 'Sem período';
  const updatedDate = lastChecked?.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  return <main className="tvwall">
    <header className="tvwall__header">
      <div className="tvwall__identity"><div className="tvwall__logo"><Logo /></div><div><p className="tvwall__eyebrow">Experiência do paciente</p><h1>Indicadores gerais do hospital</h1><p>{monthLabel}</p></div></div>
      <div className="tvwall__header-actions"><span className="tvwall__updated"><i />Snapshot {updatedAt}</span><button type="button" onClick={load} disabled={loading} aria-label="Atualizar agora"><RefreshCw size={18} /></button><button type="button" onClick={signOut} aria-label="Sair"><LogOut size={18} /></button></div>
    </header>
    {error && <div className="tvwall__message" role="alert">{error}<button type="button" onClick={load}>Tentar novamente</button></div>}
    {loading && !data && <div className="tvwall__message" role="status">Carregando indicadores agregados…</div>}
    {data && <>
      <section className="tvwall__metrics" aria-label="Indicadores do hospital">
        <Metric label="Avaliação média" value={`${number(data.overview.rating)} / 5`} />
        <Metric label="NPS" value={number(data.overview.nps.value, 0)} detail={`${data.overview.nps.promoters} promotores · ${data.overview.nps.passives} neutros · ${data.overview.nps.detractors} detratores`} />
        <Metric label="Respostas completas" value={number(data.overview.responses, 0)} detail={`${number(data.overview.incompleteResponses, 0)} incompletas, separadas`} />
        <Metric label="Avaliações positivas" value={percent(data.overview.positiveRate)} detail={`${number(data.overview.positiveAnswers, 0)} notas 4 ou 5 na escala 1–5`} />
      </section>
      <section className="tvwall__visuals">
        <article className="tvwall__panel"><header><div><h2>Evolução do NPS</h2><p>Últimos seis meses • avaliações completas</p></div></header><Trend data={data.trend} /></article>
        <article className="tvwall__panel"><header><div><h2>Indicadores por setor</h2><p>Média das respostas na escala 1–5</p></div></header><div className="tvwall__sectors">{data.sectors.length ? data.sectors.map((sector, index) => <div className="tvwall__sector" key={sector.id}><span>{index + 1}</span><strong>{sector.name}</strong><div className="tvwall__track"><i style={{ width: `${Math.max(0, Math.min(100, (sector.rating ?? 0) * 20))}%` }} /></div><b>{number(sector.rating)}</b></div>) : <p className="tvwall__empty">Ainda não há avaliações completas por setor.</p>}</div></article>
      </section>
      <section className="tvwall__highlights" aria-label="Indicadores complementares">
        <article><span>Avaliações positivas</span><strong>{percent(data.overview.positiveRate)}</strong><p>Notas 4 e 5 nas perguntas de escala 1–5</p></article>
        <article><span>Distribuição do NPS</span><strong>{data.overview.nps.promoters} / {data.overview.nps.total}</strong><p>Promotores • neutros {data.overview.nps.passives} • detratores {data.overview.nps.detractors}</p></article>
      </section>
    </>}
    <footer className="tvwall__footer"><span>Painel restrito • Exibe somente indicadores agregados, sem nomes, contatos ou mensagens.</span><span>Atualização automática a cada 8 horas{updatedDate ? ` • Verificado ${updatedDate}` : ''}</span></footer>
  </main>;
}

function Metric({ label, value, detail }) {
  return <article className="tvwall__metric"><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</article>;
}

function Trend({ data }) {
  if (!data.length) return <p className="tvwall__empty">Sem dados de NPS para mostrar a evolução.</p>;
  const x = (index) => data.length === 1 ? 360 : 36 + index * (648 / (data.length - 1));
  const y = (value) => 22 + ((100 - value) / 200) * 145;
  const path = data.map((point, index) => `${index ? 'L' : 'M'} ${x(index)} ${y(point.nps ?? 0)}`).join(' ');
  return <svg className="tvwall__chart" viewBox="0 0 720 205" role="img" aria-label="Evolução mensal do NPS hospitalar">
    {[-100, 0, 100].map((value) => <g key={value}><line x1="36" x2="684" y1={y(value)} y2={y(value)} /><text x="0" y={y(value) + 4}>{value}</text></g>)}
    <path d={path} />
    {data.map((point, index) => <g key={point.month}><circle cx={x(index)} cy={y(point.nps ?? 0)} r="5" /><text className="tvwall__chart-value" x={x(index)} y={y(point.nps ?? 0) - 12} textAnchor="middle">{point.nps ?? '—'}</text><text x={x(index)} y="198" textAnchor="middle">{new Date(`${point.month}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'short' })}</text></g>)}
  </svg>;
}
