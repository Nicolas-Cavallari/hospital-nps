import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, ShieldCheck } from 'lucide-react';
import AdminLayout from '../../components/layout/AdminLayout.jsx';
import { request } from '../../services/api.js';
import './management.css';

export default function SettingsPage() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    request('GET', '/api/admin/settings').then((result) => {
      if (!active) return;
      if (!result.ok) setError(result.body?.error ?? 'Não foi possível carregar as configurações.');
      else setUrl(result.body.settings?.privacyPolicyUrl ?? '');
    }).catch(() => active && setError('Não foi possível conectar ao servidor.'))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  async function save(event) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    const result = await request('PUT', '/api/admin/settings/privacy-policy-url', { url: url.trim() });
    setSaving(false);
    if (!result.ok) { setError(result.body?.error ?? 'Não foi possível salvar o link.'); return; }
    setUrl(result.body.settings.privacyPolicyUrl ?? '');
    setNotice('Link da política de privacidade atualizado.');
  }

  return <AdminLayout title="Configurações"><div className="management">
    <header className="management__heading"><div><p className="eyebrow">Administração do sistema</p><h1>Configurações</h1><p>Preferências gerais da pesquisa pública.</p></div></header>
    {error && <div className="management__notice management__notice--error" role="alert">{error}</div>}
    {notice && <div className="management__notice" role="status"><CheckCircle2 size={18} aria-hidden="true" />{notice}</div>}
    <section className="management__editor">
      <div><h2>Política de privacidade</h2><p className="management__help">Este link aparece para o paciente quando ele solicita contato com a Ouvidoria.</p></div>
      {loading ? <p role="status">Carregando configurações…</p> : <form className="management__settings-form" onSubmit={save}>
        <label className="management__field"><span>URL da política</span><input type="url" required maxLength="2048" placeholder="https://hospital.example/politica-de-privacidade" value={url} onChange={(event) => setUrl(event.target.value)} /></label>
        {url && <a className="management__external" href={url} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" />Abrir link em nova aba</a>}
        <div className="management__notice"><ShieldCheck size={18} aria-hidden="true" />Somente Super Admin pode alterar esta configuração.</div>
        <div className="management__actions"><button className="management__primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar configuração'}</button></div>
      </form>}
    </section>
  </div></AdminLayout>;
}
