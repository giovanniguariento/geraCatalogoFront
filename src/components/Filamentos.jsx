import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { Ic } from '../icons.jsx';
import { toast } from './Toasts.jsx';

const fmtBRL = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Nome limpo pra leitura rápida: tira "filamento", peso, high speed, v3d, premium, diâmetro.
// Mantém material + cor + acabamento (Velvet, VSilk, HF…).
function limparNome(nome) {
  let s = ' ' + String(nome || '').replace(/\s+/g, ' ').trim() + ' ';
  const RUIDOS = [
    /\bfilamentos?\b/gi, /\bpremium\b/gi, /\bhigh\s*speed\b/gi, /\bv3\s*d?\b/gi,
    /\balto\s+teor\s+de\s+pureza\b/gi, /\balta\s+pureza\b/gi,
    /\b\d+(?:[.,]\d+)?\s*kg\b/gi, /\b\d+(?:[.,]\d+)?\s*g\b/gi, /\b\d+(?:[.,]\d+)?\s*mm\b/gi,
  ];
  for (const r of RUIDOS) s = s.replace(r, ' ');
  s = s.replace(/\s*[-\/|]\s*(?=[-\/|]|$)/g, ' ');
  s = s.replace(/\s+/g, ' ').replace(/^[\s\-\/|]+|[\s\-\/|]+$/g, '').trim();
  return s || String(nome || '').trim();
}

// Estado do saldo: cor e rótulo do "baixo/sem estoque".
function saldoInfo(saldo) {
  if (saldo == null) return { color: 'var(--ink-faint,#94a3b8)', badge: null };
  if (saldo <= 0) return { color: '#c0322b', badge: { txt: 'sem estoque', bg: '#ffe5e5', fg: '#c0322b' } };
  if (saldo <= 3) return { color: '#92590b', badge: { txt: 'baixo', bg: '#fdf3da', fg: '#92590b' } };
  return { color: 'var(--ink)', badge: null };
}

