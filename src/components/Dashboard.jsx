import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { Ic } from '../icons.jsx';

function Card({ icon, accent, title, desc, meta, onClick, soon }) {
  return (
    <button
      onClick={soon ? undefined : onClick}
      disabled={soon}
      className="dash-card"
      style={{
        textAlign: 'left', cursor: soon ? 'default' : 'pointer', opacity: soon ? 0.7 : 1,
        background: 'var(--surface, #fff)', border: '1px solid var(--line)', borderRadius: 16,
        padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: 12, width: '100%',
      }}
    >
      <span className="dash-ic" style={{
        width: 46, height: 46, borderRadius: 12, display: 'inline-flex',
        alignItems: 'center', justifyContent: 'center', background: accent.bg, color: accent.fg,
      }}>
        <Ic name={icon} />
      </span>
      <span style={{ fontFamily: 'var(--display)', fontWeight: 700, fontSize: 18 }}>{title}</span>
      <span style={{ color: 'var(--ink-soft)', fontSize: 13.5, lineHeight: 1.5, flex: 1 }}>{desc}</span>
      <span style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        borderTop: '1px solid var(--line)', paddingTop: 12, fontSize: 13,
      }}>
        <span style={{ color: 'var(--ink-faint, #94a3b8)' }}>{soon ? 'em breve' : meta}</span>
        {!soon && <span style={{ color: 'var(--blue)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>Abrir <Ic name="back" /></span>}
      </span>
    </button>
  );
}

export function Dashboard({ user, can, isAdmin, onCatalogos, onFila, onRelatorio, onZpl, onFilamentos, onCnab, onCalc, onEtiquetas, onClientes, onIndustria, onLogistica, onUsuarios }) {
  const [bling, setBling] = useState(null);
  const [lgg, setLgg] = useState(null);
  const [nCat, setNCat] = useState(null);

  useEffect(() => { api.blingStatus().then(setBling).catch(() => setBling(null)); }, []);
  useEffect(() => { api.lggStatus().then(setLgg).catch(() => setLgg(null)); }, []);
  useEffect(() => { if (can && can('catalogos')) api.listCatalogs().then((l) => setNCat(l.length)).catch(() => setNCat(null)); }, []);
  const allow = can || (() => true);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>O que você quer fazer?</h1>
          <p>Escolha um módulo para começar.</p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {bling && bling.connected && (
            <span className="bling-badge"><Ic name="check" />Bling conectado</span>
          )}
          {bling && bling.connected && (
            <button className="btn btn-ghost btn-sm" title="Refazer a autorização com o Bling"
              onClick={() => { window.location.href = api.blingConnectUrl(); }}>
              <Ic name="link" />Reconectar
            </button>
          )}
          {bling && bling.configured && !bling.connected && (
            <button className="btn btn-ghost btn-sm" onClick={() => { window.location.href = api.blingConnectUrl(); }}>
              <Ic name="link" />Conectar ao Bling
            </button>
          )}
          {lgg && lgg.connected && (
            <span className="bling-badge"><Ic name="check" />LGG conectado</span>
          )}
          {lgg && lgg.connected && (
            <button className="btn btn-ghost btn-sm" title="Refazer a autorização da conta LGG"
              onClick={() => { window.location.href = api.lggConnectUrl(); }}>
              <Ic name="link" />Reconectar LGG
            </button>
          )}
          {lgg && lgg.configured && !lgg.connected && (
            <button className="btn btn-ghost btn-sm" title="Conectar a conta LGG" onClick={() => { window.location.href = api.lggConnectUrl(); }}>
              <Ic name="link" />Conectar LGG
            </button>
          )}
          {lgg && !lgg.configured && (
            <span className="bling-badge" style={{ background: '#fdf0d9', color: '#92590b' }}
              title="Defina BLING_LGG_CLIENT_ID e BLING_LGG_CLIENT_SECRET no Railway e reinicie o backend">
              <Ic name="link" />LGG não configurada
            </span>
          )}
        </div>
      </div>

      <div className="dash-grid">
        {allow('catalogos') && <Card
          icon="book" title="Catálogos"
          accent={{ bg: '#e6f0ff', fg: '#1c47b8' }}
          desc="Criar, editar e exportar catálogos de produtos em PDF."
          meta={nCat == null ? '—' : `${nCat} ${nCat === 1 ? 'catálogo' : 'catálogos'}`}
          onClick={onCatalogos}
        />}
        {allow('fila') && <Card
          icon="layers" title="Fila de impressão"
          accent={{ bg: '#fdf0d9', fg: '#92590b' }}
          desc="Pedidos do Bling priorizados para a produção."
          meta="produção"
          onClick={onFila}
        />}
        {allow('relatorios') && <Card
          icon="chart" title="Relatórios"
          accent={{ bg: '#dff4ec', fg: '#0f6e56' }}
          desc="Peso vendido por fornecedor e outras extrações do Bling."
          meta="por mês"
          onClick={onRelatorio}
        />}
        {allow('zpl') && <Card
          icon="tag" title="Etiquetas ZPL"
          accent={{ bg: '#efe7fb', fg: '#6d28d9' }}
          desc="Converter ZPL em PDF multipágina, sem limite de etiquetas."
          meta="ZPL → PDF"
          onClick={onZpl}
        />}
        {allow('filamentos') && <Card
          icon="layers" title="Estoque de Filamentos"
          accent={{ bg: '#e1f0ff', fg: '#0f6e56' }}
          desc="Ver o saldo dos filamentos e lançar entrada/balanço no Bling."
          meta="integrado ao Bling"
          onClick={onFilamentos}
        />}
        {allow('cnab') && <Card
          icon="pdf" title="Guias → CNAB Itaú"
          accent={{ bg: '#e7f0ff', fg: '#1c47b8' }}
          desc="Converter guias com código de barras em arquivo CNAB 240 pra pagar no Itaú."
          meta="CNAB 240"
          onClick={onCnab}
        />}
        {allow('calculadora') && <Card
          icon="chart" title="Cálculo de produto"
          accent={{ bg: '#fdf0d9', fg: '#92590b' }}
          desc="Preço pela hora-máquina e conferência da margem com o custo do filamento."
          meta="preço e margem"
          onClick={onCalc}
        />}
        {allow('etiquetas') && <Card
          icon="tag" title="Gerador de Etiquetas"
          accent={{ bg: '#efe7fb', fg: '#6d28d9' }}
          desc="Etiquetas com código de barras (GTIN-14) e nome do produto em PDF."
          meta="código de barras"
          onClick={onEtiquetas}
        />}
        {allow('clientes') && <Card
          icon="chart" title="Saldo de Clientes"
          accent={{ bg: '#e1f5ea', fg: '#0f6e56' }}
          desc="Clientes que pré-compram kg e retiram aos poucos, com histórico."
          meta="pré-compra"
          onClick={onClientes}
        />}
        {(allow('industria') || allow('industria_comercial')) && <Card
          icon="factory" title="Indústria de Filamentos"
          accent={{ bg: '#efe7fb', fg: '#6d28d9' }}
          desc="Fila de produção por estoque, receitas de cores e prioridade do comercial."
          meta="produção"
          onClick={onIndustria}
        />}
        {allow('logistica') && <Card
          icon="layers" title="Logística de Filamentos"
          accent={{ bg: '#e1f0ff', fg: '#1c47b8' }}
          desc="Pedidos abertos das 3 contas agrupados por cor e por pedido, para separar o material do dia."
          meta="3 contas"
          onClick={onLogistica}
        />}
        {isAdmin && <Card
          icon="gear" title="Usuários"
          accent={{ bg: '#eef1f4', fg: '#334155' }}
          desc="Criar usuários e liberar as telas que cada um pode acessar."
          meta="admin"
          onClick={onUsuarios}
        />}
      </div>
    </>
  );
}
