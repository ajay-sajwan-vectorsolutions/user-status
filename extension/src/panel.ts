import * as vscode from 'vscode';
import type { HostMessage, WebViewMessage, Period, StatsData } from './types';
import type { GitHubProvider } from './providers/github';
import type { ClaudeCodeProvider } from './providers/claudeCode';
import type { Cache } from './cache';

const CACHE_TTL_MS = 2 * 60 * 1000;

export class StatusPanel implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private currentPeriod: Period = 'daily';

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly github: GitHubProvider,
    private readonly claude: ClaudeCodeProvider,
    private readonly cache: Cache<StatsData>
  ) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'dist')]
    };

    webviewView.webview.html = this.buildHtml(webviewView.webview);

    webviewView.webview.onDidReceiveMessage((msg: WebViewMessage) => {
      switch (msg.type) {
        case 'refresh':
          this.cache.clear();
          void this.refresh(false);
          break;
        case 'changePeriod':
          this.currentPeriod = msg.period;
          this.cache.delete(msg.period);
          void this.refresh(false);
          break;
        case 'connectGitHub':
          void this.connectAndRefresh();
          break;
      }
    });

    // Initial load: silent auth (no pop-up)
    void this.refresh(true);
  }

  async refresh(silent: boolean): Promise<void> {
    if (!this.view) return;

    const cached = this.cache.get(this.currentPeriod);
    if (cached) {
      this.post({ type: 'stats', data: cached });
      return;
    }

    this.post({ type: 'loading' });

    try {
      const identity = await this.github.authenticate(silent);
      if (!identity) {
        this.post({ type: 'needsAuth' });
        return;
      }

      const [git, claude] = await Promise.all([
        this.github.getStats(this.currentPeriod),
        this.claude.getStats(this.currentPeriod)
      ]);

      const data: StatsData = {
        period: this.currentPeriod,
        git,
        claude,
        userLogin: identity.login,
        avatarUrl: identity.avatarUrl,
        updatedAt: Date.now()
      };

      this.cache.set(this.currentPeriod, data, CACHE_TTL_MS);
      this.post({ type: 'stats', data });
    } catch (err) {
      this.post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }

  private async connectAndRefresh(): Promise<void> {
    try {
      await this.github.authenticate(false);
      await this.refresh(false);
    } catch {
      this.post({ type: 'error', message: 'GitHub authentication failed.' });
    }
  }

  private post(msg: HostMessage): void {
    void this.view?.webview.postMessage(msg);
  }

  private buildHtml(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview.js')
    );
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none'; script-src ${webview.cspSource}; style-src 'unsafe-inline';">
  <title>User Status</title>
</head>
<body>
  <div id="root"></div>
  <script src="${scriptUri}"></script>
</body>
</html>`;
  }
}
