import React from 'react';
import type { GitStats } from './types';

function fmt(n: number, sign = false): string {
  const s = n.toLocaleString();
  return sign && n > 0 ? `+${s}` : s;
}

const card: React.CSSProperties = {
  marginBottom: '10px', padding: '8px',
  background: 'var(--vscode-editorWidget-background)', borderRadius: '4px'
};
const title: React.CSSProperties = { fontWeight: 'bold', marginBottom: '6px' };
const tbl: React.CSSProperties = { width: '100%', borderCollapse: 'collapse' };
const lbl: React.CSSProperties = { color: 'var(--vscode-descriptionForeground)', paddingBottom: '3px' };
const val: React.CSSProperties = { textAlign: 'right', paddingBottom: '3px' };
const add = 'var(--vscode-gitDecoration-addedResourceForeground)';
const del = 'var(--vscode-gitDecoration-deletedResourceForeground)';

export function GitStatsCard({ stats }: { stats: GitStats }): React.ReactElement {
  const rows: [string, string, string?][] = [
    ['Commits',       fmt(stats.commits)],
    ['Lines Added',   fmt(stats.linesAdded, true),   add],
    ['Lines Deleted', fmt(stats.linesDeleted, true),  del],
    ['Net',           fmt(stats.netLines, true),      stats.netLines >= 0 ? add : del],
    ['Repos Worked',  fmt(stats.reposWorked)],
    ['PRs Approved',  fmt(stats.prsApproved)]
  ];

  return (
    <div style={card}>
      <div style={title}>Git Activity</div>
      <table style={tbl}>
        <tbody>
          {rows.map(([label, value, color]) => (
            <tr key={label}>
              <td style={lbl}>{label}</td>
              <td style={{ ...val, color: color ?? 'var(--vscode-foreground)' }}>{value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
