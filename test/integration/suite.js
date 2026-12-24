const vscode = require('vscode');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const manifest = require('../../package.json');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitFor(predicate, description, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await delay(50);
  }
  throw new Error('Timed out: ' + description);
}

async function verifyAccountSource(status, configuration, mode) {
  const target = vscode.ConfigurationTarget.Global;
  const source = () => vscode.workspace.getConfiguration('kiro-usage').get('accountSource');
  const ideText = '🟢 31.5/100 · 31.5%';
  const cliText = '🟢 25/100 · 25%';
  const select = async value => {
    await configuration.update('accountSource', value, target);
    const expected = value === 'cli' ? cliText : ideText;
    await waitFor(() => !status().refreshing && status().text === expected, 'account source ' + (value ?? 'reset'));
    assert.equal(source(), value ?? 'ide');
    assert.match(status().tooltip, value === 'cli' ? /CLI/ : /IDE/);
  };

  assert.equal(source(), 'ide');
  // Exercise the actual editor command bus with a synthetic Kiro response.
  let ideCalls = 0;
  const provider = vscode.commands.registerCommand('kiro.usageLimits.getUsageLimits', (email, options) => {
    assert.equal(email, false);
    assert.deepEqual(options, { silent: true });
    ideCalls++;
    return { data: { usageBreakdowns: [{ type: 'CREDIT', currentUsage: 31.5, usageLimit: 100 }] }, error: null };
  });
  try {
    await vscode.commands.executeCommand('kiro-usage.refresh');
    assert.equal(status().text, ideText);
    assert.match(status().tooltip, /IDE/);
    assert.equal(ideCalls, 1);
    console.log('PASS: default IDE account works without a CLI');

    await configuration.update('cliPath', process.env.KIRO_USAGE_TEST_CLI, target);
    await waitFor(() => ideCalls >= 2 && !status().refreshing, 'IDE preferred with both accounts available');
    assert.equal(status().text, ideText);
    await select('cli');
    assert.equal(ideCalls, 2);
    console.log('PASS: native account setting switches live to CLI with an executable path containing spaces');

    mode('device');
    await configuration.update('timeoutSeconds', 120, target);
    await waitFor(() => !status().refreshing && status().text === ideText, 'device login fallback', 5000);
    assert.match(status().tooltip, /IDE/);
    assert.equal(ideCalls, 3);
    console.log('PASS: device flow stops early and uses IDE command before the 120s timeout');
    mode('signed-out'); // The fixture would return CLI usage if chat were started.
    await vscode.commands.executeCommand('kiro-usage.refresh');
    assert.equal(ideCalls, 4);
    assert.match(status().tooltip, /IDE/);
    mode('success');
    await vscode.commands.executeCommand('kiro-usage.refresh');
    assert.equal(ideCalls, 4);
    assert.match(status().tooltip, /CLI/);
    console.log('PASS: whoami preflight and CLI precedence after sign-in');

    await select('ide');
    await select('cli');
    await select(undefined);
    assert.equal(ideCalls, 6);
    console.log('PASS: selecting IDE or resetting the user setting immediately restores IDE priority');
  } finally {
    provider.dispose();
  }

  await vscode.commands.executeCommand('kiro-usage.refresh');
  assert.equal(status().text, cliText);
  assert.match(status().tooltip, /CLI/);
  console.log('PASS: default source falls back to CLI when the Kiro command becomes unavailable');
}

async function run() {
  const extension = vscode.extensions.getExtension(`${manifest.publisher}.${manifest.name}`);
  assert.ok(extension, 'Extension discovered by real VS Code');
  const api = await extension.activate();
  const status = () => api.getStatus();
  await waitFor(() => status().errorCode === 'missing' && !status().refreshing, 'CLI absent');
  assert.match(status().text, /CLI not found/);
  assert.match(status().tooltip, /Install Kiro CLI/);
  console.log('PASS: actual extension host activates without a CLI');
  const commands = await vscode.commands.getCommands(true);
  assert.ok(commands.includes('kiro-usage.refresh'));
  assert.ok(commands.includes('kiro-usage.openSettings'));

  const configuration = vscode.workspace.getConfiguration('kiro-usage');
  const mode = value => fs.writeFileSync(path.join(process.env.KIRO_USAGE_TEST_FIXTURE, 'mode.txt'), value);
  await verifyAccountSource(status, configuration, mode);

  mode('slow');
  const before = status();
  const refreshing = vscode.commands.executeCommand('kiro-usage.refresh');
  await waitFor(() => status().text === '$(loading~spin) 25/100 · 25%', 'manual refresh icon');
  assert.equal(status().tooltip, before.tooltip);
  await refreshing;
  assert.equal(status().text, before.text);
  console.log('PASS: manual refresh replaces only the icon and restores it on completion');

  await configuration.update('timeoutSeconds', 6, vscode.ConfigurationTarget.Global);
  await waitFor(() => status().refreshing, 'background refresh started');
  assert.equal(status().text, before.text);
  await waitFor(() => !status().refreshing, 'background refresh completed');
  console.log('PASS: background refresh keeps the status icon unchanged');

  mode('high');
  await vscode.commands.executeCommand('kiro-usage.refresh');
  assert.equal(status().text, '🔴 95/100 · 95%');
  console.log('PASS: contributed refresh command and high usage');

  mode('auth');
  await configuration.update('refreshIntervalSeconds', 5, vscode.ConfigurationTarget.Global);
  await waitFor(() => !status().refreshing && status().errorCode === 'auth', 'authentication state');
  assert.match(status().text, /stale/);
  assert.match(status().tooltip, /Sign-in required/);
  assert.match(status().tooltip, /kiro-cli login/);
  console.log('PASS: unauthenticated CLI and stale value');
  mode('success');
  await waitFor(() => !status().refreshing && status().text === '🟢 25/100 · 25%', 'automatic polling recovery');
  console.log('PASS: scheduled retry recovers');

  mode('malformed');
  await configuration.update('refreshIntervalSeconds', 0, vscode.ConfigurationTarget.Global);
  await waitFor(() => !status().refreshing && status().errorCode === 'format', 'unsupported output');
  console.log('PASS: unsupported output');
  mode('timeout');
  await configuration.update('timeoutSeconds', 5, vscode.ConfigurationTarget.Global);
  await waitFor(() => !status().refreshing && status().errorCode === 'timeout', 'process timeout');
  console.log('PASS: actual process timeout');

  mode('success');
  await vscode.commands.executeCommand('kiro-usage.refresh');
  assert.equal(status().errorCode, undefined);
  assert.equal(status().text, '🟢 25/100 · 25%');
  console.log('PASS: recovery clears error state');
  console.log(`Integration complete on VS Code ${vscode.version} / ${process.platform} / Node ${process.versions.node}`);
}

module.exports = { run };
