import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { Ic } from '../icons.jsx';
import { toast } from './Toasts.jsx';

const SIT = { 15: { txt: 'Em aberto', cls: { bg: '#fdecec', fg: '#c0322b' } }, 6: { txt: 'Em andamento', cls: { bg: '#fdf0d9', fg: '#92590b' } }, 9: { txt: 'Atendido', cls: { bg: '#eafaf3', fg: '#0f6e56' } } };
const sitInfo = (id) => SIT[id] || { txt: 'Situação ' + (id ?? '—'), cls: { bg: 'var(--surface-2,#f1f3f8)', fg: 'var(--ink-soft)' } };

const CONTA_CLS = {
  boreal: { bg: '#e6f0ff', fg: '#1c47b8' },
  cactus: { bg: '#e1f5ea', fg: '#0f6e56' },
  lgg: { bg: '#efe7fb', fg: '#6d28d9' },
};
const contaCls = (id) => CONTA_CLS[id] || { bg: 'var(--surface-2,#f1f3f8)', fg: 'var(--ink-soft)' };

const HEX = {
  'preto': '#1a1a1a', 'branco': '#f3f3f3', 'cinza': '#9aa3ad', 'grafite': '#3a3f45',
  'prata': '#c7ccd1', 'prateado': '#c7ccd1', 'dourado': '#d4af37', 'ouro': '#d4af37', 'cobre': '#b87333', 'bronze': '#cd7f32',
  'vermelho': '#e23b3b', 'vinho': '#7b2130', 'azul': '#2f6bd6', 'azul marinho': '#1b2a5b', 'azul bebe': '#9ec9f0', 'azul ceu': '#5ab0e6', 'azul royal': '#2546c7',
  'verde': '#2faa57', 'verde agua': '#4fc7b8', 'verde limao': '#9ad13a', 'verde militar': '#5a6b3b', 'verde bandeira': '#1f7a3d',
  'amarelo': '#f2c53d', 'laranja': '#f08a24', 'roxo': '#7a3fb3', 'lilas': '#b99fe0', 'rosa': '#f2a0c0', 'pink': '#ff4fa3', 'magenta': '#d6249f',
  'marrom': '#7a4a2b', 'bege': '#e6d5b8', 'nude': '#e3c4a8', 'caramelo': '#a9682f', 'creme': '#f3ead1', 'gelo': '#eef3f5',
  'natural': '#efe9db', 'transparente': '#dfe7ee', 'cristal': '#dfe7ee', 'ciano': '#19b6c9', 'turquesa': '#2fc1b3', 'coral': '#f26d5b', 'fucsia': '#d6249f',
};
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const corHex = (cor) => HEX[norm(cor)] || null;

// Cache em memória (sobrevive ao sair/voltar da tela, sem recarregar tudo).
let _cacheData = null;

