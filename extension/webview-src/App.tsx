import React, { useState, useEffect } from 'react';
import type { HostMessage, StatsData, Period, WebViewMessage } from './types';
import { GitStatsCard } from './GitStatsCard';
import { ClaudeStatsCard } from './ClaudeStatsCard';

declare function acquireVsCodeApi(): { postMessage: (msg: WebViewMessage) => void };
const vscode = acquireVsCodeApi();

type AppState =
  | { status: 'loading' }
  | { status: 'needsAuth' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: StatsData };

const css: Record<string, React.CSSProperties> = {
  wrap: { padding: '8px', fontFamily: 'var(--vscode-font-family)', fontSize: '13px', color: 'var(--vscode-foreground)' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' },
  tabs: { display: 'flex', gap: '4px', marginBottom: '10px' },
  tab: {
    padding: '3px 10px', cursor: 'pointer', border: 'none', borderRadius: '3px',
    background: 'var(--vscode-button-secondaryBackground)',
    color: 'var(--vscode-button-secondaryForeground)'
  },
  activeTab: { background: 'var(--vscode-button-background)', color: 'var(--vscode-button-foreground)' },
  refreshBtn: { cursor: 'pointer', background: 'none', border: 'none', color: 'var(--vscode-foreground)', fontSize: '16px' },
  ts: { fontSize: '11px', color: 'var(--vscode-descriptionForeground)', marginBottom: '8px' },
  err: { color: 'var(--vscode-errorForeground)' },
  connectBtn: {
    padding: '6px 14px', cursor: 'pointer', border: 'none', borderRadius: '3px',
    background: 'var(--vscode-button-background)', color: 'var(--vscode-button-foreground)'
  }
};

export function App(): React.ReactElement {
  const [state, setState] = useState<AppState>({ status: 'loading' });
  const [period, setPeriod] = useState<Period>('daily');

  useEffect(() => {
    const handler = (event: MessageEvent<HostMessage>) => {
      const msg = event.data;
      if (msg.type === 'stats') setState({ status: 'ready', data: msg.data });
      else if (msg.type === 'loading') setState({ status: 'loading' });
      else if (msg.type === 'error') setState({ status: 'error', message: msg.message });
      else if (msg.type === 'needsAuth') setState({ status: 'needsAuth' });
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const changePeriod = (p: Period) => {
    setPeriod(p);
    vscode.postMessage({ type: 'changePeriod', period: p });
  };

  if (state.status === 'needsAuth') {
    return (
      <div style={css.wrap}>
        <p>Connect your GitHub account to see your stats.</p>
        <button style={css.connectBtn} onClick={() => vscode.postMessage({ type: 'connectGitHub' })}>
          Connect GitHub
        </button>
      </div>
    );
  }

  if (state.status === 'error') {
    return <div style={css.wrap}><p style={css.err}>Error: {state.message}</p></div>;
  }

  if (state.status === 'loading') {
    return <div style={css.wrap}><p>Loading…</p></div>;
  }

  const { data } = state;

  return (
    <div style={css.wrap}>
      <div style={css.header}>
        <strong>User Status</strong>
        <button style={css.refreshBtn} title="Refresh" aria-label="Refresh" onClick={() => vscode.postMessage({ type: 'refresh' })}>↻</button>
      </div>
      <div style={css.tabs}>
        {(['daily', 'weekly', 'monthly'] as Period[]).map(p => (
          <button key={p}
            style={{ ...css.tab, ...(period === p ? css.activeTab : {}) }}
            aria-pressed={period === p}
            onClick={() => changePeriod(p)}>
            {p.charAt(0).toUpperCase() + p.slice(1)}
          </button>
        ))}
      </div>
      <div style={css.ts}>Updated {new Date(data.updatedAt).toLocaleTimeString()}</div>
      <GitStatsCard stats={data.git} />
      <ClaudeStatsCard stats={data.claude} />
    </div>
  );
}
