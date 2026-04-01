import * as vscode from 'vscode';
import type { GitStats, Period } from '../types';

const GH_GRAPHQL = 'https://api.github.com/graphql';

interface CommitNode { additions: number; deletions: number; }
interface RepoHistory { nodes: CommitNode[]; }

const VIEWER_QUERY = `query { viewer { login avatarUrl id } }`;

const CONTRIBUTIONS_QUERY = `
  query Contributions($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        commitContributionsByRepository(maxRepositories: 25) {
          repository { owner { login } name }
        }
      }
    }
  }
`;

const REPO_STATS_QUERY = `
  query RepoStats($owner: String!, $name: String!, $since: GitTimestamp!, $until: GitTimestamp!, $authorId: ID!) {
    repository(owner: $owner, name: $name) {
      defaultBranchRef {
        target {
          ... on Commit {
            history(since: $since, until: $until, author: { id: $authorId }) {
              nodes { additions deletions }
            }
          }
        }
      }
    }
  }
`;

const PR_APPROVALS_QUERY = `
  query PRApprovals($q: String!) {
    search(query: $q, type: ISSUE, first: 1) { issueCount }
  }
`;

export class GitHubProvider {
  private token: string | undefined;
  private viewerLogin: string | undefined;
  private viewerAvatarUrl: string | undefined;
  private viewerNodeId: string | undefined;

  /** Idempotent: returns cached identity if already authenticated.
   *  silent=true: no OAuth pop-up if session is gone (for background refreshes). */
  async authenticate(silent = false): Promise<{ login: string; avatarUrl: string } | null> {
    if (this.token && this.viewerLogin && this.viewerAvatarUrl) {
      return { login: this.viewerLogin, avatarUrl: this.viewerAvatarUrl };
    }

    const session = await vscode.authentication.getSession(
      'github',
      ['read:user', 'repo'],
      { createIfNone: !silent, silent }
    );

    if (!session) return null;

    this.token = session.accessToken;

    const data = await this.gql<{ viewer: { login: string; avatarUrl: string; id: string } }>(
      VIEWER_QUERY, {}
    );
    this.viewerLogin = data.viewer.login;
    this.viewerAvatarUrl = data.viewer.avatarUrl;
    this.viewerNodeId = data.viewer.id;

    return { login: data.viewer.login, avatarUrl: data.viewer.avatarUrl };
  }

  async getStats(period: Period): Promise<GitStats> {
    if (!this.token || !this.viewerLogin || !this.viewerNodeId) {
      throw new Error('Not authenticated — call authenticate() first.');
    }

    const { from, to } = GitHubProvider.buildDateRange(period);

    const contribData = await this.gql<{
      user: {
        contributionsCollection: {
          totalCommitContributions: number;
          commitContributionsByRepository: Array<{
            repository: { owner: { login: string }; name: string };
          }>;
        };
      };
    }>(CONTRIBUTIONS_QUERY, { login: this.viewerLogin, from, to });

    const collection = contribData.user.contributionsCollection;
    const commits = collection.totalCommitContributions;
    const reposWorked = collection.commitContributionsByRepository.length;

    const repoHistories = (
      await Promise.all(
        collection.commitContributionsByRepository.map(({ repository }) =>
          this.gql<{
            repository: {
              defaultBranchRef: { target: { history: RepoHistory } } | null;
            };
          }>(REPO_STATS_QUERY, {
            owner: repository.owner.login,
            name: repository.name,
            since: from,
            until: to,
            authorId: this.viewerNodeId
          })
        )
      )
    )
      .map(repoData => repoData.repository.defaultBranchRef?.target?.history)
      .filter((h): h is RepoHistory => h !== undefined);

    const { linesAdded, linesDeleted, netLines } = GitHubProvider.calcLineStats(repoHistories);

    const fromDate = from.slice(0, 10);
    const toDate = to.slice(0, 10);
    const prQuery = `is:pr reviewed-by:${this.viewerLogin} review:approved merged:${fromDate}..${toDate}`;
    const prData = await this.gql<{ search: { issueCount: number } }>(
      PR_APPROVALS_QUERY, { q: prQuery }
    );

    return {
      commits,
      linesAdded,
      linesDeleted,
      netLines,
      reposWorked,
      prsApproved: prData.search.issueCount
    };
  }

  private async gql<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    const response = await fetch(GH_GRAPHQL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ query, variables })
    });
    const json = await response.json() as { data: T; errors?: unknown[] };
    if (json.errors?.length) {
      throw new Error(`GitHub API: ${JSON.stringify(json.errors)}`);
    }
    return json.data;
  }

  static buildDateRange(period: Period): { from: string; to: string } {
    const now = new Date();

    // Derive the date string via toISOString() to match how tests (and callers)
    // compute date strings: `new Date().toISOString().slice(0, 10)`.
    // This correctly handles DST transitions and timezone offsets.
    const toDateStr = now.toISOString().slice(0, 10);
    const to = `${toDateStr}T23:59:59.999Z`;

    const fromDate = new Date(now);
    if (period !== 'daily') {
      fromDate.setDate(fromDate.getDate() - (period === 'weekly' ? 7 : 30));
    }
    const fromDateStr = fromDate.toISOString().slice(0, 10);
    const from = `${fromDateStr}T00:00:00.000Z`;

    return { from, to };
  }

  static calcLineStats(repos: RepoHistory[]): Pick<GitStats, 'linesAdded' | 'linesDeleted' | 'netLines'> {
    let linesAdded = 0;
    let linesDeleted = 0;
    for (const repo of repos) {
      for (const node of repo.nodes) {
        linesAdded += node.additions;
        linesDeleted += node.deletions;
      }
    }
    return { linesAdded, linesDeleted, netLines: linesAdded - linesDeleted };
  }
}