export function Logistica({ onBack }) {
  const [data, setData] = useState(_cacheData);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [aba, setAba] = useState('cor');        // 'cor' | 'pedido'
  const [loja, setLoja] = useState('todas');    // 'todas' | conta.id
  const [aberta, setAberta] = useState(null);   // key da cor expandida
  const [modal, setModal] = useState(null);     // pedido id aberto no modal (fila a separar)
  const [modalPed, setModalPed] = useState(null); // pedido objeto aberto no modal (ex.: atendidas)
  const [fonte, setFonte] = useState('separar'); // 'separar' | 'atendidas'
  const [atend, setAtend] = useState(null);      // { atendidas, dias, contas }
  const [atendLoading, setAtendLoading] = useState(false);
  const [buscaAtend, setBuscaAtend] = useState('');
  const [prog, setProg] = useState(null);       // { feito, total } durante a busca
  const vivo = useRef(true);
  const inflight = useRef(false);               // já existe uma busca/poll rodando?
  const tok = useRef(0);                         // invalida loops antigos numa busca manual

  function poll(jobId, silent, myTok) {
    if (!vivo.current || myTok !== tok.current) return; // loop obsoleto: para sem mexer no inflight
    api.logisticaStatus(jobId).then((s) => {
      if (!vivo.current || myTok !== tok.current) return;
      if (s.status === 'running') { if (!silent) setProg(s.progress || null); setTimeout(() => poll(jobId, silent, myTok), 3000); }
      else if (s.status === 'done') { setData(s.data); if (!silent) { setProg(null); setLoading(false); } inflight.current = false; }
      else { if (!silent) { setError(s.error || 'Falha na busca'); setProg(null); setLoading(false); } inflight.current = false; }
    }).catch((e) => { if (myTok === tok.current) inflight.current = false; if (vivo.current && !silent) { setError(e.message); setLoading(false); } });
  }

  function load(force, silent) {
    if (silent && inflight.current) return;             // não empilha busca em cima de outra
    if (!silent) { setLoading(true); setError(null); setProg(null); tok.current++; } // manual cancela loops antigos
    const myTok = tok.current;
    inflight.current = true;
    api.logisticaIniciar(force).then((r) => {
      if (!vivo.current || myTok !== tok.current) return;
      if (r.ready) { setData(r.data); if (!silent) setLoading(false); inflight.current = false; }
      else { if (!silent) setProg(r.progress || { feito: 0, total: 0 }); poll(r.jobId, silent, myTok); }
    }).catch((e) => { if (myTok === tok.current) inflight.current = false; if (vivo.current && !silent) { setError(e.message); setLoading(false); } });
  }
  useEffect(() => {
    vivo.current = true;
    load(false, !!_cacheData); // se já temos dados em cache, volta instantâneo e só atualiza em segundo plano
    const iv = setInterval(() => { if (vivo.current) load(false, true); }, 300000); // atualiza sozinho a cada 5 min
    return () => { vivo.current = false; clearInterval(iv); };
  }, []);
  // mantém o cache em memória sempre que os dados mudam
  useEffect(() => { if (data) _cacheData = data; }, [data]);

  const fmtData = (d) => { if (!d) return ''; const s = String(d).slice(0, 10).split('-'); return s.length === 3 ? `${s[2]}/${s[1]}/${s[0]}` : String(d); };

  const [acting, setActing] = useState(false);
  const [undo, setUndo] = useState(null); // { label, payload }
  const [coresOpen, setCoresOpen] = useState(false);
  const [coresList, setCoresList] = useState([]);
  const [novaCor, setNovaCor] = useState('');

  // some sozinha em 60s (e reinicia a cada nova conclusão)
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(null), 60000); return () => clearTimeout(t); }, [undo]);

  function abrirCores() { setCoresOpen(true); api.logisticaCores().then((r) => setCoresList(r.cores || [])).catch(() => {}); }

  const [sitOpen, setSitOpen] = useState(false);
  const [sitData, setSitData] = useState(null);
  function abrirSituacoes() { setSitOpen(true); setSitData(null); api.logisticaSituacoes().then(setSitData).catch((e) => toast(e.message, 'err')); }
  async function addCor() {
    const nome = novaCor.trim(); if (!nome) return;
    setActing(true);
    try { const r = await api.logisticaCorAdd(nome); setCoresList(r.cores || []); setNovaCor(''); if (r.data) setData(r.data); toast('Cor adicionada'); }
    catch (e) { toast(e.message, 'err'); } finally { setActing(false); }
  }
  async function remCor(nome) {
    setActing(true);
    try { const r = await api.logisticaCorRemover(nome); setCoresList(r.cores || []); if (r.data) setData(r.data); }
    catch (e) { toast(e.message, 'err'); } finally { setActing(false); }
  }

  async function concluirCor(c) {
    setActing(true);
    const payload = { tipo: 'cor', key: c.key, pedidos: c.pedidos.map((p) => ({ conta: p.conta, id: p.id })) };
    try { const r = await api.logisticaConcluir(payload); if (r && r.data) setData(r.data); setUndo({ label: c.label, payload }); if (aberta === c.key) setAberta(null); }
    catch (e) { toast(e.message, 'err'); } finally { setActing(false); }
  }
  async function concluirPedido(p) {
    setActing(true);
    const payload = { tipo: 'pedido', conta: p.conta, id: p.id };
    try { const r = await api.logisticaConcluir(payload); if (r && r.data) setData(r.data); setUndo({ label: 'Pedido #' + p.numero, payload }); setModal(null); setModalPed(null); }
    catch (e) { toast(e.message, 'err'); } finally { setActing(false); }
  }
  async function baixarPdf(p, tipo) {
    const blob = await api.logisticaExpedicaoPdf(p.conta, p.id, tipo);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `${tipo}-${p.numero}.pdf`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  async function imprimirExpedicao(p, tipo) {
    // DANFE oficial: abre o PDF real do Bling numa aba.
    if (tipo === 'danfe') {
      const w = window.open('', '_blank');
      try { const r = await api.logisticaNotaLink(p.conta, p.id); if (r.temNota && r.link) { if (w) w.location = r.link; } else { if (w) w.close(); toast('Pedido sem nota fiscal', 'err'); } }
      catch (e) { if (w) w.close(); toast(e.message, 'err'); }
      return;
    }
    setActing(true);
    try { await baixarPdf(p, tipo); } catch (e) { toast(e.message, 'err'); } finally { setActing(false); }
  }
  async function desfazer() {
    if (!undo) return; setActing(true);
    try { const r = await api.logisticaDesfazer(undo.payload); if (r && r.data) setData(r.data); setUndo(null); }
    catch (e) { toast(e.message, 'err'); } finally { setActing(false); }
  }
  function carregarAtendidas(force) {
    setAtendLoading(true);
    api.logisticaAtendidas(15, force).then((r) => { if (vivo.current) setAtend(r); }).catch((e) => toast(e.message, 'err')).finally(() => { if (vivo.current) setAtendLoading(false); });
  }

  const contas = (data && data.contas) || [];
  const pedidoById = useMemo(() => {
    const m = new Map(); (data ? data.pedidos : []).forEach((p) => m.set(p.id, p)); return m;
  }, [data]);

  // ---- por cor (aplica filtro de loja) ----
  const cores = useMemo(() => {
    if (!data) return [];
    if (loja === 'todas') return data.cores;
    return data.cores
      .map((c) => {
        const peds = c.pedidos.filter((p) => p.conta === loja);
        if (!peds.length) return null;
        return { ...c, pedidos: peds, total: peds.reduce((s, p) => s + p.qtd, 0), nPedidos: peds.length };
      })
      .filter(Boolean)
      .sort((a, b) => { if (a.key === 'semcor') return 1; if (b.key === 'semcor') return -1; return b.total - a.total || a.label.localeCompare(b.label); });
  }, [data, loja]);

  // ---- por pedido (aplica filtro de loja) ----
  const pedidos = useMemo(() => {
    if (!data) return [];
    return loja === 'todas' ? data.pedidos : data.pedidos.filter((p) => p.conta === loja);
  }, [data, loja]);

  const resumo = useMemo(() => ({
    rolos: cores.reduce((s, c) => s + c.total, 0),
    cores: cores.filter((c) => c.key !== 'semcor').length,
    pedidos: pedidos.length,
  }), [cores, pedidos]);

  const atendFiltradas = useMemo(() => {
    if (!atend) return [];
    const q = buscaAtend.trim().toLowerCase();
    return atend.atendidas.filter((p) => {
      if (loja !== 'todas' && p.conta !== loja) return false;
      if (!q) return true;
      return String(p.numero).toLowerCase().includes(q) || (p.cliente || '').toLowerCase().includes(q);
    });
  }, [atend, buscaAtend, loja]);

  const ped = modalPed || (modal != null ? pedidoById.get(modal) : null);

  return (
    <>
      <button className="btn btn-ghost btn-sm" style={{ marginBottom: 18 }} onClick={onBack}><Ic name="back" />Voltar ao painel</button>
      <div className="page-head">
        <div>
          <h1>Logística de Filamentos</h1>
          <p>Em aberto, em andamento e <b>atendidos do dia</b> das 3 contas. Veja <b>por cor</b> (pegar o material de uma vez) ou <b>por pedido</b> (separar um a um). Os pedidos saem da fila ao clicar em <b>Concluir</b>.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn-ghost btn-sm" onClick={abrirCores} title="Cadastrar cores para o reconhecimento"><Ic name="plus" />Cores</button>
          <button className="btn btn-ghost btn-sm" onClick={abrirSituacoes} title="Ver os ids de situação de cada conta"><Ic name="gear" />Situações</button>
          <button className="btn btn-ghost btn-sm" onClick={() => load(true, false)} disabled={loading} title="Rebuscar nas 3 contas"><Ic name="refresh" />{loading ? 'Buscando…' : 'Atualizar'}</button>
        </div>
      </div>

      {/* fonte: a separar x atendidas */}
      <div style={{ display: 'inline-flex', gap: 4, background: 'var(--surface-2,#f1f3f8)', border: '1px solid var(--line)', borderRadius: 12, padding: 4, marginBottom: 14, marginRight: 10 }}>
        {[['separar', 'A separar'], ['atendidas', 'Atendidas']].map(([k, t]) => (
          <button key={k} onClick={() => { setFonte(k); if (k === 'atendidas' && !atend) carregarAtendidas(false); }}
            style={{ padding: '8px 18px', borderRadius: 9, border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 700,
              background: fonte === k ? 'var(--ink)' : 'transparent', color: fonte === k ? 'var(--surface,#fff)' : 'var(--ink-soft)' }}>{t}</button>
        ))}
      </div>

      {fonte === 'separar' && (<>
      {/* abas */}
      <div style={{ display: 'inline-flex', gap: 4, background: 'var(--surface-2,#f1f3f8)', border: '1px solid var(--line)', borderRadius: 12, padding: 4, marginBottom: 14 }}>
        {[['cor', 'Por cor'], ['pedido', 'Por pedido']].map(([k, t]) => (
          <button key={k} onClick={() => setAba(k)}
            style={{ padding: '8px 18px', borderRadius: 9, border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 600,
              background: aba === k ? 'var(--surface,#fff)' : 'transparent', color: aba === k ? 'var(--ink)' : 'var(--ink-soft)',
              boxShadow: aba === k ? '0 1px 3px rgba(16,30,55,.1)' : 'none' }}>{t}</button>
        ))}
      </div>

      {/* filtro de loja */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
        {[{ id: 'todas', nome: 'Todas' }, ...contas].map((c) => {
          const on = loja === c.id;
          const off = c.id !== 'todas' && !c.connected;
          return (
            <button key={c.id} onClick={() => setLoja(c.id)} disabled={off}
              title={off ? 'Conta não conectada' : ''}
              style={{ padding: '7px 14px', borderRadius: 999, border: '1px solid ' + (on ? 'var(--ink)' : 'var(--line)'),
                background: on ? 'var(--ink)' : 'var(--surface,#fff)', color: on ? 'var(--surface,#fff)' : (off ? 'var(--ink-faint,#94a3b8)' : 'var(--ink-soft)'),
                fontSize: 13, cursor: off ? 'default' : 'pointer', opacity: off ? 0.6 : 1 }}>
              {c.nome}{off ? ' (off)' : ''}
            </button>
          );
        })}
      </div>

      {/* barra de desfazer */}
      {undo && (
        <div className="panel" style={{ padding: '10px 14px', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 12, borderColor: '#9fd4bf', background: 'rgba(15,110,86,.06)' }}>
          <span style={{ width: 30, height: 30, borderRadius: 999, background: '#0f6e56', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Ic name="check" /></span>
          <div style={{ flex: 1, minWidth: 0 }}><b>Concluído:</b> {undo.label} — saiu da fila</div>
          <button className="btn btn-ghost btn-sm" disabled={acting} onClick={desfazer}><Ic name="undo" />Desfazer</button>
          <button className="btn btn-ghost btn-sm" title="Fechar" onClick={() => setUndo(null)} style={{ padding: '6px 9px' }}><Ic name="x" /></button>
        </div>
      )}

      {/* stats */}
      {data && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          <div className="panel" style={{ padding: '10px 15px', minWidth: 120 }}><div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>Rolos</div><div style={{ fontSize: 22, fontWeight: 700 }}>{resumo.rolos}</div></div>
          <div className="panel" style={{ padding: '10px 15px', minWidth: 120 }}><div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>Cores/tipos</div><div style={{ fontSize: 22, fontWeight: 700 }}>{resumo.cores}</div></div>
          <div className="panel" style={{ padding: '10px 15px', minWidth: 120 }}><div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>Pedidos</div><div style={{ fontSize: 22, fontWeight: 700 }}>{resumo.pedidos}</div></div>
        </div>
      )}

      {contas.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {contas.map((c) => {
            const ok = c.connected && !c.erro;
            return (
              <div key={c.id} className="panel" style={{ padding: '8px 12px', fontSize: 12.5, display: 'flex', alignItems: 'center', gap: 8, borderColor: ok ? 'var(--line)' : '#e6b2ad' }}>
                <span style={{ width: 8, height: 8, borderRadius: 999, background: ok ? '#0f6e56' : '#c0322b', flexShrink: 0 }} />
                <b>{c.nome}</b>
                <span style={{ color: 'var(--ink-soft)' }}>{ok ? `${c.pedidos} ${c.pedidos === 1 ? 'pedido' : 'pedidos'}` : (c.erro || 'não conectada')}</span>
                {ok && c.stats && (c.stats.mascarados || c.stats.fba || c.stats.semFilamento) > 0 && (
                  <span style={{ color: 'var(--ink-faint,#94a3b8)', fontSize: 11.5 }}>
                    · de {c.stats.listados} ({[c.stats.mascarados && `${c.stats.mascarados} mascarado`, c.stats.fba && `${c.stats.fba} FBA`, c.stats.semFilamento && `${c.stats.semFilamento} sem filamento`].filter(Boolean).join(' · ')})
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {error && <div className="empty"><div className="ic"><Ic name="x" /></div><h3>Não foi possível carregar</h3><p>{error}</p></div>}
      {loading && !data && (
        <div className="empty">
          <div className="ic"><Ic name="refresh" /></div>
          <h3>Varrendo as 3 contas…</h3>
          <p>{prog && prog.total ? `Lendo pedidos: ${prog.feito} de ${prog.total}` : 'Buscando pedidos nas contas…'}</p>
          {prog && prog.total > 0 && (
            <div style={{ maxWidth: 320, margin: '12px auto 0', height: 8, borderRadius: 999, background: 'var(--surface-2,#eef2f8)', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: Math.round((prog.feito / prog.total) * 100) + '%', background: 'var(--blue,#2358e6)', transition: 'width .3s' }} />
            </div>
          )}
        </div>
      )}

      {/* ===== ABA POR COR ===== */}
      {data && aba === 'cor' && (
        cores.length === 0
          ? <div className="empty"><div className="ic"><Ic name="layers" /></div><h3>Nada para separar</h3><p>Nenhum filamento em pedidos abertos/andamento{loja !== 'todas' ? ' nessa loja' : ''}.</p></div>
          : <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
            {cores.map((c) => {
              const hex = corHex(c.cor);
              const open = aberta === c.key;
              return (
                <div key={c.key}>
                  <div onClick={() => setAberta(open ? null : c.key)}
                    style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 16px', borderBottom: '1px solid var(--line)', cursor: 'pointer', background: open ? '#f0f6ff' : 'transparent' }}>
                    <span style={{ width: 24, height: 24, borderRadius: 999, flexShrink: 0, border: '1px solid rgba(0,0,0,.12)',
                      background: hex || 'var(--surface-2,#f1f3f8)', borderStyle: hex ? 'solid' : 'dashed' }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>{c.label}</div>
                      <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>{c.nPedidos} {c.nPedidos === 1 ? 'pedido' : 'pedidos'}</div>
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      {c.contas.map((id) => { const cl = contaCls(id); const nm = (contas.find((x) => x.id === id) || {}).nome || id; return <span key={id} style={{ fontSize: 10.5, padding: '2px 7px', borderRadius: 999, fontWeight: 600, background: cl.bg, color: cl.fg }}>{nm}</span>; })}
                    </div>
                    <div style={{ textAlign: 'right', minWidth: 60 }}><div style={{ fontSize: 20, fontWeight: 800 }}>{c.total}</div><div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>rolos</div></div>
                    {c.key !== 'semcor' && <button className="btn btn-soft btn-sm" disabled={acting} title="Separei esta cor — tirar da fila"
                      onClick={(e) => { e.stopPropagation(); concluirCor(c); }}><Ic name="check" />Concluir</button>}
                    <span style={{ color: 'var(--ink-faint,#94a3b8)' }}>{open ? '▾' : '▸'}</span>
                  </div>
                  {open && (
                    <div style={{ background: 'var(--surface-2,#f7f9fc)', borderBottom: '1px solid var(--line)' }}>
                      {c.pedidos.map((p) => { const cl = contaCls(p.conta); return (
                        <div key={p.conta + p.id} onClick={() => setModal(p.id)}
                          style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px 10px 28px', borderBottom: '1px dashed var(--line)', cursor: 'pointer' }}>
                          <span style={{ fontFamily: 'var(--mono)', fontSize: 13, color: 'var(--ink-soft)', minWidth: 68 }}>#{p.numero}</span>
                          <span style={{ flex: 1, fontWeight: 600, fontSize: 14 }}>{p.cliente || '—'}</span>
                          <span style={{ fontSize: 10.5, padding: '2px 7px', borderRadius: 999, fontWeight: 600, background: cl.bg, color: cl.fg }}>{p.contaNome}</span>
                          <span style={{ fontWeight: 700 }}>{p.qtd} <small style={{ fontWeight: 400, color: 'var(--ink-soft)' }}>rolos</small></span>
                          <span style={{ color: 'var(--ink-faint,#94a3b8)' }}>›</span>
                        </div>
                      ); })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
      )}

      {/* ===== ABA POR PEDIDO ===== */}
      {data && aba === 'pedido' && (
        pedidos.length === 0
          ? <div className="empty"><div className="ic"><Ic name="layers" /></div><h3>Nenhum pedido</h3><p>Sem pedidos com filamento{loja !== 'todas' ? ' nessa loja' : ''}.</p></div>
          : <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
            {pedidos.map((p) => { const cl = contaCls(p.conta); const si = sitInfo(p.situacaoId); return (
              <div key={p.conta + p.id} onClick={() => setModal(p.id)}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '13px 16px', borderBottom: '1px solid var(--line)', cursor: 'pointer' }}>
                <span style={{ fontFamily: 'var(--mono)', fontSize: 13, color: 'var(--ink-soft)', minWidth: 68 }}>#{p.numero}</span>
                <span style={{ flex: 1, fontWeight: 600, fontSize: 14, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.cliente || '—'}</span>
                <span style={{ fontSize: 10.5, padding: '2px 7px', borderRadius: 999, fontWeight: 600, background: cl.bg, color: cl.fg }}>{p.contaNome}</span>
                <span style={{ fontSize: 10.5, padding: '2px 7px', borderRadius: 999, fontWeight: 600, background: si.cls.bg, color: si.cls.fg }}>{si.txt}</span>
                {p.data && <span style={{ fontSize: 12, color: 'var(--ink-soft)', minWidth: 72, textAlign: 'right' }}>{fmtData(p.data)}</span>}
                <span style={{ fontWeight: 700, minWidth: 64, textAlign: 'right' }}>{p.rolos} <small style={{ fontWeight: 400, color: 'var(--ink-soft)' }}>rolos</small></span>
                <button className="btn btn-soft btn-sm" disabled={acting} title="Separei este pedido — tirar da fila"
                  onClick={(e) => { e.stopPropagation(); concluirPedido(p); }}><Ic name="check" />Concluir</button>
                <span style={{ color: 'var(--ink-faint,#94a3b8)' }}>›</span>
              </div>
            ); })}
          </div>
      )}

      </>)}

      {/* ===== ATENDIDAS (reimpressão) ===== */}
      {fonte === 'atendidas' && (
        <div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
            <input value={buscaAtend} onChange={(e) => setBuscaAtend(e.target.value)} placeholder="Buscar por nº do pedido ou cliente…"
              style={{ flex: 1, minWidth: 220, height: 40, padding: '0 12px', border: '1px solid var(--line)', borderRadius: 9, fontSize: 14 }} />
            <button className="btn btn-ghost btn-sm" onClick={() => carregarAtendidas(true)} disabled={atendLoading}><Ic name="refresh" />{atendLoading ? 'Buscando…' : 'Atualizar'}</button>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            {[{ id: 'todas', nome: 'Todas' }, ...((atend && atend.contas) || [])].map((c) => {
              const on = loja === c.id;
              return (
                <button key={c.id} onClick={() => setLoja(c.id)}
                  style={{ padding: '7px 14px', borderRadius: 999, border: '1px solid ' + (on ? 'var(--ink)' : 'var(--line)'), background: on ? 'var(--ink)' : 'var(--surface,#fff)', color: on ? 'var(--surface,#fff)' : 'var(--ink-soft)', fontSize: 13, cursor: 'pointer' }}>{c.nome}</button>
              );
            })}
          </div>
          {atendLoading && !atend && <div className="empty"><div className="ic"><Ic name="refresh" /></div><h3>Buscando atendidas…</h3></div>}
          {atend && (
            atendFiltradas.length === 0
              ? <div className="empty"><div className="ic"><Ic name="layers" /></div><h3>Nada encontrado</h3><p>Nenhuma atendida nos últimos {atend.dias} dias{buscaAtend ? ' para essa busca' : ''}.</p></div>
              : <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
                {atendFiltradas.map((p) => { const cl = contaCls(p.conta); return (
                  <div key={p.conta + p.id} onClick={() => setModalPed(p)}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderBottom: '1px solid var(--line)', cursor: 'pointer' }}>
                    <span style={{ fontFamily: 'var(--mono)', fontSize: 13, color: 'var(--ink-soft)', minWidth: 68 }}>#{p.numero}</span>
                    <span style={{ flex: 1, fontWeight: 600, fontSize: 14, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.cliente || '—'}</span>
                    <span style={{ fontSize: 10.5, padding: '2px 7px', borderRadius: 999, fontWeight: 600, background: cl.bg, color: cl.fg }}>{p.contaNome}</span>
                    {p.data && <span style={{ fontSize: 12, color: 'var(--ink-soft)' }}>{fmtData(p.data)}</span>}
                    <span style={{ color: 'var(--ink-faint,#94a3b8)' }}>›</span>
                  </div>
                ); })}
              </div>
          )}
          <p style={{ fontSize: 12.5, color: 'var(--ink-faint,#94a3b8)', marginTop: 12 }}>Pedidos Atendidos dos últimos {atend ? atend.dias : 15} dias. Clique num pedido para reimprimir nota/etiqueta.</p>
        </div>
      )}

      {/* ===== MODAL ===== */}
      {ped && (
        <div onMouseDown={(e) => { if (e.target === e.currentTarget) { setModal(null); setModalPed(null); } }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(16,30,55,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 16 }}>
          <div className="panel" style={{ background: 'var(--surface,#fff)', maxWidth: 480, width: '100%', maxHeight: '86vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, padding: '16px 18px', borderBottom: '1px solid var(--line)' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 17 }}>Pedido #{ped.numero}</div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 2 }}>{ped.contaNome}{ped.data ? ' · ' + String(ped.data).split('-').reverse().join('/') : ''}</div>
              </div>
              <span style={{ fontSize: 12, padding: '4px 10px', borderRadius: 999, fontWeight: 600, background: sitInfo(ped.situacaoId).cls.bg, color: sitInfo(ped.situacaoId).cls.fg }}>{sitInfo(ped.situacaoId).txt}</span>
            </div>
            <div style={{ padding: '16px 18px', overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, padding: '4px 0' }}><span style={{ color: 'var(--ink-soft)' }}>Cliente</span><span><b>{ped.cliente || '—'}</b></span></div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, padding: '4px 0' }}><span style={{ color: 'var(--ink-soft)' }}>Loja</span><span>{ped.contaNome}</span></div>
              {ped.data && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, padding: '4px 0' }}><span style={{ color: 'var(--ink-soft)' }}>Data do pedido</span><span>{fmtData(ped.data)}</span></div>}
              {ped.numeroLoja && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, padding: '4px 0' }}><span style={{ color: 'var(--ink-soft)' }}>Nº na loja</span><span style={{ fontFamily: 'var(--mono)' }}>{ped.numeroLoja}</span></div>}
              {ped.itens && ped.itens.length > 0 && (
                <div style={{ marginTop: 12, borderTop: '1px solid var(--line)', paddingTop: 10 }}>
                  {ped.itens.map((it, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 14, padding: '6px 0' }}>
                      <span style={{ color: it.filamento ? 'var(--ink)' : 'var(--ink-soft)', fontWeight: it.filamento ? 600 : 400 }}>
                        {it.filamento && <span style={{ color: '#0f6e56' }}>● </span>}{it.nome || '—'}
                      </span>
                      <span style={{ fontWeight: 700, fontFamily: 'var(--mono)', whiteSpace: 'nowrap' }}>×{it.qtd}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--line)' }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', color: 'var(--ink-faint,#94a3b8)', marginBottom: 8 }}>Expedição</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="btn btn-soft btn-sm" disabled={acting} onClick={() => imprimirExpedicao(ped, 'folha')}><Ic name="pdf" />Folha do pedido</button>
                <button className="btn btn-soft btn-sm" disabled={acting} onClick={() => imprimirExpedicao(ped, 'nota')}><Ic name="pdf" />Nota 10×15</button>
                <button className="btn btn-soft btn-sm" disabled={acting} onClick={() => imprimirExpedicao(ped, 'etiqueta')}><Ic name="tag" />Etiqueta de retirada</button>
                <button className="btn btn-primary btn-sm" disabled={acting} onClick={() => imprimirExpedicao(ped, 'ambos')}><Ic name="pdf" />As duas juntas</button>
                <button className="btn btn-ghost btn-sm" disabled={acting} title="DANFE oficial do Bling (A4), abre em nova aba" onClick={() => imprimirExpedicao(ped, 'danfe')}>DANFE oficial</button>
                <button className="btn btn-ghost btn-sm" disabled={acting} title="Diagnóstico da nota (abre no console)"
                  onClick={async () => { try { const d = await api.logisticaExpedicaoDiag(ped.conta, ped.id); console.log('DIAG NF', d); toast('Diagnóstico no console (F12)'); } catch (e) { toast(e.message, 'err'); } }}><Ic name="gear" /></button>
              </div>
            </div>
            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <button className="btn btn-ghost" onClick={() => { setModal(null); setModalPed(null); }}>Fechar</button>
              {!modalPed && <button className="btn btn-primary" disabled={acting} onClick={() => concluirPedido(ped)}><Ic name="check" />Concluir pedido</button>}
            </div>
          </div>
        </div>
      )}
      {/* ===== MODAL CORES ===== */}
      {coresOpen && (
        <div onMouseDown={(e) => { if (e.target === e.currentTarget) setCoresOpen(false); }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(16,30,55,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 16 }}>
          <div className="panel" style={{ background: 'var(--surface,#fff)', maxWidth: 460, width: '100%', maxHeight: '86vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, padding: '16px 18px', borderBottom: '1px solid var(--line)' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 17 }}>Cores personalizadas</div>
                <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 2 }}>Cadastre nomes como "Inox V-Silk" para o sistema reconhecer nos pedidos.</div>
              </div>
            </div>
            <div style={{ padding: '16px 18px', overflowY: 'auto' }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                <input value={novaCor} onChange={(e) => setNovaCor(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCor(); } }}
                  placeholder="Ex.: Inox V-Silk" autoFocus
                  style={{ flex: 1, height: 42, padding: '0 12px', border: '1px solid var(--line)', borderRadius: 8, fontSize: 15 }} />
                <button className="btn btn-primary" disabled={acting || !novaCor.trim()} onClick={addCor}><Ic name="plus" />Adicionar</button>
              </div>
              {coresList.length === 0
                ? <div style={{ fontSize: 13, color: 'var(--ink-soft)' }}>Nenhuma cor personalizada ainda. As cores comuns já são reconhecidas automaticamente — cadastre aqui só as que caem em "Sem cor".</div>
                : coresList.map((nome) => (
                  <div key={nome} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--line)' }}>
                    <span style={{ fontWeight: 600 }}>{nome}</span>
                    <button className="btn btn-ghost btn-sm" disabled={acting} onClick={() => remCor(nome)}><Ic name="trash" /></button>
                  </div>
                ))}
            </div>
            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setCoresOpen(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL SITUAÇÕES ===== */}
      {sitOpen && (
        <div onMouseDown={(e) => { if (e.target === e.currentTarget) setSitOpen(false); }}
          style={{ position: 'fixed', inset: 0, background: 'rgba(16,30,55,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 16 }}>
          <div className="panel" style={{ background: 'var(--surface,#fff)', maxWidth: 520, width: '100%', maxHeight: '86vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '16px 18px', borderBottom: '1px solid var(--line)' }}>
              <div style={{ fontWeight: 700, fontSize: 17 }}>Situações por conta</div>
              <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 2 }}>Use para achar o id do "Atendido" em cada Bling (ordenado pelos mais usados).</div>
            </div>
            <div style={{ padding: '14px 18px', overflowY: 'auto' }}>
              {!sitData && <div style={{ fontSize: 13, color: 'var(--ink-soft)' }}>Carregando…</div>}
              {sitData && sitData.contas.map((c) => (
                <div key={c.id} style={{ marginBottom: 16 }}>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>{c.nome} {!c.connected && <span style={{ fontSize: 12, color: 'var(--ink-faint,#94a3b8)' }}>(não conectada)</span>}</div>
                  {c.situacoes.length === 0 && c.connected && <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>Nenhuma situação encontrada.</div>}
                  {c.situacoes.map((s) => (
                    <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '5px 0', borderBottom: '1px solid var(--line)', fontSize: 13.5 }}>
                      <span style={{ fontFamily: 'var(--mono)', fontWeight: 700, minWidth: 46 }}>{s.id}</span>
                      <span style={{ flex: 1 }}>{s.nome}</span>
                      <span style={{ fontSize: 12, color: 'var(--ink-soft)' }}>{s.recentes} recentes</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            <div style={{ padding: '12px 18px', borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setSitOpen(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
