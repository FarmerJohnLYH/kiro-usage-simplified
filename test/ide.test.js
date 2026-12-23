const test = require('node:test');
const assert = require('node:assert/strict');
const { fetchIdeUsage, parseIdeUsage } = require('../src/ide');
const { checkLogin, normalizeSettings } = require('../src/usage');

const credit = { type: 'CREDIT', currentUsage: 1.5, usageLimit: 9 };
const reply = (...usageBreakdowns) => ({ data: { userInfo: { email: 'private@example.org' }, usageBreakdowns }, error: null });
const expected = { used: 1.5, total: 9, percent: 16.67, source: 'ide' };
const noop = () => {};

test('IDE uses only the plan CREDIT row and keeps fractional usage', () => {
  const result = reply({ type: 'VIBE', currentUsage: 7, usageLimit: 17 },
    { ...credit, bonuses: [credit], freeTrialUsage: credit, extraCredits: [credit], percentageUsed: 99 });
  assert.deepEqual(parseIdeUsage(result), expected);
  assert.equal(parseIdeUsage(reply({ ...credit, usageLimit: 0 })).percent, null);
  assert.equal(parseIdeUsage(reply({ ...credit, currentUsage: 10 })).percent, 111.11);
});

test('ambiguous, absent and invalid IDE credits never produce fabricated readings', () => {
  for (const value of [undefined, null, {}, { data: null }, { ...reply(credit), error: {} }, reply(),
    reply(null), reply(credit, credit), reply({ ...credit, type: 'SPEC' }), reply({ ...credit, type: 'VIBE' })]) {
    assert.equal(parseIdeUsage(value), undefined);
  }
  for (const field of ['currentUsage', 'usageLimit']) {
    for (const n of [undefined, null, '5', -1, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      assert.equal(parseIdeUsage(reply({ ...credit, [field]: n })), undefined);
    }
  }
  assert.equal(parseIdeUsage(reply({ ...credit, usageLimit: Number.MIN_VALUE })), undefined);
});

for (const id of ['kiro.kiroAgent', 'kiro.kiro-for-vscode']) {
  test(id + ' activation precedes silent usage lookup without requesting or logging account data', async () => {
    let activated = false;
    const logs = [];
    const editor = {
      extensions: { getExtension: name => name === id ? { isActive: false, async activate() { activated = true; } } : undefined },
      commands: { executeCommand(...args) {
        assert.ok(activated);
        assert.deepEqual(args, ['kiro.usageLimits.getUsageLimits', false, { silent: true }]);
        return reply(credit);
      } },
    };
    const usage = await fetchIdeUsage(editor, new AbortController().signal, (...args) => logs.push(args));
    assert.deepEqual(usage, expected);
    assert.doesNotMatch(JSON.stringify(logs), /private|userInfo/);
  });
}

test('IDE command exceptions stay private and lack of a provider is recoverable', async () => {
  const logs = [];
  const editor = { commands: { executeCommand: async () => { throw new Error('private@example.org'); } } };
  assert.equal(await fetchIdeUsage(editor, new AbortController().signal, (...args) => logs.push(args)), undefined);
  assert.doesNotMatch(JSON.stringify(logs), /private/);
});

test('IDE timeout bounds activation and suppresses late command execution', async () => {
  let finish, calls = 0;
  const editor = {
    extensions: { getExtension: () => ({ activate: () => new Promise(resolve => { finish = resolve; }) }) },
    commands: { executeCommand: () => { calls++; return reply(credit); } },
  };
  assert.equal(await fetchIdeUsage(editor, new AbortController().signal, noop, 15), undefined);
  finish();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 0);
});

test('IDE lookup cancels promptly, including before activation', async () => {
  const editor = { commands: { executeCommand: () => new Promise(noop) } };
  const abort = new AbortController();
  const request = fetchIdeUsage(editor, abort.signal, noop);
  abort.abort();
  await assert.rejects(request, { code: 'cancelled' });
  await assert.rejects(fetchIdeUsage(editor, abort.signal, noop), { code: 'cancelled' });
});

test('whoami catches signed-out output for both exit statuses and tolerates old CLI versions', async () => {
  const settings = normalizeSettings();
  await assert.rejects(checkLogin(settings, undefined, async () => ({ stdout: 'Not logged in' })), { code: 'auth' });
  await assert.rejects(checkLogin(settings, undefined, async () => { throw { stderr: 'Not logged in' }; }), { code: 'auth' });
  await checkLogin(settings, undefined, async () => { throw { stderr: 'unknown command whoami' }; });
  let called = false;
  await checkLogin(settings, undefined, async (path, args, options) => {
    called = path === 'kiro-cli' && args.join(' ') === 'whoami' && !options.shell && options.timeout <= 3000;
    return { stdout: 'Logged in with Builder ID' };
  });
  assert.ok(called);
});
