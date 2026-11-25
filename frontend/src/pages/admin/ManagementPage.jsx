import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, ExternalLink, FileSpreadsheet, KeyRound, Pencil, Plus, QrCode, Upload, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../../auth/AuthContext.jsx';
import AdminLayout from '../../components/layout/AdminLayout.jsx';
import { request } from '../../services/api.js';
import './management.css';

const emptyQuestion = { text: '', description: '', sectorId: '', isNps: false, isRequired: false, isActive: true, position: 1 };
const optionsFor = (isNps) => (isNps ? Array.from({ length: 11 }, (_, value) => ({ value, label: null })) : Array.from({ length: 5 }, (_, index) => ({ value: index + 1, label: index === 0 ? 'Muito ruim' : index === 4 ? 'Excelente' : null })));
const roleNames = { super_admin: 'Super Admin', gestor: 'Gestor', ouvidoria: 'Ouvidoria', tv_wall: 'TV Wall' };
const newUser = { username: '', fullName: '', role: 'gestor', sectorId: '' };

export default function ManagementPage({ initialTab = 'sectors' }) {
  const { user } = useAuth();
  const isSuperAdmin = user.role === 'super_admin';
  const [tab, setTab] = useState(isSuperAdmin ? initialTab : 'questions');
  const [data, setData] = useState({ sectors: [], shifts: [], teams: [], questions: [], users: [], scheduleImports: [] });
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [qrSector, setQrSector] = useState(null);

  useEffect(() => { setTab(isSuperAdmin ? initialTab : 'questions'); }, [initialTab, isSuperAdmin]);

  const load = useCallback(async () => {
    const requests = [
      request('GET', '/api/admin/sectors'),
      request('GET', '/api/admin/questions'),
    ];
    if (isSuperAdmin) requests.push(request('GET', '/api/admin/shifts'), request('GET', '/api/admin/teams'), request('GET', '/api/admin/users'), request('GET', '/api/admin/schedule-imports'));
    const results = await Promise.all(requests);
    const failed = results.find((result) => !result.ok);
    if (failed) throw new Error(failed.body?.error ?? 'Não foi possível carregar os cadastros.');
    const next = { sectors: results[0].body.sectors, questions: results[1].body.questions, shifts: [], teams: [], users: [], scheduleImports: [] };
    if (isSuperAdmin) Object.assign(next, { shifts: results[2].body.shifts, teams: results[3].body.teams, users: results[4].body.users, scheduleImports: results[5].body.imports });
    setData(next);
  }, [isSuperAdmin]);

  useEffect(() => { load().catch((reason) => setError(reason.message)); }, [load]);

  const tabs = useMemo(() => isSuperAdmin
    ? [{ id: 'sectors', label: 'Setores' }, { id: 'shifts', label: 'Turnos' }, { id: 'teams', label: 'Equipes' }, { id: 'schedules', label: 'Escalas mensais' }, { id: 'questions', label: 'Perguntas' }, { id: 'users', label: 'Usuários' }]
    : [{ id: 'questions', label: 'Perguntas do setor' }], [isSuperAdmin]);

  function startCreate() {
    setEditId(null); setError(''); setNotice('');
    const defaults = {
      sectors: { name: '', slug: '', isActive: true },
      shifts: { name: '', startTime: '07:00', endTime: '13:00', isActive: true },
      teams: { name: '', sectorId: data.sectors[0]?.id ?? '', shiftId: data.shifts[0]?.id ?? '', isActive: true },
      questions: { ...emptyQuestion, position: Math.max(0, ...data.questions.filter((item) => item.sectorId === (user.sectorId ?? data.sectors.find((sector) => sector.isActive)?.id)).map((item) => item.position)) + 1, sectorId: user.sectorId ?? data.sectors.find((sector) => sector.isActive)?.id ?? '' },
      users: { ...newUser, sectorId: data.sectors.find((sector) => sector.isActive)?.id ?? '' },
    };
    setForm(defaults[tab] ?? {});
  }

  function startEdit(item) {
    setEditId(item.id); setError(''); setNotice(''); setForm({ ...item });
  }

  function cancelEdit() { setEditId(null); setForm({}); setError(''); }

  async function save(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    let path;
    let method;
    let payload = { ...form };
    if (tab === 'sectors') { path = '/api/admin/sectors'; method = editId ? 'PATCH' : 'POST'; if (editId) path += `/${editId}`; }
    else if (tab === 'shifts') { path = '/api/admin/shifts'; method = editId ? 'PATCH' : 'POST'; if (editId) path += `/${editId}`; }
    else if (tab === 'teams') { path = '/api/admin/teams'; method = editId ? 'PATCH' : 'POST'; if (editId) path += `/${editId}`; }
    else if (tab === 'questions') {
      path = '/api/admin/questions'; method = editId ? 'PATCH' : 'POST'; if (editId) path += `/${editId}`;
      if (!editId) payload.options = optionsFor(Boolean(form.isNps));
      if (form.isNps) payload.sectorId = undefined;
      if (editId) payload.isNps = Boolean(form.isNps);
    } else { path = '/api/admin/users'; method = editId ? 'PATCH' : 'POST'; if (editId) path += `/${editId}`; }
    if (tab === 'sectors' && !editId) payload.slug = form.slug.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (tab === 'users' && form.role !== 'gestor') delete payload.sectorId;
    if (editId && tab === 'questions') delete payload.sectorId;
    if (editId && tab === 'teams') { delete payload.sectorId; delete payload.shiftId; }
    if (tab === 'users' && editId) payload = { fullName: form.fullName, ...(form.role === 'gestor' ? { sectorId: form.sectorId } : {}) };
    const result = await request(method, path, payload);
    setBusy(false);
    if (!result.ok) { setError(result.body?.error ?? 'Não foi possível salvar.'); return; }
    if (tab === 'users' && !editId && result.body.temporaryPassword) {
      setNotice(`Usuário criado. Senha temporária (copie agora): ${result.body.temporaryPassword}`);
    } else setNotice('Cadastro salvo.');
    setEditId(null); setForm({});
    try { await load(); } catch (reason) { setError(reason.message); }
  }

  async function toggleActive(kind, item) {
    const action = item.isActive ? 'desativar' : 'reativar';
    if (item.isActive && !window.confirm(`Deseja ${action} este cadastro? O histórico existente será preservado.`)) return;
    const route = { sectors: 'sectors', shifts: 'shifts', teams: 'teams', questions: 'questions', users: 'users' }[kind];
    const body = kind === 'users' ? { isActive: !item.isActive, fullName: item.fullName } : kind === 'questions'
      ? { text: item.text, description: item.description, isRequired: item.isRequired, isActive: !item.isActive, isNps: item.isNps, position: item.position }
      : kind === 'sectors' ? { name: item.name, isActive: !item.isActive }
        : kind === 'shifts' ? { name: item.name, startTime: item.startTime, endTime: item.endTime, isActive: !item.isActive }
          : { name: item.name, isActive: !item.isActive };
    const result = await request('PATCH', `/api/admin/${route}/${item.id}`, body);
    if (!result.ok) { setError(result.body?.error ?? `Não foi possível ${action}.`); return; }
    setNotice(`Cadastro ${item.isActive ? 'desativado' : 'reativado'}.`);
    load().catch((reason) => setError(reason.message));
  }

  async function resetPassword(item) {
    if (!window.confirm(`Gerar uma nova senha temporária para ${item.fullName}?`)) return;
    const result = await request('POST', `/api/admin/users/${item.id}/reset-password`, {});
    if (!result.ok) { setError(result.body?.error ?? 'Não foi possível redefinir a senha.'); return; }
    setNotice(`Senha temporária de ${item.fullName} (copie agora): ${result.body.temporaryPassword}`);
  }

  const heading = tab === 'users' ? 'Usuários e permissões' : tab === 'questions' ? (isSuperAdmin ? 'Perguntas da pesquisa' : 'Perguntas do setor') : 'Cadastros';
  return <AdminLayout title={heading}><div className="management">
    <header className="management__heading"><div><p className="eyebrow">Administração</p><h1>{heading}</h1><p>Cadastros e permissões da experiência do paciente.</p></div></header>
    <nav className="management__tabs" aria-label="Cadastros administrativos">{tabs.map((item) => <button key={item.id} type="button" className={tab === item.id ? 'is-active' : ''} onClick={() => { setTab(item.id); setEditId(null); setForm({}); setNotice(''); setError(''); }}>{item.label}</button>)}</nav>
    {error && <div className="management__notice management__notice--error" role="alert">{error}</div>}
    {notice && <div className="management__notice" role="status"><Check size={18} aria-hidden="true" />{notice}</div>}
    {tab === 'sectors' && <SectorPanel items={data.sectors} form={form} setForm={setForm} editId={editId} onEdit={startEdit} onToggle={(item) => toggleActive('sectors', item)} onCreate={startCreate} onSave={save} onCancel={cancelEdit} onQr={setQrSector} busy={busy} />}
    {tab === 'shifts' && <ShiftPanel items={data.shifts} form={form} setForm={setForm} editId={editId} onEdit={startEdit} onToggle={(item) => toggleActive('shifts', item)} onCreate={startCreate} onSave={save} onCancel={cancelEdit} busy={busy} />}
    {tab === 'teams' && <TeamPanel items={data.teams} sectors={data.sectors} shifts={data.shifts} form={form} setForm={setForm} editId={editId} onEdit={startEdit} onToggle={(item) => toggleActive('teams', item)} onCreate={startCreate} onSave={save} onCancel={cancelEdit} busy={busy} />}
    {tab === 'schedules' && isSuperAdmin && <MonthlySchedulePanel sectors={data.sectors} imports={data.scheduleImports} onImported={async () => { setNotice('Escala importada. As avaliações sem equipe correspondente foram atualizadas.'); await load(); }} setError={setError} setNotice={setNotice} busy={busy} setBusy={setBusy} />}
    {tab === 'questions' && <QuestionPanel items={data.questions} sectors={data.sectors} isSuperAdmin={isSuperAdmin} form={form} setForm={setForm} editId={editId} onEdit={startEdit} onToggle={(item) => toggleActive('questions', item)} onCreate={startCreate} onSave={save} onCancel={cancelEdit} busy={busy} />}
    {tab === 'users' && isSuperAdmin && <UserPanel items={data.users} sectors={data.sectors} form={form} setForm={setForm} editId={editId} onEdit={startEdit} onToggle={(item) => toggleActive('users', item)} onReset={resetPassword} onCreate={startCreate} onSave={save} onCancel={cancelEdit} busy={busy} />}
    {qrSector && <SectorQrDialog sector={qrSector} onClose={() => setQrSector(null)} />}
  </div></AdminLayout>;
}