// ---- Tela de bipagem (Receber estoque) ----
function Bipagem({ items, onBack, onAjustarSaldo }) {
  const [buffer, setBuffer] = useState('');
  const [proximaQtd, setProximaQtd] = useState(1);
  const [ultimo, setUltimo] = useState(null);         // { filamento, quantidade } p/ desfazer
  const [sessao, setSessao] = useState([]);           // [{ id, nome, sku, total }]
  const [erro, setErro] = useState(null);             // { codigo, quantidade } código não vinculado
  const [som, setSom] = useState(true);
  const [busy, setBusy] = useState(false);
  const [vincFiltro, setVincFiltro] = useState('');
  const [manual, setManual] = useState('');       // teste sem pistola
  const acRef = useRef(null);
  const stateRef = useRef({});                     // valores atuais p/ o listener global
  const processarRef = useRef(() => {});

  // Web Audio API — sons gerados no navegador, sem arquivos
  function ac() {
    if (!acRef.current) { try { acRef.current = new (window.AudioContext || window.webkitAudioContext)(); } catch {} }
    return acRef.current;
  }
  function tone(freq, dur, type, vol) {
    if (!som) return;
    const c = ac(); if (!c) return;
    if (c.state === 'suspended') { try { c.resume(); } catch {} }
    const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.value = freq;
    o.connect(g); g.connect(c.destination);
    const t = c.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur + 0.03);
  }
  const beepOk = () => tone(880, 0.12, 'sine', 0.25);        // curto e agudo
  const beepErr = () => { tone(160, 0.3, 'square', 0.2); setTimeout(() => tone(120, 0.3, 'square', 0.2), 120); }; // grave

  // A tela inteira "escuta" a pistola (leitor = teclado que digita os dígitos e termina com Enter).
  // Não precisa clicar em campo nenhum: capturamos as teclas no nível da janela.
  // Só ignoramos quando o cursor está num campo de digitação (data-nocap) ou o popup está aberto.
  useEffect(() => {
    const buf = { s: '', t: 0 };
    function onKey(e) {
      const { erro, busy } = stateRef.current;
      if (erro || busy) return;
      const ae = document.activeElement;
      if (ae && ae.getAttribute && ae.getAttribute('data-nocap') === '1') return; // digitando (quantidade/teste)
      const now = Date.now();
      if (now - buf.t > 500) buf.s = '';   // pausa longa = leitura nova (ignora teclas soltas)
      buf.t = now;
      if (e.key === 'Enter') {
        const code = buf.s; buf.s = '';
        if (code) { e.preventDefault(); setBuffer(''); processarRef.current(code); }
        return;
      }
      if (e.key.length === 1) { buf.s += e.key; setBuffer(buf.s); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function registrar(fil, q) {
    setUltimo({ filamento: fil, quantidade: q });
    setSessao((arr) => {
      const i = arr.findIndex((x) => x.id === fil.id);
      if (i >= 0) { const c = [...arr]; c[i] = { ...c[i], total: c[i].total + q }; return c; }
      return [{ id: fil.id, nome: fil.nome, sku: fil.sku, total: q }, ...arr];
    });
    onAjustarSaldo && onAjustarSaldo(fil.id, q);
  }

  async function processar(cod) {
    const codigo = String(cod || '').trim();
    if (!codigo || busy) return;
    const qtd = Math.max(1, parseInt(proximaQtd, 10) || 1);
    setBuffer('');
    setProximaQtd(1);
    setBusy(true);
    try {
      const r = await api.blingFilamentoBipar(codigo, qtd);
      if (r && r.encontrado) { beepOk(); registrar(r.filamento, r.quantidade); }
      else { beepErr(); setVincFiltro(''); setErro({ codigo, quantidade: qtd }); }
    } catch (e) { beepErr(); toast(e.message, 'err'); }
    finally { setBusy(false); }
  }

  async function desfazer() {
    if (!ultimo || busy) return;
    const u = ultimo;
    setBusy(true);
    try {
      await api.blingFilamentoBiparDesfazer(u.filamento.id, u.quantidade);
      setSessao((arr) => arr.map((x) => x.id === u.filamento.id ? { ...x, total: x.total - u.quantidade } : x).filter((x) => x.total > 0));
      onAjustarSaldo && onAjustarSaldo(u.filamento.id, -u.quantidade);
      toast('Último bipe desfeito');
      setUltimo(null);
    } catch (e) { toast(e.message, 'err'); }
    finally { setBusy(false); }
  }

  async function vincular(fil) {
    if (!erro || busy) return;
    const e = erro;
    setBusy(true);
    try {
      const r = await api.blingFilamentoBiparVincular(fil.id, e.codigo, e.quantidade);
      beepOk();
      registrar(r.filamento, r.quantidade);
      setErro(null);
      toast(`Código vinculado a ${fil.nome}`);
    } catch (err) { toast(err.message, 'err'); }
    finally { setBusy(false); }
  }

  // mantém refs atualizadas p/ o listener global ler sempre o valor corrente
  stateRef.current = { erro, busy, proximaQtd };
  processarRef.current = processar;

  const totalRolos = sessao.reduce((s, x) => s + x.total, 0);
  const vincList = (items || []).filter((i) => {
    const f = vincFiltro.trim().toLowerCase();
    if (!f) return true;
    return (i.nome || '').toLowerCase().includes(f) || (i.sku || '').toLowerCase().includes(f);
  });

  return (
    <>
      <button className="btn btn-ghost btn-sm" style={{ marginBottom: 18 }} onClick={onBack}><Ic name="back" />Voltar ao estoque</button>
      <div className="page-head">
        <div>
          <h1>Receber estoque</h1>
          <p>Leia o código de barras de cada rolo com a pistola. Cada leitura lança a <b>entrada no Bling</b> na hora.</p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => setSom((s) => !s)} title={som ? 'Desligar som' : 'Ligar som'}>
          <Ic name={som ? 'sound' : 'mute'} />{som ? 'Som ligado' : 'Som desligado'}
        </button>
      </div>

      {/* Painel de leitura */}
      <div className="panel" style={{ padding: 18, marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div className="field" style={{ width: 160, margin: 0 }}>
            <label>Quantidade por bipe</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button className="btn btn-ghost" style={{ width: 44, height: 52, padding: 0, fontSize: 22 }} onClick={(e) => { e.currentTarget.blur(); setProximaQtd((q) => Math.max(1, (parseInt(q, 10) || 1) - 1)); }}>−</button>
              <input data-nocap="1" type="number" min="1" value={proximaQtd}
                onChange={(e) => setProximaQtd(e.target.value)}
                style={{ width: 60, height: 52, textAlign: 'center', fontSize: 22, fontWeight: 700, border: '1px solid var(--line)', borderRadius: 8 }} />
              <button className="btn btn-ghost" style={{ width: 44, height: 52, padding: 0, fontSize: 22 }} onClick={(e) => { e.currentTarget.blur(); setProximaQtd((q) => (parseInt(q, 10) || 1) + 1); }}>+</button>
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginBottom: 6 }}>Leitura</div>
            <div style={{ height: 52, border: '2px dashed ' + (buffer ? '#0f6e56' : 'var(--line)'), borderRadius: 10, display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', background: 'var(--surface-2,#f8fafc)' }}>
              <span style={{ width: 10, height: 10, borderRadius: 999, background: erro ? '#c0322b' : '#0f6e56', flexShrink: 0 }} />
              <span style={{ fontFamily: 'var(--mono)', fontSize: 20, letterSpacing: 1, color: buffer ? 'var(--ink)' : 'var(--ink-faint,#94a3b8)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {busy ? 'Lançando…' : (buffer || (erro ? 'Resolva o código abaixo' : 'Aguardando leitura — pode bipar'))}
              </span>
            </div>
          </div>
        </div>
        <div style={{ fontSize: 12.5, color: 'var(--ink-faint,#94a3b8)', marginTop: 10 }}>
          Só bipar entra <b>1 rolo</b>. Para entrar vários iguais de uma vez, ajuste a quantidade e bipe — ela vale só para o próximo bipe e volta a 1. <b>Não precisa clicar em nada antes de bipar.</b>
        </div>

        {/* Testar sem a pistola */}
        <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--line)', display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div className="field" style={{ flex: 1, minWidth: 200, margin: 0 }}>
            <label>Testar sem pistola <span style={{ color: 'var(--ink-faint,#94a3b8)' }}>(digite um código e clique Lançar)</span></label>
            <input data-nocap="1" value={manual} disabled={!!erro || busy}
              onChange={(e) => setManual(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const c = manual; setManual(''); processar(c); } }}
              placeholder="ex.: 7891234567895" autoComplete="off" />
          </div>
          <button className="btn btn-soft" style={{ height: 46 }} disabled={!!erro || busy || !manual.trim()} onClick={() => { const c = manual; setManual(''); processar(c); }}>Lançar</button>
        </div>
      </div>

      {/* Último lançamento + desfazer */}
      {ultimo && (
        <div className="panel" style={{ padding: '14px 16px', marginBottom: 16, borderColor: '#9fd4bf', background: 'rgba(15,110,86,.06)', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ width: 34, height: 34, borderRadius: 999, background: '#0f6e56', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Ic name="check" /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>+{ultimo.quantidade} · {ultimo.filamento.nome}</div>
            <div style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--ink-soft)' }}>{ultimo.filamento.sku || '—'} · entrada lançada no Bling</div>
          </div>
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={desfazer}><Ic name="undo" />Desfazer</button>
        </div>
      )}

      {/* Lista da sessão */}
      {sessao.length > 0 && (
        <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid var(--line)' }}>
            <b>Recebido nesta sessão</b>
            <span style={{ fontSize: 13, color: 'var(--ink-soft)' }}>{totalRolos} {totalRolos === 1 ? 'rolo' : 'rolos'} · {sessao.length} {sessao.length === 1 ? 'item' : 'itens'}</span>
          </div>
          {sessao.map((x) => (
            <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 16px', borderBottom: '1px solid var(--line)' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{x.nome}</div>
                <div style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--ink-soft)' }}>{x.sku || '—'}</div>
              </div>
              <div style={{ fontSize: 18, fontWeight: 700, color: '#0f6e56' }}>+{x.total}</div>
            </div>
          ))}
        </div>
      )}

      {sessao.length === 0 && !ultimo && (
        <div className="empty"><div className="ic"><Ic name="scan" /></div><h3>Pronto para receber</h3><p>Bipe o primeiro rolo para começar. Cada leitura aparece aqui e já entra no Bling.</p></div>
      )}

      {/* Popup: código não vinculado */}
      {erro && (
        <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'rgba(16,30,55,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 16 }}
          onMouseDown={(e) => { if (e.target === e.currentTarget) { setErro(null); } }}>
          <div className="panel" style={{ background: 'var(--surface,#fff)', maxWidth: 460, width: '100%', padding: 20, maxHeight: '86vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <span style={{ width: 34, height: 34, borderRadius: 999, background: '#ffe5e5', color: '#c0322b', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Ic name="x" /></span>
              <h3 style={{ margin: 0 }}>Código não cadastrado</h3>
            </div>
            <p style={{ color: 'var(--ink-soft)', fontSize: 13.5, margin: '0 0 4px' }}>
              O código <b style={{ fontFamily: 'var(--mono)' }}>{erro.codigo}</b> não está vinculado a nenhum filamento. Escolha o filamento para vincular (entra {erro.quantidade} {erro.quantidade === 1 ? 'rolo' : 'rolos'}) ou ignore.
            </p>
            <div className="field" style={{ margin: '10px 0' }}>
              <input value={vincFiltro} onChange={(e) => setVincFiltro(e.target.value)} placeholder="Buscar filamento por nome ou SKU…" autoFocus />
            </div>
            <div style={{ overflowY: 'auto', flex: 1, border: '1px solid var(--line)', borderRadius: 8 }}>
              {vincList.length === 0 && <div style={{ padding: 16, color: 'var(--ink-soft)', fontSize: 13 }}>Nenhum filamento na lista. Adicione-o no estoque primeiro.</div>}
              {vincList.map((f) => (
                <button key={f.id} className="ac-item" style={{ width: '100%', textAlign: 'left', border: 'none', borderBottom: '1px solid var(--line)', background: 'transparent', cursor: 'pointer', padding: '10px 12px' }}
                  disabled={busy} onClick={() => vincular(f)}>
                  <span className="nm" style={{ fontWeight: 600 }}>{f.nome}</span>
                  <span className="meta" style={{ display: 'block', fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--ink-soft)' }}>{f.sku || '—'}{f.gtin ? ` · GTIN atual: ${f.gtin}` : ''}</span>
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button className="btn btn-ghost" style={{ flex: 1 }} disabled={busy} onClick={() => setErro(null)}>Ignorar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// ---- Tela Organizar (reordenar + imprimir ordem) ----
function Organizar({ items, onBack, onReordered, onImprimir }) {
  const [ordem, setOrdem] = useState(items);
  const [dragId, setDragId] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [pos, setPos] = useState({});        // id -> rascunho do campo de posição
  const [imprimindo, setImprimindo] = useState(false);
  const dragFrom = useRef(null);
  const ordemRef = useRef(items);
  ordemRef.current = ordem;

  useEffect(() => { setOrdem(items); }, [items]);

  async function persist(arr) {
    onReordered && onReordered(arr);          // reflete na grade já na hora
    setSalvando(true);
    try { await api.blingFilamentoOrdenar(arr.map((x) => x.id)); }
    catch (e) { toast(e.message, 'err'); }
    finally { setSalvando(false); }
  }

  function moverPara(from, to) {
    if (to < 0 || to >= ordem.length || from === to || from < 0) return ordem;
    const c = [...ordem]; const [x] = c.splice(from, 1); c.splice(to, 0, x);
    return c;
  }

  // arrastar
  function onDragStart(i, id) { dragFrom.current = i; setDragId(id); }
  function onDragEnter(i) {
    if (dragFrom.current == null || dragFrom.current === i) return;
    setOrdem(moverPara(dragFrom.current, i));
    dragFrom.current = i;
  }
  function onDragEnd() { setDragId(null); dragFrom.current = null; persist(ordemRef.current); }

  // digitar posição
  function commitPos(id) {
    const raw = pos[id];
    setPos((p) => { const c = { ...p }; delete c[id]; return c; });
    const n = parseInt(raw, 10);
    if (!n) return;
    const from = ordem.findIndex((x) => x.id === id);
    const to = Math.min(ordem.length, Math.max(1, n)) - 1;
    if (from < 0 || to === from) return;
    const arr = moverPara(from, to);
    setOrdem(arr); persist(arr);
  }

  async function imprimir() {
    setImprimindo(true);
    try { await onImprimir(ordem); }
    catch (e) { toast(e.message, 'err'); }
    finally { setImprimindo(false); }
  }

  return (
    <>
      <button className="btn btn-ghost btn-sm" style={{ marginBottom: 18 }} onClick={onBack}><Ic name="back" />Voltar ao estoque</button>
      <div className="page-head">
        <div>
          <h1>Organizar ordem</h1>
          <p>Arraste pela alça <b>⋮⋮</b> para mudar a sequência, ou digite o número da posição e tecle Enter. A ordem salva sozinha.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12.5, color: 'var(--ink-faint,#94a3b8)', minWidth: 54 }}>{salvando ? 'salvando…' : 'salvo'}</span>
          <button className="btn btn-soft btn-sm" onClick={imprimir} disabled={imprimindo || !ordem.length}><Ic name="pdf" />{imprimindo ? 'Gerando…' : 'Imprimir ordem'}</button>
          <button className="btn btn-primary btn-sm" onClick={onBack}><Ic name="check" />Concluir</button>
        </div>
      </div>

      {ordem.length === 0 && (
        <div className="empty"><div className="ic"><Ic name="layers" /></div><h3>Nenhum filamento na lista</h3><p>Adicione filamentos no estoque antes de organizar.</p></div>
      )}

      {ordem.length > 0 && (
        <div className="panel" style={{ padding: 0, overflow: 'hidden' }}>
          {ordem.map((it, i) => {
            const si = saldoInfo(it.saldo);
            return (
              <div key={it.id}
                draggable
                onDragStart={() => onDragStart(i, it.id)}
                onDragEnter={() => onDragEnter(i)}
                onDragOver={(e) => e.preventDefault()}
                onDragEnd={onDragEnd}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px',
                  borderBottom: i < ordem.length - 1 ? '1px solid var(--line)' : 'none',
                  background: dragId === it.id ? 'var(--surface-2,#eef2f8)' : 'transparent',
                  boxShadow: dragId === it.id ? '0 8px 20px rgba(16,30,55,.14)' : 'none',
                  borderRadius: dragId === it.id ? 10 : 0,
                }}>
                <span title="Arraste para reordenar" style={{ cursor: 'grab', color: 'var(--ink-faint,#94a3b8)', display: 'flex', flexDirection: 'column', gap: 3, lineHeight: 0, padding: '4px 2px' }}>
                  <span style={{ width: 16, height: 2, background: 'currentColor', borderRadius: 2 }} />
                  <span style={{ width: 16, height: 2, background: 'currentColor', borderRadius: 2 }} />
                  <span style={{ width: 16, height: 2, background: 'currentColor', borderRadius: 2 }} />
                </span>
                <input type="number" min="1"
                  value={(it.id in pos) ? pos[it.id] : String(i + 1)}
                  onFocus={() => setPos((p) => ({ ...p, [it.id]: String(i + 1) }))}
                  onChange={(e) => setPos((p) => ({ ...p, [it.id]: e.target.value }))}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
                  onBlur={() => commitPos(it.id)}
                  style={{ width: 48, height: 40, textAlign: 'center', fontSize: 17, fontWeight: 700, fontFamily: 'var(--mono)', border: '1px solid var(--line)', borderRadius: 8 }} />
                <div style={{ width: 40, height: 40, borderRadius: 8, background: 'var(--surface-2,#f1f3f8)', flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {it.image ? <img src={it.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <Ic name="layers" />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{limparNome(it.nome)}</div>
                  <div style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--ink-soft)' }}>{it.sku || '—'}</div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ fontSize: 16, fontWeight: 700, color: si.color }}>{it.saldo == null ? '—' : it.saldo}</div>
                  <div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>rolos</div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <p style={{ fontSize: 12.5, color: 'var(--ink-faint,#94a3b8)', marginTop: 12 }}>
        No celular, use o campo de número (arrastar funciona melhor no computador). <b>Imprimir ordem</b> gera um PDF A4 com 2 filamentos por folha, em letras grandes, pra cortar no meio e colar na pilha.
      </p>
    </>
  );
}

export function Filamentos({ onBack }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);
  const [saldoStatus, setSaldoStatus] = useState(200);
  const [tokenErro, setTokenErro] = useState('');
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [recebendo, setRecebendo] = useState(false);
  const [organizando, setOrganizando] = useState(false);

  // busca no Bling para adicionar
  const [q, setQ] = useState('');
  const [sug, setSug] = useState([]);
  const [showSug, setShowSug] = useState(false);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef(null);

  // ação aberta num card: { id, type: 'entrada'|'balanco', qty, custo }
  const [action, setAction] = useState(null);
  const [saving, setSaving] = useState(false);

  function applyResp(r) { setItems(r.filamentos || []); if (r.saldoStatus != null) setSaldoStatus(r.saldoStatus); setTokenErro(r.tokenErro || ''); }

  function load() {
    setLoading(true);
    api.blingFilamentos().then(applyResp).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }
  useEffect(() => { load(); }, []);

  function search(v) {
    setQ(v);
    if (searchRef.current) clearTimeout(searchRef.current);
    const term = v.trim();
    if (term.length < 3) { setSug([]); setShowSug(false); return; }
    setSearching(true);
    searchRef.current = setTimeout(async () => {
      try {
        const res = await api.blingSearch(term);
        if (res && res.connected) { setSug(res.items || []); setShowSug(true); }
        else { setSug([]); setShowSug(false); }
      } catch { setSug([]); setShowSug(false); }
      finally { setSearching(false); }
    }, 350);
  }

  async function add(item) {
    setShowSug(false); setSug([]); setQ('');
    try { const r = await api.blingFilamentoAdd(item.id); applyResp(r); toast('Filamento adicionado'); }
    catch (e) { toast(e.message, 'err'); }
  }

  async function remove(it) {
    try { const r = await api.blingFilamentoRemover(it.id); applyResp(r); }
    catch (e) { toast(e.message, 'err'); }
  }

  function ajustarSaldo(id, delta) {
    setItems((arr) => (arr || []).map((f) => f.id === id ? { ...f, saldo: (Number(f.saldo) || 0) + delta } : f));
  }

  async function imprimirOrdem(lista) {
    const itens = (lista || items || []).map((f) => ({ nome: f.nome, sku: f.sku }));
    if (!itens.length) { toast('Nenhum filamento para imprimir', 'err'); return; }
    const blob = await api.blingFilamentoOrdemPdf(itens);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'ordem-filamentos.pdf';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function openEntrada(it) { setAction({ id: it.id, type: 'entrada', qty: 1, custo: '' }); }
  function openBalanco(it) { setAction({ id: it.id, type: 'balanco', qty: Math.max(0, Number(it.saldo) || 0) }); }
  function closeAction() { setAction(null); }

  async function confirmAction(it) {
    const qty = Math.max(0, Number(action.qty) || 0);
    const tipo = action.type;
    setSaving(true);
    try {
      if (tipo === 'entrada') await api.blingFilamentoEntrada({ id: it.id, quantidade: qty, custo: action.custo });
      else await api.blingFilamentoBalanco({ id: it.id, quantidade: qty });
      // atualiza só este item na hora (balanço define; entrada soma) — libera o próximo lançamento
      setItems((arr) => arr.map((f) => f.id === it.id
        ? { ...f, saldo: tipo === 'balanco' ? qty : (Number(f.saldo) || 0) + qty }
        : f));
      toast(tipo === 'entrada' ? `Entrada de ${qty} lançada` : `Saldo ajustado para ${qty}`);
      setAction(null);
    } catch (e) { toast(e.message, 'err'); }
    finally { setSaving(false); }
  }

  const list = (items || []).filter((i) => {
    const f = filter.trim().toLowerCase();
    if (!f) return true;
    return (i.nome || '').toLowerCase().includes(f) || (i.sku || '').toLowerCase().includes(f);
  });

  const totalRolos = (items || []).reduce((s, f) => s + (Number(f.saldo) || 0), 0);
  const semSaldo = (items || []).filter((f) => f.saldo == null).length; // saldo não lido ainda

  if (recebendo) {
    return <Bipagem items={items || []} onBack={() => setRecebendo(false)} onAjustarSaldo={ajustarSaldo} />;
  }
  if (organizando) {
    return <Organizar items={items || []} onBack={() => setOrganizando(false)} onReordered={(arr) => setItems(arr)} onImprimir={imprimirOrdem} />;
  }

  return (
    <>
      <button className="btn btn-ghost btn-sm" style={{ marginBottom: 18 }} onClick={onBack}><Ic name="back" />Voltar ao painel</button>
      <div className="page-head">
        <div>
          <h1>Estoque de Filamentos</h1>
          <p>Saldo atual direto do Bling. Registre a chegada de material com <b>Entrada</b> ou acerte o total contado com <b>Balanço</b>.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn btn-primary btn-sm" onClick={() => setRecebendo(true)} title="Receber estoque com leitor de código de barras"><Ic name="scan" />Receber estoque</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setOrganizando(true)} disabled={!items || !items.length} title="Reordenar e imprimir a ordem"><Ic name="layers" />Organizar</button>
          <button className="btn btn-ghost btn-sm" onClick={load} disabled={loading} title="Atualizar saldos"><Ic name="refresh" />{loading ? 'Atualizando…' : 'Atualizar'}</button>
        </div>
      </div>

      {/* Busca / filtro no topo */}
      <div className="field" style={{ marginBottom: 12 }}>
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Buscar filamento por nome ou SKU…"
          style={{ fontSize: 16, height: 46 }} />
      </div>

      {/* Adicionar filamento (busca no Bling) */}
      <div className="field" style={{ position: 'relative', marginBottom: 16, maxWidth: 460 }}>
        <label>Adicionar filamento <span style={{ color: 'var(--ink-faint,#94a3b8)' }}>(busca no Bling)</span></label>
        <input value={q} onChange={(e) => search(e.target.value)}
          onFocus={() => { if (sug.length) setShowSug(true); }}
          onBlur={() => setTimeout(() => setShowSug(false), 150)}
          placeholder="Digite o nome do filamento…" autoComplete="off" />
        {searching && <span className="ac-hint"><span className="ac-spin" /> buscando no Bling…</span>}
        {showSug && sug.length > 0 && (
          <div className="ac-list">
            {sug.map((s) => (
              <div key={s.id} className="ac-item" onMouseDown={(e) => { e.preventDefault(); add(s); }}>
                <span className="nm">{s.nome}</span>
                <span className="meta">{s.codigo} · {fmtBRL(s.preco)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {items && items.length > 0 && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
          <div className="panel" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: 40, height: 40, borderRadius: 10, background: '#e1f0ff', color: '#0f6e56', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Ic name="layers" /></span>
            <div>
              <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>Total em estoque</div>
              <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.1 }}>{totalRolos} <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--ink-soft)' }}>rolos</span></div>
            </div>
          </div>
          <div className="panel" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--surface-2,#f1f3f8)', color: 'var(--ink-soft)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Ic name="tag" /></span>
            <div>
              <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>Filamentos cadastrados</div>
              <div style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.1 }}>{items.length}</div>
            </div>
          </div>
          {semSaldo > 0 && (
            <div className="panel" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: 'var(--ink-soft)' }}>
              {semSaldo} {semSaldo === 1 ? 'filamento com saldo não lido' : 'filamentos com saldo não lido'} — não entram no total
            </div>
          )}
        </div>
      )}

      {error && <div className="empty"><div className="ic"><Ic name="x" /></div><h3>Não foi possível carregar</h3><p>{error}</p></div>}

      {!error && saldoStatus !== 200 && (
        <div className="panel" style={{ padding: '12px 14px', marginBottom: 12, borderColor: '#e0b4b4', background: 'rgba(192,50,43,.06)', fontSize: 13.5 }}>
          <b>O Bling recusou a leitura de saldo (status {saldoStatus}).</b>{' '}
          {saldoStatus === 403
            ? 'Provavelmente o app não tem permissão de estoque. No cadastro do app no Bling, habilite “Controle de Estoque” e “Depósitos de Estoque” e reconecte (botão Reconectar no painel).'
            : saldoStatus === 0
              ? 'A conexão com o Bling caiu — o token precisa ser renovado. Vá ao painel e clique em Reconectar ao Bling.'
              : 'Verifique a conexão com o Bling e tente Atualizar.'}
          {tokenErro && <div style={{ marginTop: 6, fontSize: 12, color: 'var(--ink-soft)', fontFamily: 'var(--mono)' }}>motivo: {tokenErro}</div>}
        </div>
      )}

      {items && items.length === 0 && !error && (
        <div className="empty"><div className="ic"><Ic name="layers" /></div><h3>Nenhum filamento na lista</h3><p>Adicione filamentos buscando no Bling acima. O saldo é lido direto do Bling.</p></div>
      )}

      {list.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: 12 }}>
          {list.map((it) => {
            const si = saldoInfo(it.saldo);
            const open = action && action.id === it.id;
            return (
              <div key={it.id} className="panel" style={{ padding: 14, borderColor: it.saldo != null && it.saldo <= 0 ? 'var(--danger,#e0b4b4)' : undefined }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 52, height: 52, borderRadius: 8, background: 'var(--surface-2,#f1f3f8)', flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {it.image ? <img src={it.image} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <Ic name="layers" />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 600 }}>{it.nome}</span>
                      {si.badge && <span style={{ background: si.badge.bg, color: si.badge.fg, fontSize: 11, padding: '2px 8px', borderRadius: 999 }}>{si.badge.txt}</span>}
                    </div>
                    <div style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--ink-soft)' }}>{it.sku || '—'}</div>
                    {it.gtin && <div style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--ink-faint,#94a3b8)' }}>GTIN/EAN: {it.gtin}</div>}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>saldo</div>
                    <div style={{ fontSize: 20, fontWeight: 700, color: si.color }}>
                      {it.saldo == null ? '—' : it.saldo} <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--ink-soft)' }}>rolos</span>
                    </div>
                  </div>
                </div>

                {!open && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                    <button className="btn btn-soft btn-sm" style={{ height: 38 }} onClick={() => openEntrada(it)}><Ic name="plus" />Entrada</button>
                    <button className="btn btn-ghost btn-sm" style={{ height: 38 }} onClick={() => openBalanco(it)}><Ic name="tag" />Balanço</button>
                    <div style={{ flex: 1 }} />
                    <button className="btn btn-ghost btn-sm" title="Remover da lista" onClick={() => remove(it)}><Ic name="trash" /></button>
                  </div>
                )}

                {open && (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
                    <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginBottom: 10 }}>
                      {action.type === 'entrada' ? 'Registrar entrada — quanto chegou' : 'Balanço — total contado agora'}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <button className="btn btn-ghost" style={{ width: 44, height: 44, padding: 0, fontSize: 20 }} onClick={() => setAction((a) => ({ ...a, qty: Math.max(0, (Number(a.qty) || 0) - 1) }))}>−</button>
                      <input type="number" value={action.qty}
                        onChange={(e) => setAction((a) => ({ ...a, qty: parseInt(e.target.value, 10) || 0 }))}
                        style={{ width: 84, height: 44, textAlign: 'center', fontSize: 18, border: '1px solid var(--line)', borderRadius: 8 }} />
                      <button className="btn btn-ghost" style={{ width: 44, height: 44, padding: 0, fontSize: 20 }} onClick={() => setAction((a) => ({ ...a, qty: (Number(a.qty) || 0) + 1 }))}>+</button>
                      <span style={{ color: 'var(--ink-soft)' }}>rolos</span>
                    </div>

                    {action.type === 'entrada' && (
                      <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 13, color: 'var(--ink-soft)' }}>custo un. (opcional)</span>
                        <input type="number" value={action.custo} placeholder="0,00"
                          onChange={(e) => setAction((a) => ({ ...a, custo: e.target.value }))}
                          style={{ width: 100, height: 36, padding: '4px 8px', border: '1px solid var(--line)', borderRadius: 6 }} />
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                      <button className="btn btn-primary" style={{ height: 44 }} disabled={saving} onClick={() => confirmAction(it)}>
                        <Ic name="check" />{saving ? 'Salvando…' : (action.type === 'entrada' ? 'Confirmar entrada' : 'Confirmar balanço')}
                      </button>
                      <button className="btn btn-ghost" style={{ height: 44 }} disabled={saving} onClick={closeAction}>Cancelar</button>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-faint,#94a3b8)', marginTop: 8 }}>Grava no Bling e atualiza o saldo.</div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
