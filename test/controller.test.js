const test = require('node:test');
const assert = require('node:assert/strict');
const { createController } = require('../src/controller');
const { UsageError } = require('../src/usage');

const usage = { used: 25, total: 100, percent: 25 };
const tick = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
  let resolve, reject;
  const promise = new Promise((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
function harness(t, fetch = async () => usage, values = {}) {
  const commands = new Map();
  const timers = new Map();
  const logs = [], warnings = [], external = [], executions = [];
  let configListener, trustListener, nextTimer = 0;
  const item = { show() { assert.ok(!this.disposed); }, dispose() { this.disposed = true; } };
  const disposable = (cleanup = () => {}) => ({ dispose: cleanup });
  const output = { appendLine: line => logs.push(line), dispose() { this.disposed = true; } };
  const vscode = {
    StatusBarAlignment: { Right: 2 }, ThemeColor: class { constructor(id) { this.id = id; } },
    window: {
      createStatusBarItem: () => item, createOutputChannel: () => output,
      showWarningMessage: async (...args) => { warnings.push(args); return values.action; },
    },
    commands: {
      registerCommand: (id, fn) => { commands.set(id, fn); return disposable(() => commands.delete(id)); },
      executeCommand: async (...args) => {
        executions.push(args);
        if (args[0] === 'kiro.usageLimits.getUsageLimits') return values.ide?.();
      },
    },
    workspace: {
      isTrusted: values.isTrusted !== false,
      getConfiguration: () => ({ get: (key, fallback) => values[key] ?? fallback, inspect: () => ({ defaultValue: 'kiro-cli', globalValue: values.cliPath, workspaceValue: values.workspaceCliPath }) }),
      onDidChangeConfiguration: listener => { configListener = listener; return disposable(() => { configListener = undefined; }); },
      onDidGrantWorkspaceTrust: listener => { trustListener = listener; return disposable(() => { trustListener = undefined; }); },
    },
    env: { language: values.language, openExternal: async uri => external.push(uri) }, Uri: { parse: url => url },
  };
  const calls = [];
  const opened = [];
  const controller = createController(vscode, {
    openCalendar: () => opened.push(true),
    checkLogin: values.probe || (async () => {}),
    onUsage: values.onUsage,
    fetchUsage: (...args) => { calls.push(args); return fetch(...args); },
    now: () => new Date('2026-11-08T04:00:00Z'),
    setTimeout: (fn, ms) => { timers.set(++nextTimer, { fn, ms }); return nextTimer; },
    clearTimeout: id => timers.delete(id),
  });
  t.after(() => controller.dispose());
  const change = (newValues, relevant = true) => { Object.assign(values, newValues); configListener({ affectsConfiguration: () => relevant }); };
  const fire = () => { const [id, timer] = [...timers][0]; timers.delete(id); timer.fn(); };
  return { controller, opened, item, commands, timers, logs, warnings, external, executions, values, calls, output, change, fire, trust: () => { vscode.workspace.isTrusted = true; trustListener(); } };
}

test('startup, status, accessibility, commands, timer and repeated start', async t => {
  const h = harness(t);
  h.controller.start(); h.controller.start();
  assert.equal(h.item.text, '⚪ Kiro');
  await tick();
  assert.equal(h.calls.length, 1);
  assert.equal(h.item.text, '🟢 25/100 · 25%');
  assert.equal(h.item.command, 'kiro-usage.statusClick');
  assert.match(h.item.accessibilityInformation.label, /25\/100/);
  assert.equal(h.timers.size, 1);
  assert.equal([...h.timers.values()][0].ms, 60000);
  assert.equal(h.commands.size, 4);
  assert.equal(h.warnings.length, 0);
});
test('poll only after completion; concurrent refreshes share a request', async t => {
  const d = deferred(); const h = harness(t, () => d.promise);
  h.controller.start();
  const a = h.controller.refresh(), b = h.controller.refresh();
  assert.equal(a, b);
  await tick();
  assert.equal(h.calls.length, 1); assert.equal(h.timers.size, 0);
  d.resolve(usage); await a;
  assert.equal(h.timers.size, 1);
  h.fire(); await tick();
  assert.equal(h.calls.length, 2); assert.equal(h.timers.size, 1);
});
test('manual-only mode still refreshes on start and command', async t => {
  const h = harness(t, undefined, { refreshIntervalSeconds: 0 });
  h.controller.start(); await tick();
  assert.equal(h.timers.size, 0);
  await h.commands.get('kiro-usage.refresh')();
  assert.equal(h.calls.length, 2); assert.equal(h.timers.size, 0);
});
test('refresh preserves usage, severity, tooltip and accessibility until completion', async t => {
  const d = deferred(); let count = 0;
  const h = harness(t, () => ++count === 1 ? Promise.resolve({ used: 95, total: 100, percent: 95 }) : d.promise);
  h.controller.start(); await tick();
  const before = { text: h.item.text, tooltip: h.item.tooltip, backgroundColor: h.item.backgroundColor, accessibilityInformation: h.item.accessibilityInformation };
  const request = h.controller.refresh(); await tick();
  assert.ok(h.controller.getStatus().refreshing);
  assert.deepEqual({ text: h.item.text, tooltip: h.item.tooltip, backgroundColor: h.item.backgroundColor, accessibilityInformation: h.item.accessibilityInformation }, before);
  d.resolve(usage); await request;
  assert.equal(h.item.text, '🟢 25/100 · 25%');
  assert.equal(h.item.backgroundColor, undefined);
});
test('retry preserves the error display until a new result arrives', async t => {
  const d = deferred(); let count = 0;
  const h = harness(t, () => ++count === 1 ? Promise.reject(new UsageError('missing')) : d.promise, { accountSource: 'cli' });
  h.controller.start(); await tick();
  const before = { text: h.item.text, tooltip: h.item.tooltip, backgroundColor: h.item.backgroundColor };
  const request = h.controller.refresh(); await tick();
  assert.deepEqual({ text: h.item.text, tooltip: h.item.tooltip, backgroundColor: h.item.backgroundColor }, before);
  d.resolve(usage); await request;
  assert.equal(h.item.text, '🟢 25/100 · 25%');
});

for (const percent of [25, 60, 95, null]) {
  test(`manual refresh replaces only the status icon at ${percent}%`, async t => {
    const d = deferred(); let count = 0;
    const value = { used: percent ?? 0, total: percent === null ? 0 : 100, percent };
    const h = harness(t, () => ++count === 1 ? Promise.resolve(value) : d.promise);
    h.controller.start(); await tick();
    const before = { ...h.item };
    const request = h.commands.get('kiro-usage.refresh')();
    assert.equal(h.item.text, '$(loading~spin)' + before.text.slice(before.text.indexOf(' ')));
    assert.equal(h.item.tooltip, before.tooltip);
    assert.equal(h.item.backgroundColor, before.backgroundColor);
    assert.equal(h.item.accessibilityInformation, before.accessibilityInformation);
    d.resolve(value); await request;
    assert.equal(h.item.text, before.text);
    assert.equal(h.controller.getStatus().refreshing, false);
  });
}

test('click during automatic refresh shows one spinner and shares the running request', async t => {
  const d = deferred(); let count = 0;
  const h = harness(t, () => ++count === 1 ? Promise.resolve(usage) : d.promise);
  h.controller.start(); await tick();
  h.fire(); await tick();
  assert.equal(h.item.text, '🟢 25/100 · 25%');
  const command = h.commands.get('kiro-usage.refresh');
  const a = command(), b = command();
  assert.equal(a, b);
  assert.equal(h.calls.length, 2);
  assert.equal(h.item.text, '$(loading~spin) 25/100 · 25%');
  d.resolve(usage); await a;
  assert.equal(h.item.text, '🟢 25/100 · 25%');
  assert.equal(h.timers.size, 1);
});

test('click during first load uses the reserved icon slot', async t => {
  const d = deferred(); const h = harness(t, () => d.promise);
  h.controller.start();
  assert.equal(h.item.text, '⚪ Kiro');
  const request = h.commands.get('kiro-usage.refresh')();
  assert.equal(h.item.text, '$(loading~spin) Kiro');
  d.resolve(usage); await request;
  assert.equal(h.calls.length, 1);
  assert.equal(h.item.text, '🟢 25/100 · 25%');
});

test('manual failure clears the spinner; retry replaces only the warning icon', async t => {
  let d = deferred(); let count = 0;
  const h = harness(t, () => ++count === 1 ? Promise.resolve(usage) : d.promise);
  h.controller.start(); await tick();
  const first = h.commands.get('kiro-usage.refresh')();
  await tick(); d.reject(new UsageError('timeout')); await first;
  assert.equal(h.item.text, '$(warning) 25/100 · 25% (stale)');
  assert.equal(h.warnings.length, 1);
  d = deferred();
  const retry = h.commands.get('kiro-usage.refresh')();
  assert.equal(h.item.text, '$(loading~spin) 25/100 · 25% (stale)');
  d.resolve(usage); await retry;
  assert.equal(h.item.text, '🟢 25/100 · 25%');
});

test('manual retry without a local CLI keeps the error text and restores warning', async t => {
  const d = deferred(); let count = 0;
  const h = harness(t, () => ++count === 1 ? Promise.reject(new UsageError('missing')) : d.promise, { accountSource: 'cli' });
  h.controller.start(); await tick();
  const before = { ...h.item };
  const retry = h.commands.get('kiro-usage.refresh')();
  assert.equal(h.item.text, before.text.replace('$(warning)', '$(loading~spin)'));
  assert.equal(h.item.tooltip, before.tooltip);
  await tick(); d.reject(new UsageError('missing')); await retry;
  assert.equal(h.item.text, before.text);
  assert.equal(h.warnings.length, 1);
});

for (const changePath of [false, true]) {
  test(`configuration change clears manual spinner (change path: ${changePath})`, async t => {
    const old = deferred(), next = deferred(); let count = 0;
    const h = harness(t, () => ++count === 1 ? Promise.resolve(usage) : count === 2 ? old.promise : next.promise);
    h.controller.start(); await tick();
    const manual = h.commands.get('kiro-usage.refresh')(); await tick();
    assert.equal(h.item.text, '$(loading~spin) 25/100 · 25%');
    h.change(changePath ? { cliPath: '/new/kiro-cli' } : { timeoutSeconds: 60 });
    assert.equal(h.calls[1][1].aborted, true);
    const expected = changePath ? '⚪ Kiro' : '🟢 25/100 · 25%';
    assert.equal(h.item.text, expected);
    old.resolve({ used: 95, total: 100, percent: 95 }); await manual;
    assert.equal(h.item.text, expected);
    next.resolve(usage); await tick();
    assert.equal(h.item.text, '🟢 25/100 · 25%');
  });
}
test('missing CLI is silent in background, retries and recovers', async t => {
  let missing = true;
  const h = harness(t, async () => { if (missing) throw new UsageError('missing'); return usage; }, { accountSource: 'cli' });
  h.controller.start(); await tick();
  assert.match(h.item.text, /CLI not found/); assert.equal(h.warnings.length, 0);
  assert.match(h.item.tooltip, /Install Kiro CLI/); assert.equal(h.logs.filter(line => line.includes('controller.refresh.error')).length, 1);
  h.fire(); await tick(); assert.equal(h.logs.filter(line => line.includes('controller.refresh.error')).length, 2);
  missing = false; h.fire(); await tick();
  assert.equal(h.item.text, '🟢 25/100 · 25%');
  assert.equal(h.controller.getStatus().errorCode, undefined); assert.ok(h.logs.some(line => line.includes('controller.refresh.recovered')));
});
for (const code of ['timeout', 'format', 'incompatible', 'output', 'permission', 'failed', 'config']) {
  test(`background failure: ${code}`, async t => {
    const h = harness(t, async () => { throw new UsageError(code); });
    h.controller.start(); await tick();
    assert.equal(h.controller.getStatus().errorCode, code);
    assert.equal(h.warnings.length, 0); assert.equal(h.timers.size, 1);
    assert.equal(h.item.backgroundColor.id, 'statusBarItem.warningBackground');
  });
}
test('failed refresh explicitly marks previous values stale and keeps last success time', async t => {
  let failed = false;
  const h = harness(t, async () => { if (failed) throw new UsageError('timeout'); return usage; });
  h.controller.start(); await tick(); failed = true;
  await h.controller.refresh();
  assert.equal(h.item.text, '$(warning) 25/100 · 25% (stale)');
  assert.match(h.item.tooltip, /Last successful update/);
  assert.match(h.item.tooltip, /Request timed out/);
  failed = false; await h.controller.refresh(); assert.doesNotMatch(h.item.text, /stale/);
});
test('high usage background clears after recovery to low usage or zero quota', async t => {
  let next = { used: 91, total: 100, percent: 91 };
  const h = harness(t, async () => next);
  h.controller.start(); await tick(); assert.equal(h.item.backgroundColor.id, 'statusBarItem.errorBackground');
  next = usage; await h.controller.refresh(); assert.equal(h.item.backgroundColor, undefined);
  next = { used: 0, total: 0, percent: null }; await h.controller.refresh(); assert.equal(h.item.text, '⚪ 0/0 · n/a');
  next = { used: 60, total: 100, percent: 60 }; await h.controller.refresh(); assert.match(h.item.text, /🟡/);
});
test('manual non-login errors offer settings and installation help with concise notifications', async t => {
  const h = harness(t, async () => { throw { stdout: 'private-token=DO-NOT-LOG', stderr: 'Network failure' }; }, { accountSource: 'cli', action: 'Open Settings' });
  h.controller.start(); await tick(); await h.commands.get('kiro-usage.refresh')();
  assert.equal(h.warnings.length, 1); assert.deepEqual(h.executions[0], ['workbench.action.openSettings', 'kiro-usage']);
  h.values.action = 'Installation Guide'; await h.commands.get('kiro-usage.refresh')();
  assert.equal(h.external[0], 'https://kiro.dev/docs/getting-started/installation/');
  h.values.action = undefined; await h.commands.get('kiro-usage.refresh')();
  assert.doesNotMatch(JSON.stringify([h.warnings, h.item]), /DO-NOT-LOG/);
  assert.doesNotMatch(h.logs.join('\n'), /DO-NOT-LOG/);
  await h.commands.get('kiro-usage.openSettings')(); assert.equal(h.executions.length, 2);
});
test('configuration change aborts old request and discards its late result', async t => {
  const old = deferred(); let count = 0;
  const h = harness(t, () => ++count === 1 ? old.promise : Promise.resolve(usage));
  h.controller.start(); await tick();
  h.change({ cliPath: '/new/kiro-cli', refreshIntervalSeconds: 300, timeoutSeconds: 60 });
  assert.equal(h.calls[0][1].aborted, true);
  await tick(); old.resolve({ used: 99, total: 100, percent: 99 }); await tick();
  assert.equal(h.item.text, '🟢 25/100 · 25%'); assert.equal(h.timers.size, 1);
  assert.equal([...h.timers.values()][0].ms, 300000);
  assert.equal(h.calls[1][0].timeoutSeconds, 60);
});
test('late rejection after configuration change cannot replace current state', async t => {
  const old = deferred(); let count = 0;
  const h = harness(t, () => ++count === 1 ? old.promise : Promise.resolve(usage));
  h.controller.start(); await tick(); h.change({ timeoutSeconds: 60 }); await tick();
  old.reject(new UsageError('timeout')); await tick();
  assert.equal(h.controller.getStatus().errorCode, undefined); assert.equal(h.timers.size, 1);
});
test('path switch drops usage from the previous CLI/account', async t => {
  let failed = false;
  const h = harness(t, async () => { if (failed) throw new UsageError('missing'); return usage; }, { accountSource: 'cli' });
  h.controller.start(); await tick(); failed = true; h.change({ cliPath: '/missing/kiro-cli' }); await tick();
  assert.match(h.item.text, /CLI not found/); assert.doesNotMatch(h.item.text, /25\/100/);
});
test('workspace cannot override executable and unrelated changes do not refresh', async t => {
  const h = harness(t, undefined, { workspaceCliPath: '/untrusted/command' });
  h.controller.start(); await tick(); assert.equal(h.calls[0][0].cliPath, 'kiro-cli');
  h.change({}, false); await tick(); assert.equal(h.calls.length, 1);
});
test('restricted workspace executes nothing; granting trust starts polling', async t => {
  const h = harness(t, undefined, { isTrusted: false });
  h.controller.start(); await tick();
  assert.equal(h.calls.length, 0); assert.equal(h.timers.size, 0); assert.match(h.item.text, /untrusted/);
  h.trust(); await tick(); assert.equal(h.calls.length, 1);
});
test('dispose clears timer, commands and UI and is idempotent', async t => {
  const h = harness(t); h.controller.start(); await tick();
  h.controller.dispose(); h.controller.dispose(); h.controller.start(); await h.controller.refresh();
  assert.equal(h.timers.size, 0); assert.equal(h.commands.size, 0); assert.equal(h.calls.length, 1);
  assert.ok(h.item.disposed); assert.ok(h.output.disposed); assert.ok(h.controller.getStatus().disposed);
});
test('dispose during request aborts and ignores late results', async t => {
  const d = deferred(); const h = harness(t, () => d.promise);
  h.controller.start(); await tick(); h.controller.dispose();
  assert.equal(h.calls[0][1].aborted, true);
  d.resolve(usage); await tick(); assert.equal(h.timers.size, 0);
});
test('dispose during failed manual refresh suppresses notification', async t => {
  const d = deferred(); const h = harness(t, () => d.promise);
  h.controller.start(); const command = h.commands.get('kiro-usage.refresh')();
  await tick(); h.controller.dispose(); d.reject(new UsageError('missing')); await command;
  assert.equal(h.warnings.length, 0);
});
test('repeated clicks coalesce into a single unavailable result', async t => {
  const d = deferred(); const h = harness(t, () => d.promise);
  h.controller.start();
  const command = h.commands.get('kiro-usage.refresh');
  const first = command(), second = command();
  assert.equal(first, second);
  await tick(); d.reject(new UsageError('auth'));
  await Promise.all([first, second]);
  assert.equal(h.calls.length, 1); assert.equal(h.warnings.length, 0);
});

test('double status click opens calendar without changing status or refreshing',async t=>{
  const h=harness(t);h.controller.start();await tick();const before={...h.item};
  const click=h.commands.get('kiro-usage.statusClick');click();click();await tick();
  assert.equal(h.opened.length,1);assert.equal(h.calls.length,1);assert.equal(h.item.text,before.text);assert.equal(h.item.backgroundColor,before.backgroundColor);assert.equal(h.timers.size,1);
});
test('single status click refreshes after double-click window',async t=>{
  const h=harness(t);h.controller.start();await tick();h.commands.get('kiro-usage.statusClick')();
  const [id,timer]=[...h.timers].find(([,timer])=>timer.ms===450);h.timers.delete(id);timer.fn();await tick();assert.equal(h.calls.length,2);
});

const signedOut = async () => { throw { stdout: 'Code: TEST-CODE', stderr: 'Not logged in' }; };
const ideUsage = () => ({ data: {
  userInfo: { email: 'private@example.org' },
  usageBreakdowns: [{ type: 'CREDIT', currentUsage: 85, usageLimit: 100 }],
} });

test('signed-out CLI uses IDE silently, records usage, and reverts to the CLI when available', async t => {
  let loggedIn = false, probes = 0;
  const recorded = [];
  const h = harness(t, undefined, {
    accountSource: 'cli',
    probe: async () => { probes++; if (!loggedIn) await signedOut(); },
    ide: ideUsage,
    onUsage: entry => recorded.push(entry),
  });
  h.controller.start(); await tick();
  assert.equal(h.calls.length, 0);
  assert.equal(h.item.text, '🟡 85/100 · 85%');
  assert.match(h.item.tooltip, /IDE/);
  assert.equal(h.warnings.length, 0);
  assert.equal(recorded[0].source, 'ide');
  assert.doesNotMatch(h.logs.join(' '), /TEST-CODE|private@example.org/);
  loggedIn = true;
  h.fire(); await tick();
  assert.equal(h.item.text, '🟢 25/100 · 25%');
  assert.match(h.item.tooltip, /CLI/);
  h.fire(); await tick();
  assert.equal(probes, 2);
  assert.equal(h.calls.length, 2);
  assert.equal(h.executions.length, 1);
});

test('ten unavailable results prompt once per outage, even with manual retries', async t => {
  let available = false;
  const h = harness(t, signedOut, {
    language: 'zh-cn', action: '打开终端',
    ide: () => { if (available) return ideUsage(); throw new Error('private@example.org'); },
  });
  h.controller.start(); await tick();
  assert.equal(h.controller.getStatus().errorCode, 'auth');
  for (let i = 1; i <= 9; i++) {
    assert.equal(h.item.text, '⚪ Kiro');
    assert.equal(h.item.backgroundColor, undefined);
    assert.equal(h.warnings.length, 0);
    if (i < 9) { h.fire(); await tick(); }
  }
  await h.commands.get('kiro-usage.refresh')();
  assert.match(h.item.tooltip, /kiro-cli login/);
  assert.equal(h.warnings.length, 1);
  assert.match(h.warnings[0][0], /kiro-cli login/);
  assert.deepEqual(h.executions.at(-1), ['workbench.action.terminal.new']);
  h.fire(); await tick();
  assert.equal(h.warnings.length, 1);
  assert.doesNotMatch(h.logs.join(' '), /TEST-CODE|private@example.org/);
  available = true;
  h.fire(); await tick();
  assert.equal(h.controller.getStatus().errorCode, undefined);
  available = false;
  h.fire(); await tick();
  assert.match(h.item.text, /stale/);
  for (let i = 2; i <= 10; i++) {
    assert.equal(h.warnings.length, 1);
    h.fire(); await tick();
  }
  assert.equal(h.warnings.length, 2);
});

test('CLI errors unrelated to sign-in never switch accounts', async t => {
  for (const code of ['missing', 'timeout', 'format', 'incompatible', 'output', 'permission', 'failed', 'config']) {
    const h = harness(t, async () => { throw new UsageError(code); }, { accountSource: 'cli', ide: ideUsage });
    h.controller.start(); await tick();
    assert.equal(h.controller.getStatus().errorCode, code);
    assert.deepEqual(h.executions, []);
  }
});

test('changing CLI path during IDE lookup drops its late result and notification', async t => {
  const old = deferred();
  const h = harness(t, settings => settings.cliPath === 'kiro-cli' ? signedOut() : usage, { accountSource: 'cli', ide: () => old.promise });
  h.controller.start(); await tick();
  assert.equal(h.executions.length, 1);
  h.change({ cliPath: '/other/kiro-cli' }); await tick();
  old.resolve(ideUsage()); await tick();
  assert.equal(h.item.text, '🟢 25/100 · 25%');
  assert.deepEqual(h.warnings, []);
});

test('clicking during history persistence cannot leave a stuck spinner', async t => {
  const saving = deferred();
  const h = harness(t, undefined, { onUsage: () => saving.promise });
  h.controller.start(); await tick();
  assert.ok(h.controller.getStatus().refreshing);
  const action = h.commands.get('kiro-usage.refresh')();
  saving.resolve(); await action;
  assert.equal(h.item.text, '🟢 25/100 · 25%');
});

test('default IDE account needs no CLI, even when the configured executable is invalid', async t => {
  let probes = 0;
  const h = harness(t, undefined, {
    cliPath: './invalid', ide: ideUsage, probe: async () => { probes++; },
  });
  h.controller.start(); await tick();
  await h.commands.get('kiro-usage.refresh')();
  h.fire(); await tick();
  assert.equal(h.item.text, '🟡 85/100 · 85%');
  assert.match(h.item.tooltip, /IDE/);
  assert.equal(h.executions.length, 3);
  assert.equal(probes, 0);
  assert.equal(h.calls.length, 0);
  assert.deepEqual(h.warnings, []);
  assert.doesNotMatch(h.logs.join(' '), /private@example.org/);
});

test('IDE preference retries the IDE after a CLI fallback, never double-queries either source', async t => {
  let available = false;
  const order = [];
  const h = harness(t, () => { order.push('cli'); return usage; }, {
    ide: () => { order.push('ide'); return available ? ideUsage() : { data: null }; },
  });
  h.controller.start(); await tick();
  assert.deepEqual(order, ['ide', 'cli']);
  assert.match(h.item.tooltip, /CLI/);
  available = true;
  h.fire(); await tick();
  assert.deepEqual(order, ['ide', 'cli', 'ide']);
  assert.match(h.item.tooltip, /IDE/);
  assert.deepEqual(h.warnings, []);
});

test('switching between signed-in accounts and resetting the setting refreshes immediately', async t => {
  const recorded = [];
  const h = harness(t, undefined, {
    ide: ideUsage, refreshIntervalSeconds: 0, onUsage: entry => recorded.push(entry.used),
  });
  h.controller.start(); await tick();
  assert.equal(h.item.text, '🟡 85/100 · 85%');
  h.change({ accountSource: 'cli' });
  assert.doesNotMatch(h.item.text, /85/);
  await tick();
  assert.equal(h.item.text, '🟢 25/100 · 25%');
  h.change({ accountSource: undefined }); await tick();
  assert.equal(h.item.text, '🟡 85/100 · 85%');
  assert.deepEqual(recorded, [85, 25, 85]);
  assert.equal(h.executions.length, 2);
  assert.equal(h.calls.length, 1);
  assert.equal(h.timers.size, 0);
});

test('switching sources drops the previous value even if the new source fails', async t => {
  const h = harness(t, async () => { throw new UsageError('timeout'); }, { ide: ideUsage });
  h.controller.start(); await tick();
  h.change({ accountSource: 'cli' }); await tick();
  assert.equal(h.controller.getStatus().errorCode, 'timeout');
  assert.doesNotMatch(h.item.text + h.item.tooltip, /85|stale/);
});

test('late IDE response cannot overwrite selected CLI or trigger another CLI request', async t => {
  const old = deferred();
  const recorded = [];
  const h = harness(t, undefined, { ide: () => old.promise, onUsage: value => recorded.push(value.used) });
  h.controller.start(); await tick();
  assert.equal(h.calls.length, 0);
  h.change({ accountSource: 'cli' }); await tick();
  old.resolve(ideUsage()); await tick();
  assert.equal(h.calls.length, 1);
  assert.deepEqual(recorded, [25]);
  assert.match(h.item.tooltip, /CLI/);
  assert.deepEqual(h.warnings, []);
});

test('late CLI rejection after switching to IDE does not cause a second lookup or a login prompt', async t => {
  const old = deferred();
  const h = harness(t, () => old.promise, { accountSource: 'cli', ide: ideUsage });
  h.controller.start(); await tick();
  h.change({ accountSource: 'ide' }); await tick();
  assert.equal(h.calls[0][1].aborted, true);
  old.reject(new UsageError('auth')); await tick();
  assert.equal(h.executions.length, 1);
  assert.match(h.item.tooltip, /IDE/);
  assert.deepEqual(h.warnings, []);
});

test('the user setting has two localized choices and defaults to the IDE', () => {
  const source = require('../package.json').contributes.configuration.properties['kiro-usage.accountSource'];
  assert.equal(source.default, 'ide');
  assert.equal(source.scope, 'application');
  assert.deepEqual(source.enum, ['ide', 'cli']);
  for (const labels of [require('../package.nls.json'), require('../package.nls.zh-cn.json')]) {
    for (const value of [source.description, ...source.enumItemLabels, ...source.enumDescriptions]) {
      if (value.startsWith('%')) assert.ok(labels[value.slice(1, -1)]);
    }
  }
});

test('IDE startup without CLI stays neutral and account changes reset retries', async t => {
  const h = harness(t, async () => { throw new UsageError('missing'); });
  h.controller.start(); await tick();
  for (let i = 1; i < 9; i++) await h.commands.get('kiro-usage.refresh')();
  assert.equal(h.item.text, '⚪ Kiro');
  assert.equal(h.warnings.length, 0);
  h.change({ cliPath: '/new/kiro-cli' }); await tick();
  assert.equal(h.warnings.length, 0);
  h.values.ide = ideUsage;
  h.fire(); await tick();
  assert.match(h.item.text, /85/);
  assert.equal(h.warnings.length, 0);
});
