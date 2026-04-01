import { GitHubProvider } from '../src/providers/github';

describe('GitHubProvider.buildDateRange', () => {
  it('daily: from is start of today, to is end of today', () => {
    const { from, to } = GitHubProvider.buildDateRange('daily');
    const today = new Date().toISOString().slice(0, 10);
    expect(from).toContain(today);
    expect(to).toContain(today);
  });

  it('weekly: from is 7 days ago', () => {
    const { from } = GitHubProvider.buildDateRange('weekly');
    const d = new Date();
    d.setDate(d.getDate() - 7);
    expect(from).toContain(d.toISOString().slice(0, 10));
  });

  it('monthly: from is 30 days ago', () => {
    const { from } = GitHubProvider.buildDateRange('monthly');
    const d = new Date();
    d.setDate(d.getDate() - 30);
    expect(from).toContain(d.toISOString().slice(0, 10));
  });
});

describe('GitHubProvider.calcLineStats', () => {
  it('sums additions and deletions across repos', () => {
    const repos = [
      { nodes: [{ additions: 100, deletions: 20 }, { additions: 50, deletions: 10 }] },
      { nodes: [{ additions: 200, deletions: 80 }] }
    ];
    const result = GitHubProvider.calcLineStats(repos);
    expect(result.linesAdded).toBe(350);
    expect(result.linesDeleted).toBe(110);
    expect(result.netLines).toBe(240);
  });

  it('returns zeros for empty repos', () => {
    const result = GitHubProvider.calcLineStats([]);
    expect(result.linesAdded).toBe(0);
    expect(result.linesDeleted).toBe(0);
    expect(result.netLines).toBe(0);
  });

  it('handles repos with empty node lists', () => {
    const result = GitHubProvider.calcLineStats([{ nodes: [] }]);
    expect(result.linesAdded).toBe(0);
    expect(result.linesDeleted).toBe(0);
  });
});