function Panel({ title, createLabel, onCreate, children }) {
  return <section className="management__panel"><div className="management__panel-heading"><h2>{title}</h2><button type="button" className="management__primary" onClick={onCreate}><Plus size={17} />{createLabel}</button></div>{children}</section>;
}
function Editor({ title, onSave, onCancel, busy, children }) {
  return <form className="management__editor" onSubmit={onSave}><h3>{title}</h3>{children}<div className="management__actions"><button type="button" onClick={onCancel}>Cancelar</button><button className="management__primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</button></div></form>;
}
function Field({ label, children }) { return <label className="management__field"><span>{label}</span>{children}</label>; }
function Status({ active }) { return <span className={`management__status ${active ? 'is-active' : ''}`}>{active ? 'Ativo' : 'Inativo'}</span>; }
function Actions({ onEdit, onToggle, item }) { return <div className="management__row-actions"><button type="button" onClick={onEdit} aria-label="Editar"><Pencil size={16} />Editar</button><button type="button" onClick={() => onToggle(item)}>{item.isActive ? 'Desativar' : 'Reativar'}</button></div>; }

function MonthlySchedulePanel({ sectors, imports, onImported, setError, setNotice, busy, setBusy }) {
  const [sectorId, setSectorId] = useState(sectors.find((sector) => sector.isActive)?.id ?? '');
  const [referenceMonth, setReferenceMonth] = useState(new Date().toISOString().slice(0, 7));
  const [file, setFile] = useState(null);
  const [filterMonth, setFilterMonth] = useState('');
  const [filterSector, setFilterSector] = useState('');
  const visibleImports = imports.filter((item) => (!filterMonth || String(item.reference_month).slice(0, 7) === filterMonth) && (!filterSector || item.sector_id === filterSector));

  async function upload(event) {
    event.preventDefault(); const formElement = event.currentTarget; setBusy(true); setError(''); setNotice('');
    const form = new FormData();
    form.append('sectorId', sectorId);
    form.append('referenceMonth', referenceMonth);
    form.append('file', file);
    try {
      const result = await request('POST', '/api/admin/schedule-imports', form);
      if (!result.ok) { setError(result.body?.error ?? 'Não foi possível importar a escala.'); return; }
      setFile(null);
      formElement.reset();
      await onImported();
    } catch {
      setError('Não foi possível conectar ao servidor para importar a escala.');
    } finally { setBusy(false); }
  }

  return <div className="management__schedule">
    <section className="management__schedule-note"><FileSpreadsheet size={19} /><span>Importe uma escala por setor e mês. Use as colunas Data, Turno e Equipe; a associação considera setor + data + turno. As importações anteriores permanecem no histórico.</span></section>
    <form className="management__panel" onSubmit={upload}>
      <div className="management__panel-heading"><h2>Importar escala mensal</h2><a className="management__download-link" href="/api/admin/schedule-imports/template"><Download size={16} />Baixar modelo Excel</a></div>
      <div className="management__form-grid">
        <Field label="Mês de referência"><input type="month" required value={referenceMonth} onChange={(event) => setReferenceMonth(event.target.value)} /></Field>
        <Field label="Setor"><select required value={sectorId} onChange={(event) => setSectorId(event.target.value)}><option value="">Selecione</option>{sectors.filter((sector) => sector.isActive).map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}</select></Field>
      </div>
      <Field label="Planilha Excel (.xlsx)"><input type="file" required accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => setFile(event.target.files?.[0] ?? null)} /><small>Até 5 MB e 1.500 registros. Cada combinação de data e turno deve aparecer uma vez.</small></Field>
      {file && <p className="management__help">Arquivo selecionado: {file.name}</p>}
      <div className="management__actions"><button className="management__primary" disabled={busy || !sectorId || !file}><Upload size={16} />{busy ? 'Importando…' : 'Importar escala'}</button></div>
    </form>
    <section className="management__panel">
      <div className="management__panel-heading"><h2>Histórico de importações</h2></div>
      <div className="management__form-grid">
        <Field label="Mês"><input type="month" value={filterMonth} onChange={(event) => setFilterMonth(event.target.value)} /></Field>
        <Field label="Setor"><select value={filterSector} onChange={(event) => setFilterSector(event.target.value)}><option value="">Todos os setores</option>{sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}</select></Field>
      </div>
      <Table headers={['Mês', 'Setor', 'Arquivo importado', 'Data da importação', 'Status', 'Registros']} rows={visibleImports.map((item) => <tr key={item.id}><th>{new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${String(item.reference_month).slice(0, 10)}T00:00:00Z`))}</th><td>{item.sector_name}</td><td>{item.original_filename}</td><td>{new Intl.DateTimeFormat('pt-BR').format(new Date(item.imported_at))}</td><td><span className={`management__status ${item.status === 'Concluída' ? 'is-active' : ''}`}>{item.status}</span></td><td>{item.record_count}</td></tr>)} />
      <p className="management__help">A importação mais recente de cada setor/mês é a escala vigente. Uma nova versão substitui a vigente para associação; os registros anteriores ficam preservados no histórico.</p>
    </section>
  </div>;
}

function SectorPanel({ items, form, setForm, editId, onEdit, onToggle, onCreate, onSave, onCancel, onQr, busy }) {
  return <><Panel title="Setores" createLabel="Novo setor" onCreate={onCreate}><Table headers={['Setor', 'URL pública', 'Status', 'Ações']} rows={items.map((item) => <tr key={item.id}><th>{item.name}</th><td><a href={`/pesquisa/${item.slug}`} target="_blank" rel="noreferrer">/pesquisa/{item.slug}</a></td><td><Status active={item.isActive} /></td><td><div className="management__row-actions"><Actions item={item} onEdit={() => onEdit(item)} onToggle={onToggle} /><button type="button" disabled={!item.isActive} onClick={() => onQr(item)}><QrCode size={16} />QR Code</button></div></td></tr>)} /></Panel>
    {(form.name !== undefined || editId) && <Editor title={editId ? 'Editar setor' : 'Novo setor'} onSave={onSave} onCancel={onCancel} busy={busy}><Field label="Nome do setor"><input required maxLength="100" value={form.name ?? ''} onChange={(event) => setForm({ ...form, name: event.target.value, ...(!editId ? { slug: event.target.value } : {}) })} /></Field>{!editId && <Field label="Identificador da URL"><input required maxLength="60" value={form.slug ?? ''} onChange={(event) => setForm({ ...form, slug: event.target.value })} /><small>Será normalizado para minúsculas e hífens.</small></Field>}</Editor>}</>;
}

function SectorQrDialog({ sector, onClose }) {
  const qrRef = useRef(null);
  const surveyUrl = new URL(`/pesquisa/${encodeURIComponent(sector.slug)}`, window.location.origin).href;

  function download() {
    const svg = qrRef.current?.querySelector('svg');
    if (!svg) return;
    const source = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${source}`], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `qr-pesquisa-${sector.slug}.svg`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  return <div className="management__qr-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="management__qr-dialog" role="dialog" aria-modal="true" aria-labelledby="sector-qr-title">
      <button className="management__qr-close" type="button" onClick={onClose} aria-label="Fechar"><X size={20} /></button>
      <p className="eyebrow">Pesquisa pública</p>
      <h2 id="sector-qr-title">QR Code · {sector.name}</h2>
      <p>Escaneie para abrir a pesquisa deste setor.</p>
      <div className="management__qr-image" ref={qrRef}><QRCodeSVG value={surveyUrl} size={256} level="M" marginSize={4} title={`QR Code da pesquisa ${sector.name}`} /></div>
      <a className="management__qr-url" href={surveyUrl} target="_blank" rel="noreferrer"><ExternalLink size={16} />{surveyUrl}</a>
      <div className="management__qr-actions"><button type="button" onClick={onClose}>Fechar</button><button type="button" className="management__primary" onClick={download}><Download size={16} />Baixar QR Code</button></div>
    </section>
  </div>;
}

function ShiftPanel({ items, form, setForm, editId, onEdit, onToggle, onCreate, onSave, onCancel, busy }) {
  return <><Panel title="Turnos" createLabel="Novo turno" onCreate={onCreate}><Table headers={['Turno', 'Horário', 'Status', 'Ações']} rows={items.map((item) => <tr key={item.id}><th>{item.name}</th><td>{item.startTime}–{item.endTime}</td><td><Status active={item.isActive} /></td><td><Actions item={item} onEdit={() => onEdit(item)} onToggle={onToggle} /></td></tr>)} /></Panel>
    {(form.name !== undefined || editId) && <Editor title={editId ? 'Editar turno' : 'Novo turno'} onSave={onSave} onCancel={onCancel} busy={busy}><Field label="Nome"><input required maxLength="50" value={form.name ?? ''} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field><div className="management__form-grid"><Field label="Início"><input type="time" required value={form.startTime ?? ''} onChange={(event) => setForm({ ...form, startTime: event.target.value })} /></Field><Field label="Fim"><input type="time" required value={form.endTime ?? ''} onChange={(event) => setForm({ ...form, endTime: event.target.value })} /></Field></div><p className="management__help">Horário final anterior ao inicial indica turno que atravessa a meia-noite.</p></Editor>}</>;
}

function TeamPanel({ items, sectors, shifts, form, setForm, editId, onEdit, onToggle, onCreate, onSave, onCancel, busy }) {
  return <><Panel title="Equipes" createLabel="Nova equipe" onCreate={onCreate}><Table headers={['Equipe', 'Setor', 'Turno', 'Status', 'Ações']} rows={items.map((item) => <tr key={item.id}><th>{item.name}</th><td>{item.sectorName}</td><td>{item.shiftName}</td><td><Status active={item.isActive} /></td><td><Actions item={item} onEdit={() => onEdit(item)} onToggle={onToggle} /></td></tr>)} /></Panel>
    {(form.name !== undefined || editId) && <Editor title={editId ? 'Editar equipe' : 'Nova equipe'} onSave={onSave} onCancel={onCancel} busy={busy}><Field label="Nome da equipe"><input required maxLength="100" value={form.name ?? ''} onChange={(event) => setForm({ ...form, name: event.target.value })} /></Field>{!editId && <div className="management__form-grid"><Field label="Setor"><select required value={form.sectorId ?? ''} onChange={(event) => setForm({ ...form, sectorId: event.target.value })}><option value="">Selecione</option>{sectors.filter((sector) => sector.isActive).map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}</select></Field><Field label="Turno"><select required value={form.shiftId ?? ''} onChange={(event) => setForm({ ...form, shiftId: event.target.value })}><option value="">Selecione</option>{shifts.filter((shift) => shift.isActive).map((shift) => <option key={shift.id} value={shift.id}>{shift.name}</option>)}</select></Field></div>}</Editor>}</>;
}

function QuestionPanel({ items, sectors, isSuperAdmin, form, setForm, editId, onEdit, onToggle, onCreate, onSave, onCancel, busy }) {
  return <><Panel title="Perguntas da pesquisa" createLabel="Nova pergunta" onCreate={onCreate}><Table headers={['Pergunta', 'Tipo', 'Setor', 'Status', 'Ações']} rows={items.map((item) => <tr key={item.id}><th>{item.text}<small>{item.isRequired ? 'Obrigatória' : 'Opcional'}</small></th><td>{item.isNps ? 'NPS 0–10' : 'Escala 1–5'}</td><td>{item.isNps ? 'Todos' : item.sectorName}</td><td><Status active={item.isActive} /></td><td>{item.isNps && !isSuperAdmin ? <span className="management__help">Somente leitura</span> : item.isNps ? <button type="button" className="management__row-link" onClick={() => onEdit(item)}><Pencil size={16} />Editar</button> : <Actions item={item} onEdit={() => onEdit(item)} onToggle={onToggle} />}</td></tr>)} /></Panel>
    {(form.text !== undefined || editId) && <Editor title={editId ? 'Editar pergunta' : 'Nova pergunta'} onSave={onSave} onCancel={onCancel} busy={busy}><Field label="Texto da pergunta"><textarea required maxLength="300" rows="3" value={form.text ?? ''} onChange={(event) => setForm({ ...form, text: event.target.value })} /></Field><Field label="Texto de apoio (opcional)"><input maxLength="300" value={form.description ?? ''} onChange={(event) => setForm({ ...form, description: event.target.value })} /></Field>{isSuperAdmin && <label className="management__check"><input type="checkbox" checked={Boolean(form.isNps)} disabled={Boolean(editId)} onChange={(event) => setForm({ ...form, isNps: event.target.checked, isRequired: event.target.checked || form.isRequired })} />Pergunta global de NPS (0 a 10)</label>}{!form.isNps && <Field label="Setor"><select required disabled={Boolean(editId) || !isSuperAdmin} value={form.sectorId ?? ''} onChange={(event) => setForm({ ...form, sectorId: event.target.value })}><option value="">Selecione</option>{sectors.filter((sector) => sector.isActive || sector.id === form.sectorId).map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}</select></Field>}<Field label="Ordem de exibição"><input type="number" min="0" value={form.position ?? 1} onChange={(event) => setForm({ ...form, position: Number(event.target.value) })} /></Field><label className="management__check"><input type="checkbox" checked={Boolean(form.isRequired)} disabled={Boolean(form.isNps)} onChange={(event) => setForm({ ...form, isRequired: event.target.checked })} />Pergunta obrigatória</label><p className="management__help">As perguntas de setor usam escala de 1 a 5. A avaliação geral NPS é única e global. Perguntas com histórico são desativadas, não excluídas.</p></Editor>}</>;
}

function UserPanel({ items, sectors, form, setForm, editId, onEdit, onToggle, onReset, onCreate, onSave, onCancel, busy }) {
  return <><Panel title="Usuários e perfis" createLabel="Novo usuário" onCreate={onCreate}><Table headers={['Usuário', 'Perfil', 'Setor', 'Status', 'Ações']} rows={items.map((item) => <tr key={item.id}><th>{item.fullName}<small>{item.username}</small></th><td>{roleNames[item.role]}</td><td>{item.role === 'tv_wall' ? 'Indicadores agregados' : item.sectorId ? sectors.find((sector) => sector.id === item.sectorId)?.name ?? '—' : 'Todos'}</td><td><Status active={item.isActive} /></td><td><div className="management__row-actions"><button type="button" onClick={() => onEdit(item)}><Pencil size={16} />Editar</button><button type="button" onClick={() => onReset(item)}><KeyRound size={16} />Senha temporária</button><button type="button" onClick={() => onToggle(item)}>{item.isActive ? 'Desativar' : 'Reativar'}</button></div></td></tr>)} /></Panel>
    {(form.username !== undefined || editId) && <Editor title={editId ? 'Editar usuário' : 'Novo usuário'} onSave={onSave} onCancel={onCancel} busy={busy}>{!editId && <Field label="Nome de usuário"><input required minLength="3" maxLength="50" autoCapitalize="none" value={form.username ?? ''} onChange={(event) => setForm({ ...form, username: event.target.value })} /></Field>}<Field label="Nome completo"><input required maxLength="150" value={form.fullName ?? ''} onChange={(event) => setForm({ ...form, fullName: event.target.value })} /></Field>{!editId ? <><Field label="Perfil"><select value={form.role ?? 'gestor'} onChange={(event) => setForm({ ...form, role: event.target.value, sectorId: event.target.value === 'gestor' ? form.sectorId : '' })}><option value="gestor">Gestor</option><option value="ouvidoria">Ouvidoria</option><option value="tv_wall">TV Wall</option><option value="super_admin">Super Admin</option></select></Field>{form.role === 'gestor' && <Field label="Setor autorizado"><select required value={form.sectorId ?? ''} onChange={(event) => setForm({ ...form, sectorId: event.target.value })}><option value="">Selecione</option>{sectors.filter((sector) => sector.isActive).map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}</select></Field>}<p className="management__help">Uma senha temporária será exibida uma vez após salvar; entregue-a ao usuário por um canal seguro.</p></> : <>{form.role === 'gestor' && <Field label="Setor autorizado"><select value={form.sectorId ?? ''} onChange={(event) => setForm({ ...form, sectorId: event.target.value })}><option value="">Selecione</option>{sectors.map((sector) => <option key={sector.id} value={sector.id}>{sector.name}</option>)}</select></Field>}</>}</Editor>}</>;
}

function Table({ headers, rows }) { return <div className="management__table-wrap"><table><thead><tr>{headers.map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{rows.length ? rows : <tr><td colSpan={headers.length}>Nenhum cadastro encontrado.</td></tr>}</tbody></table></div>; }
