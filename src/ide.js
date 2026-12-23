const { UsageError } = require('./usage');

const USAGE_COMMAND = 'kiro.usageLimits.getUsageLimits';

function parseIdeUsage(result) {
  const rows = result?.data?.usageBreakdowns;
  if (result?.error || !Array.isArray(rows)) return;
  // Match the CLI's "covered in plan" line. SPEC, VIBE, bonuses, trial
  // credits and overages are separate counters, not part of this ratio.
  const credits = rows.filter(row => row?.type === 'CREDIT');
  if (credits.length !== 1) return;
  const { currentUsage: used, usageLimit: total } = credits[0];
  const valid = value => Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
  if (!valid(used) || !valid(total)) return;
  const percent = total === 0 ? null : Math.round(used / total * 10000) / 100;
  if (percent !== null && !valid(percent)) return;
  return { used, total, percent, source: 'ide' };
}

async function fetchIdeUsage(vscode, signal, log, timeoutMs = 5000) {
  // Both extensions activate at startup. Join activation if the command is
  // still being registered. It may also be provided by another extension host.
  let finished = false;
  async function query() {
    const provider = vscode.extensions?.getExtension('kiro.kiroAgent')
      ?? vscode.extensions?.getExtension('kiro.kiro-for-vscode');
    if (provider && !provider.isActive) await provider.activate();
    if (finished || signal.aborted) return;
    // Kiro 1.7.x internal command. Do not request the email or log the
    // returned account/profile data or raw errors.
    const result = await vscode.commands.executeCommand(USAGE_COMMAND, false, { silent: true });
    return parseIdeUsage(result);
  }

  if (signal.aborted) throw new UsageError('cancelled');
  log('usage.ide.begin');
  let timer, cancel;
  const stop = new Promise(resolve => {
    cancel = () => resolve(undefined);
    timer = setTimeout(() => { log('usage.ide.timeout'); cancel(); }, timeoutMs);
    signal.addEventListener('abort', cancel, { once: true });
  });
  try {
    const usage = await Promise.race([query().catch(() => undefined), stop]);
    if (signal.aborted) throw new UsageError('cancelled');
    log(usage ? 'usage.ide.complete' : 'usage.ide.unavailable');
    return usage;
  } finally {
    finished = true;
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

module.exports = { fetchIdeUsage, parseIdeUsage };
