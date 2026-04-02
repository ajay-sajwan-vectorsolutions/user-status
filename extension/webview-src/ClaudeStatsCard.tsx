import React from 'react';
import type { ClaudeStats } from './types';

function fmtTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

const card: React.CSSProperties = {
  marginBottom: '10px', padding: '8px',
  background: 'var(--vscode-editorWidget-background)', borderRadius: '4px'
};
const title: React.CSSProperties = { fontWeight: 'bold', marginBottom: '6px' };
const tbl: React.CSSProperties = { width: '100%', borderCollapse: 'collapse' };
const lbl: React.CSSProperties = { color: 'var(--vscode-descriptionForeground)', paddingBottom: '3px' };
const val: React.CSSProperties = { textAlign: 'right', paddingBottom: '3px' };

function ContextBar({ pct }: { pct: number }): React.ReactElement {
  const color =
    pct >= 30 ? 'var(--vscode-charts-green)' :
    pct >= 10 ? 'var(--vscode-charts-yellow)' :
    'var(--vscode-charts-red)';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
      <span>{pct}%</span>
      <div
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Context remaining"
        style={{ flex: 1, height: '6px', background: 'var(--vscode-editorWidget-border)', borderRadius: '3px', overflow: 'hidden' }}
      >
        <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: '3px' }} />
      </div>
    </div>
  );
}

export function ClaudeStatsCard({ stats }: { stats: ClaudeStats }): React.ReactElement {
  return (
    <div style={card}>
      <div style={title}>Claude Code</div>
      <table style={tbl}>
        <tbody>
          <tr><td style={lbl}>Tokens Used</td><td style={val}>{fmtTokens(stats.tokensUsed)}</td></tr>
          <tr><td style={lbl}>Cost</td><td style={val}>${stats.cost.toFixed(2)}</td></tr>
          <tr><td style={lbl}>Sessions</td><td style={val}>{stats.sessions}</td></tr>
          <tr>
            <td style={lbl}>Context Left</td>
            <td style={val}>
              {stats.contextRemainingPercent !== null
                ? <ContextBar pct={stats.contextRemainingPercent} />
                : <span style={{ color: 'var(--vscode-descriptionForeground)' }}>—</span>}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
