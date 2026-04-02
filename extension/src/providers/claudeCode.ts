import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import Database from 'better-sqlite3';
import type { ClaudeStats, Period } from '../types';

interface LiveTodayFile {
  totalTokens?: number;
  cost?: number;
  conversations?: number;
}

interface SnapshotRow {
  tokens: number;
  cost: number;
  sessions: number;
}

export class ClaudeCodeProvider {
  private readonly claudeDir = path.join(os.homedir(), '.claude');

  async getStats(period: Period): Promise<ClaudeStats> {
    return period === 'daily' ? this.readDailyFile() : this.queryDb(period);
  }

  private readDailyFile(): ClaudeStats {
    const filePath = path.join(this.claudeDir, 'live-today-stats.json');
    try {
      const raw = fs.readFileSync(filePath, 'utf-8');
      return ClaudeCodeProvider.parseLiveTodayStats(raw);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        return { tokensUsed: 0, cost: 0, sessions: 0, contextRemainingPercent: null };
      }
      throw err;
    }
  }

  private queryDb(period: Period): ClaudeStats {
    const dbPath = path.join(this.claudeDir, 'analytics.db');
    let db: InstanceType<typeof Database>;
    try {
      db = new Database(dbPath, { readonly: true });
    } catch {
      return { tokensUsed: 0, cost: 0, sessions: 0, contextRemainingPercent: null };
    }

    const days = period === 'weekly' ? 7 : 30;
    const since = new Date();
    since.setDate(since.getDate() - days);
    const sinceStr = since.toISOString().slice(0, 10);

    try {
      const rows = db
        .prepare('SELECT tokens, cost, sessions FROM daily_snapshots WHERE date >= ?')
        .all(sinceStr) as SnapshotRow[];
      return ClaudeCodeProvider.aggregateSnapshots(rows);
    } finally {
      db.close();
    }
  }

  static parseLiveTodayStats(raw: string): ClaudeStats {
    const data = JSON.parse(raw) as LiveTodayFile;
    return {
      tokensUsed: data.totalTokens ?? 0,
      cost: data.cost ?? 0,
      sessions: data.conversations ?? 0,
      contextRemainingPercent: null
    };
  }

  static aggregateSnapshots(rows: SnapshotRow[]): ClaudeStats {
    const totals = rows.reduce(
      (acc, row) => ({
        tokensUsed: acc.tokensUsed + (row.tokens ?? 0),
        cost: acc.cost + (row.cost ?? 0),
        sessions: acc.sessions + (row.sessions ?? 0)
      }),
      { tokensUsed: 0, cost: 0, sessions: 0 }
    );
    return { ...totals, contextRemainingPercent: null };
  }
}
