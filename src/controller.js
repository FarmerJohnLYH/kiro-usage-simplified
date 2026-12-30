const { createLogger } = require('./logger');
const { fetchUsage, checkLogin, classifyError, normalizeSettings, formatUsage, severity } = require('./usage');
const { fetchIdeUsage } = require('./ide');

const LOGIN_FAILURE_LIMIT = 10;
const INSTALL_URL = 'https://kiro.dev/docs/getting-started/installation/';

function createController(vscode, dependencies = {}) {
  const fetch = dependencies.fetchUsage || fetchUsage;
  const probe = dependencies.checkLogin || checkLogin;
  const schedule = dependencies.setTimeout || setTimeout;
  const unschedule = dependencies.clearTimeout || clearTimeout;
  const now = dependencies.now || (() => new Date());
  const item = vscode.window.createStatusBarItem('kiro-usage', vscode.StatusBarAlignment.Right, -1000);
  item.name = 'Kiro Usage';
  item.command = 'kiro-usage.statusClick';
  const output = dependencies.log ? undefined : vscode.window.createOutputChannel('kiro usage');
  const log = dependencies.log || createLogger(output);
  const subscriptions = output ? [item, output] : [item];
  let requestSequence = 0;
  let disposed = false;
  let started = false;
  let timer;
  let pending;
  let manualPending;
  let lastSuccess;
  let lastError;
  let lastLoggedCode;
  let loginWarning;
  let unavailableCount = 0;
  let checkSession = true;
  let settings;
  let clickTimer;

  function readSettings() {
    const config = vscode.workspace.getConfiguration('kiro-usage');
    // Executable selection is user/machine-controlled, never supplied by a workspace.
    const cli = config.inspect('cliPath');
    return normalizeSettings({
      accountSource: config.get('accountSource', 'ide'),
      cliPath: cli?.globalValue ?? cli?.defaultValue,
      refreshIntervalSeconds: config.get('refreshIntervalSeconds', 60),
      timeoutSeconds: config.get('timeoutSeconds', 30),
    });
  }

  function show(text, tooltip, background) {
    item.text = text;
    item.tooltip = tooltip;
    item.backgroundColor = background ? new vscode.ThemeColor(background) : undefined;
    item.accessibilityInformation = { label: `Kiro Usage: ${text.replace(/\$\([^)]*\)/g, '').trim()}` };
    item.show();
  }

  function renderSuccess(usage) {
    const level = severity(usage.percent);
    const dot = { low: '🟢', medium: '🟡', high: '🔴', unknown: '⚪' }[level];
    const source = usage.source === 'ide' ? 'IDE' : 'CLI';
    show(`${dot} ${formatUsage(usage)}`, `Kiro credit usage (${source})\nUpdated: ${lastSuccess.at.toLocaleString()}\nClick to refresh; double-click for daily calendar`, level === 'high' ? 'statusBarItem.errorBackground' : undefined);
  }

  function renderError(error) {
    const previous = lastSuccess ? `\nLast successful update: ${lastSuccess.at.toLocaleString()}\nPrevious usage: ${formatUsage(lastSuccess.usage)} (stale)` : '';
    const text = lastSuccess ? `$(warning) ${formatUsage(lastSuccess.usage)} (stale)` : `$(warning) Kiro: ${error.label}`;
    show(text, `${error.label}\n${error.message}${previous}\nClick to retry; use Kiro Usage: Open Settings to configure.`, 'statusBarItem.warningBackground');
    log('controller.renderError', error);
    lastLoggedCode = error.code;
  }

  function clearTimer() {
    if (timer !== undefined) unschedule(timer);
    timer = undefined;
  }

  function scheduleNext() {
    clearTimer();
    if (!disposed && settings.refreshIntervalSeconds > 0) {
      timer = schedule(() => { timer = undefined; void refresh(); }, Math.min(settings.refreshIntervalSeconds * 1000, new Date(now().getFullYear(), now().getMonth(), now().getDate()+1).getTime() - now().getTime()));
    }
  }

  function showManualProgress(request) {
    if (request.rendered || request.previousText !== undefined) return;
    // Replace the existing icon only; keep the usage, hover and accessible label stable.
    const text = item.text.replace(/^(?:🟢|🟡|🔴|⚪|\$\(warning\))(?= )/u, '$(loading~spin)');
    if (text !== item.text) {
      request.previousText = item.text;
      item.text = text;
    }
  }

  async function loadUsage(config, signal, requestLog) {
    const ideFirst = config.accountSource === 'ide';
    if (ideFirst) {
      const usage = await fetchIdeUsage(vscode, signal, requestLog);
      if (usage) return usage;
    }
    signal.throwIfAborted();
    try {
      // Avoid initiating a device login on every poll. Once authenticated,
      // keep the usual single CLI call until the session expires.
      if (checkSession && !process.env.KIRO_API_KEY) {
        requestLog('usage.cli.checkLogin', { executable: config.cliPath, args: ['whoami'] });
        await probe(config, signal);
        signal.throwIfAborted();
      }
      const usage = await fetch(config, signal, undefined, requestLog);
      if (!signal.aborted) checkSession = false;
      return usage;
    } catch (error) {
      const failure = classifyError(error);
      if (signal.aborted || failure.code !== 'auth') throw failure;
      checkSession = true;
      requestLog('usage.cli.signedOut');
      if (ideFirst) throw failure;
      const usage = await fetchIdeUsage(vscode, signal, requestLog);
      if (!usage) throw failure;
      return usage;
    }
  }

  async function promptLogin() {
    const zh = vscode.env.language?.startsWith('zh');
    const message = zh
      ? `Kiro Usage 连续 ${LOGIN_FAILURE_LIMIT} 次无法获取用量。请检查 IDE 登录状态，或在终端运行 kiro-cli login，然后点击刷新。`
      : `Kiro Usage could not retrieve usage after ${LOGIN_FAILURE_LIMIT} attempts. Check your IDE sign-in or run kiro-cli login in the terminal, then refresh.`;
    const open = zh ? '打开终端' : 'Open Terminal';
    const action = await vscode.window.showWarningMessage(message, open);
    if (!disposed && lastError?.code === 'auth' && action === open) {
      await vscode.commands.executeCommand('workbench.action.terminal.new');
    }
  }

  function refresh(manual = false) {
    log('controller.refresh.enter', { manual, disposed, pending: Boolean(pending) });
    if (disposed) return Promise.resolve();
    if (pending) {
      if (manual) { pending.manual = true; showManualProgress(pending); }
      return pending.promise;
    }
    clearTimer();
    if (!vscode.workspace.isTrusted) {
      log('controller.refresh.skipped', 'Workspace untrusted');
      show('$(lock) Kiro: Workspace untrusted', 'Trust this workspace before running Kiro CLI.');
      return Promise.resolve();
    }
    const request = { abort: new AbortController(), id: ++requestSequence, manual };
    const requestLog = (stage, detail) => log(`request:${request.id} ${stage}`, detail);
    requestLog('controller.refresh.begin', settings);
    const requestSettings = settings;
    pending = request;
    if (!lastSuccess && !lastError) show('⚪ Kiro', 'Kiro credit usage\nClick to refresh');
    if (manual) showManualProgress(request);
    request.promise = Promise.resolve().then(() => loadUsage(requestSettings, request.abort.signal, requestLog)).then(async usage => {
      if (disposed || pending !== request) return;
      unavailableCount = 0;
      lastSuccess = { usage, at: now() };
      lastError = undefined;
      if (lastLoggedCode) log('controller.refresh.recovered');
      lastLoggedCode = undefined;
      request.rendered = true;
      renderSuccess(usage);
      requestLog('controller.refresh.rendered', usage);
      await dependencies.onUsage?.(usage, lastSuccess.at);
    }).catch(error => {
      if (disposed || pending !== request) return;
      lastError = classifyError(error);
      requestLog('controller.refresh.error', lastError);
      // IDE session restoration can outlast extension activation. Count only
      // completed requests, including both the IDE lookup and CLI fallback.
      const unavailable = lastError.code === 'auth' ||
        (requestSettings.accountSource === 'ide' && lastError.code === 'missing');
      unavailableCount = unavailable ? unavailableCount + 1 : 0;
      if (unavailable && !lastSuccess && unavailableCount < LOGIN_FAILURE_LIMIT) {
        show('⚪ Kiro', 'Kiro credit usage\nClick to refresh');
        return;
      }
      const warn = unavailableCount === LOGIN_FAILURE_LIMIT;
      renderError(lastError);
      if (warn && !loginWarning) {
        loginWarning = promptLogin().catch(() => log('controller.loginPrompt.failed'))
          .finally(() => { loginWarning = undefined; });
      }
    }).finally(() => {
      requestLog('controller.refresh.complete');
      if (pending === request) {
        pending = undefined;
        if (!disposed) scheduleNext();
      }
    });
    return request.promise;
  }

  async function runManualRefresh() {
    await refresh(true);
    if (disposed || !lastError || unavailableCount) return;
    const action = await vscode.window.showWarningMessage(`Kiro Usage: ${lastError.label}. ${lastError.message}`, 'Open Settings', 'Installation Guide');
    if (disposed) return;
    if (action === 'Open Settings') await vscode.commands.executeCommand('workbench.action.openSettings', 'kiro-usage');
    if (action === 'Installation Guide') await vscode.env.openExternal(vscode.Uri.parse(INSTALL_URL));
  }

  function manualRefresh() {
    if (!manualPending) manualPending = runManualRefresh().finally(() => { manualPending = undefined; });
    return manualPending;
  }

  function restart() {
    clearTimer();
    const previous = settings;
    settings = readSettings();
    log('controller.restart.settings', settings);
    if (previous && (previous.accountSource !== settings.accountSource || previous.cliPath !== settings.cliPath)) {
      unavailableCount = 0;
      lastSuccess = undefined;
      lastLoggedCode = undefined;
      checkSession = true;
    }
    lastError = undefined;
    if (pending) {
      const old = pending;
      pending = undefined;
      if (old.previousText !== undefined) item.text = old.previousText;
      old.abort.abort();
    }
    return refresh();
  }

  function start() {
    if (started || disposed) return;
    started = true;
    subscriptions.push(
      vscode.commands.registerCommand('kiro-usage.refresh', manualRefresh),
      vscode.commands.registerCommand('kiro-usage.statusClick', () => {
        if (clickTimer !== undefined) { unschedule(clickTimer); clickTimer = undefined; dependencies.openCalendar?.(); }
        else clickTimer = schedule(() => { clickTimer = undefined; void manualRefresh(); }, 450);
      }),
      vscode.commands.registerCommand('kiro-usage.openCalendar', () => dependencies.openCalendar?.()),
      vscode.commands.registerCommand('kiro-usage.openSettings', () => vscode.commands.executeCommand('workbench.action.openSettings', 'kiro-usage')),
      vscode.workspace.onDidChangeConfiguration(event => {
        if (event.affectsConfiguration('kiro-usage')) void restart();
      }),
      vscode.workspace.onDidGrantWorkspaceTrust(() => { void restart(); }),
    );
    void restart();
  }

  function dispose() {
    if (disposed) return;
    log('controller.dispose');
    disposed = true;
    if (clickTimer !== undefined) unschedule(clickTimer);
    clearTimer();
    pending?.abort.abort();
    pending = undefined;
    for (const subscription of subscriptions) subscription.dispose();
  }

  function getStatus() {
    return { text: item.text, tooltip: item.tooltip, errorCode: lastError?.code, refreshing: Boolean(pending), disposed };
  }

  return { start, refresh, dispose, getStatus };
}

module.exports = { createController };
