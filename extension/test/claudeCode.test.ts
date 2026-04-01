import { ClaudeCodeProvider } from '../src/providers/claudeCode';

describe('ClaudeCodeProvider.parseLiveTodayStats', () => {
  it('parses a valid file', () => {
    const raw = JSON.stringify({
      totalTokens: 288330,
      cost: 1.15,
      conversations: 1
    });
    const result = ClaudeCodeProvider.parseLiveTodayStats(raw);
    expect(result.tokensUsed).toBe(288330);
    expect(result.cost).toBe(1.15);
    expect(result.sessions).toBe(1);
    expect(result.contextRemainingPercent).toBeNull();
  });

  it('returns zeros for empty object', () => {
    const result = ClaudeCodeProvider.parseLiveTodayStats('{}');
    expect(result.tokensUsed).toBe(0);
    expect(result.cost).toBe(0);
    expect(result.sessions).toBe(0);
  });

  it('throws on invalid JSON', () => {
    expect(() => ClaudeCodeProvider.parseLiveTodayStats('not-json')).toThrow();
  });
});

describe('ClaudeCodeProvider.aggregateSnapshots', () => {
  it('sums tokens, cost, sessions across rows', () => {
    const rows = [
      { tokens: 100000, cost: 0.50, sessions: 2 },
      { tokens: 200000, cost: 1.00, sessions: 3 }
    ];
    const result = ClaudeCodeProvider.aggregateSnapshots(rows);
    expect(result.tokensUsed).toBe(300000);
    expect(result.cost).toBeCloseTo(1.50);
    expect(result.sessions).toBe(5);
    expect(result.contextRemainingPercent).toBeNull();
  });

  it('returns zeros for empty input', () => {
    const result = ClaudeCodeProvider.aggregateSnapshots([]);
    expect(result.tokensUsed).toBe(0);
    expect(result.cost).toBe(0);
    expect(result.sessions).toBe(0);
  });
});
