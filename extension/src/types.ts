export type Period = 'daily' | 'weekly' | 'monthly';

export interface GitStats {
  commits: number;
  linesAdded: number;
  linesDeleted: number;
  netLines: number;
  reposWorked: number;
  prsApproved: number;
}

export interface ClaudeStats {
  tokensUsed: number;
  cost: number;
  sessions: number;
  contextRemainingPercent: number | null;
}

export interface StatsData {
  period: Period;
  git: GitStats;
  claude: ClaudeStats;
  userLogin: string;
  avatarUrl: string;
  updatedAt: number;
}

// Extension host → WebView
export type HostMessage =
  | { type: 'stats'; data: StatsData }
  | { type: 'loading' }
  | { type: 'error'; message: string }
  | { type: 'needsAuth' };

// WebView → Extension host
export type WebViewMessage =
  | { type: 'refresh' }
  | { type: 'changePeriod'; period: Period }
  | { type: 'connectGitHub' };
