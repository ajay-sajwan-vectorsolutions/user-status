import * as vscode from 'vscode';
import { StatusPanel } from './panel';
import { GitHubProvider } from './providers/github';
import { ClaudeCodeProvider } from './providers/claudeCode';
import { Cache } from './cache';
import { Scheduler } from './scheduler';
import type { StatsData } from './types';

const REFRESH_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes

export function activate(context: vscode.ExtensionContext): void {
  const github = new GitHubProvider();
  const claude = new ClaudeCodeProvider();
  const cache = new Cache<StatsData>();
  const panel = new StatusPanel(context.extensionUri, github, claude, cache);
  const scheduler = new Scheduler(REFRESH_INTERVAL_MS, () => panel.refresh(true));

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('userStatus.panel', panel, {
      webviewOptions: { retainContextWhenHidden: true }
    }),
    vscode.commands.registerCommand('userStatus.refresh', () => {
      cache.clear();
      scheduler.triggerNow();
    }),
    { dispose: () => scheduler.stop() }
  );

  scheduler.start();
}

export function deactivate(): void {
  // Cleanup handled via context.subscriptions
}
