# Test record / 测试记录

## 1.4.0 · 2026-12-24

- Linux x64 and Node 24.24.0. The release checks and all 186 tests passed with no skips. Unit cases verify IDE success without even a CLI login probe, fallback and recovery, settings reset with polling disabled, and late responses after a source switch.
- VS Code 1.151.1 ran the extension-host tests with two distinct fixture accounts. The native setting switched the displayed value immediately between 31.5/100 from the IDE command and 25/100 from the CLI subprocess. Removing the setting restored IDE priority. An absent CLI did not prevent IDE usage.
- Installed the VSIX in VS Code 1.151.1 and Kiro IDE 1.7.76. Checked the packaged language files and runtime code. The installed VS Code extension exposed the IDE default and localized descriptions, and opened the light and dark calendars.
- Kiro IDE used its real signed-out built-in usage command and a simulated CLI. Logs confirmed IDE-first lookup, direct CLI lookup after the setting changed, restored IDE preference after reset, and one IDE fallback when the CLI was signed out. The previous value was cleared and the login hint appeared when both failed.
- These disposable editor copies ran under Xvfb with the single-instance listener disabled because the test container disallows Unix sockets. Successful account responses were simulated. Live AWS balances, Remote SSH, Windows and macOS were not exercised in this run.

## 1.3.2 · 2026-12-23

- Linux x64, Node 24.24.0. Release checks and all 178 tests passed, with no skips. Device prompts were split over stdout or stderr, including ANSI sequences and spinner-only output. The CLI was stopped before the configured timeout. Login material was absent from diagnostic captures.
- VS Code 1.151.1 ran the extension host suite with subprocess fixtures. A test command returned synthetic Kiro plan data. The suite covered a 120-second device flow interrupted in under five seconds, repeat polling via `whoami`, a return to CLI precedence, and stale usage with a login hint when no provider was available.
- In an isolated signed-out VS Code profile, Kiro CLI 3.14.0 reported no session and the official Kiro for VS Code 1.7.76 registered the usage command. Kiro IDE 1.7.76 also registered the command with its built-in agent. Both native queries rejected with `MISSING_TOKEN` while signed out. The extension reported `Sign-in required` with `kiro-cli login` guidance.
- Installed the VSIX on both Linux editors and compared runtime files to source. Kiro IDE used a signed-out CLI fixture. VS Code covered the missing CLI and light/dark calendar cases. The disposable editor copies ran under Xvfb with the single-instance listener disabled because the test container disallows Unix sockets.
- Successful IDE credit responses were simulated. No signed-in AWS account, actual Remote SSH connection, Windows or macOS host was exercised for this version.

## Earlier release · 0.1.2

Verified / 验证日期：2026-11-08（Asia/Shanghai，UTC+8）。

## Result / 结果

- **130 / 130** automated unit and child-process tests passed for 0.1.2; no skipped tests. / 0.1.2 的 130 项单元及真实子进程测试全部通过，无跳过项。
- `src/` coverage: **100% lines, 96.26% branches, 97.22% functions**. These percentages exclude the VS Code entrypoint, test runners and packaging scripts. / 覆盖率仅统计核心模块，不把入口及测试、打包脚本计入分母。
- 0.1.2 checks manual icon replacement at all usage levels, zero quota, first load, missing CLI and stale data; clicks during automatic refresh share the request; completion or settings changes clear the spinner. Background refresh preserves text, color, tooltip and accessibility. / 0.1.2 覆盖各阈值、零额度、初次加载、无 CLI 和旧数据的手动图标替换，自动刷新中点击复用请求，完成或配置变化后清除旋转图标；自动刷新保持显示不变。
- 0.1.2 extension-host scenarios passed on Windows x64 with **VS Code 1.85.2 / Node 18.15.0** and **VS Code 1.111.0 / Node 22.22.0**, including the manual spinner and quiet automatic refresh. / 0.1.2 已通过两个真实 VS Code 版本的宿主场景，包括主动刷新旋转图标与自动刷新静默显示。
- The 0.1.0 VSIX passed missing-CLI verification on 1.85.2. The 0.1.2 VSIX passed live-usage verification on 1.111.0 with **Kiro CLI 3.1.0**. / 0.1.0 安装包通过最低版本缺失 CLI 测试；0.1.2 安装包通过当前版本真实用量测试。
- The real CLI returned supported usage without requiring another sign-in during this run. No raw response, token or account identity was stored in fixtures or this record. / 本次真实调用无需再次登录，未把原始响应、令牌或账号身份写入测试样例和本记录。
- `npm audit` and `npm audit --omit=dev`: **0 vulnerabilities** at verification time. / 全量及运行时依赖审计均为 0 项漏洞。
- Publisher / 发布者：`YuanhaoLiu`; extension ID / 扩展 ID：`YuanhaoLiu.kiro-usage-simplified`。
- Release artifacts and SHA-256 checksums are attached to GitHub Releases. / 发布包及 SHA-256 校验文件见 GitHub Releases 附件。

## Coverage matrix / 覆盖矩阵

| Area / 范围 | Cases / 场景 | Evidence / 验证方式 |
| --- | --- | --- |
| Parsing / 解析 | Inline percent, next-line progress bar, missing percent, ANSI/OSC, CRLF, whitespace, decimals, thousands separators / 行内及下一行百分比、缺省百分比、控制码、换行、小数、千分位 | `test/usage.test.js` |
| Numeric boundaries / 数值边界 | Zero usage, zero quota, >100%, 59.99/60/90/90.01, negative/NaN/Infinity, malformed grouping, unsafe integers, overflow / 零用量、零额度、超额和阈值、非法数值 | `test/usage.test.js` |
| Ambiguity / 歧义 | Empty output, unrelated output, bonus-only output, duplicate plan lines / 空内容、无关内容、仅奖励额度、重复套餐行 | `test/usage.test.js` |
| CLI absent / 本地无 CLI | Actual ENOENT, status indication, useful tooltip, quiet background retry, recovery after path correction / 实际缺失进程、提示、无弹窗重试、修复路径后恢复 | Unit + real process + both hosts + installed VSIX / 单元、真实进程、双版本宿主和安装包 |
| Process handling / 进程处理 | Fixed arguments, shell disabled, home cwd, inherited env, stdin EOF, nonzero exit, output >1 MiB, timeout, abort before/during request / 固定参数、无 shell、主目录、环境继承、EOF、异常退出、超大输出、超时和取消 | Actual child processes / 真实子进程 |
| Error classification / 错误分类 | Missing/permission/auth/timeout/format/incompatible/output/config/general; auth on stdout with zero exit / 缺失、权限、认证、超时、格式、不兼容、输出、配置、通用错误及退出码为零的认证失败 | Unit + synthetic subprocesses / 单元及模拟 CLI 进程 |
| Executable selection / 路径 | Paths containing spaces, home expansion, bad relative/quoted paths, Windows wrappers; workspace executable override ignored / 空格、主目录展开、非法相对或引号路径、Windows 包装脚本、忽略工作区路径覆盖 | Unit + real host fixture executable / 单元及宿主可执行文件 |
| Settings / 设置 | Defaults, 0/1/4/5.8/86401, negative/string/NaN/Infinity/null; timeout bounds; live changes / 默认值、禁用与截断、非法类型、超时边界和实时变更 | Unit + hosts / 单元及宿主 |
| Polling / 轮询 | Startup, manual-only, completion-based delay, one active request, simultaneous clicks, no duplicate error notifications / 启动、仅手动、完成后计时、单请求、连点和通知去重 | Unit + hosts / 单元及宿主 |
| Refresh indicator / 刷新图标 | Replace only the leading icon on manual refresh; preserve usage, tooltip, background and accessibility; background refresh stays quiet / 主动刷新只替换首个图标，保留用量、提示、背景及无障碍标签，自动刷新静默 | Unit + delayed CLI in real hosts / 单元及宿主延迟 CLI |
| Recovery / 恢复 | Failure after success is stale; last success time retained; next success clears errors; path change drops old account values / 失败标旧、保留成功时间、恢复清错、换路径清缓存 | Unit + hosts / 单元及宿主 |
| Lifecycle / 生命周期 | Abort on settings change and disposal; ignore late success/rejection; dispose timers, commands, output, UI; repeated start/dispose / 设置变化及退出取消、丢弃过期结果、释放资源、幂等启停 | `test/controller.test.js` |
| Trust / 信任 | No CLI execution while untrusted; granting trust starts refresh; executable restricted to machine settings / 未信任不执行、信任后启动、路径仅来自机器设置 | Mocked VS Code API + manifest assertions / 模拟 API 与清单检查 |
| Diagnostics / 诊断 | Output logs retain raw CLI responses and error stacks without redaction; status and notifications remain concise / 输出完整保留原始响应和堆栈，不脱敏；通知保持简短 | Logger, CLI subprocess and controller tests / 日志、CLI 子进程及控制器测试 |
| Packaging / 打包 | Allowlisted contents; runtime bytes match source; installed extension loaded from extensions directory, not development checkout / 白名单、运行代码字节一致、实际加载安装目录 | VSIX archive inspection + `test:package` / 归档检查和安装包测试 |
| Publisher migration / 发布者迁移 | `local` and `YuanhaoLiu` packages cannot both register identical commands/settings / 旧本地预览与正式 ID 共存产生重复注册 | Reproduced in an isolated profile; documented uninstall; test profiles now separated by publisher / 已复现并记录卸载步骤，测试配置按发布者隔离 |

## Reproduce / 复现

Development environment used / 本次开发环境：Windows x64, Node.js 24.19.0, npm 11.17.0。

```sh
npm ci
npm run check
npm test
npm run test:coverage
npm run test:integration
npm run release:check
npm run package:list
npm run package
npm run test:package
npm audit
```

On Windows PowerShell, use `npm.cmd` if `.ps1` execution is blocked. / PowerShell 拦截 `.ps1` 时使用 `npm.cmd`。

Use `VSCODE_TEST_VERSION=1.85.2` for the minimum-version host, or `VSCODE_EXECUTABLE_PATH` for an installed binary. / 最低版本通过 `VSCODE_TEST_VERSION=1.85.2` 指定，也可通过 `VSCODE_EXECUTABLE_PATH` 选择本机程序。

`test:package` defaults to a nonexistent CLI path. Set `KIRO_USAGE_LIVE_CLI` to an actual executable only when intentionally testing your current authenticated account. It performs one startup request with polling disabled. / 安装包测试默认验证不存在的 CLI；主动验收真实账号时才设置 `KIRO_USAGE_LIVE_CLI`。真实模式关闭自动轮询，仅执行一次启动请求。

Tests use `.vscode-test/` for downloaded editors, synthetic executables and isolated profiles. It is gitignored and excluded from VSIX. / 测试产物和独立配置均放在 `.vscode-test/`，不进入 Git 或 VSIX。

## Limits and release state / 限制与发布状态

- macOS, Linux, ARM64, WSL/SSH/containers and other CLI versions/accounts/plans have **not** been verified on actual hosts. / 这些平台及其他版本、账号、套餐未经本次实机验证。
- Authentication failures and expiry are simulated; the real CLI was already able to return usage. No sign-out was performed to force a failure. / 认证失败和过期采用模拟场景；没有主动退出真实账号。
- Restricted Mode is tested at controller/manifest level; the integration runners use trusted isolated profiles. / 受限模式验证限于控制器和清单层，集成测试使用可信独立配置。
- Status text and background colors are asserted via API; this is not a pixel-level visual audit across themes, DPI levels or screen readers. / 状态文本和颜色通过 API 断言，未逐像素验收所有主题、缩放和读屏器。
- Manual refresh never appends text. Emoji circles and the native spinner use different fonts, so identical pixel width is not guaranteed by the VS Code API. A headless Chromium check using this Windows installation's Segoe UI and VS Code Codicon fonts measured a 0.484375 CSS-pixel difference. / 主动刷新不追加文字；emoji 圆点和原生旋转图标字体不同，VS Code API 无法保证逐像素等宽。本机使用 Segoe UI 与 VS Code Codicon 字体的无头 Chromium 测量差为 0.484375 CSS 像素。
- There is no guarantee that future CLI output will retain this format. Unsupported formats produce a clear error instead of a fabricated quota. / 后续 CLI 格式可能变化，不兼容时明确报错。
- Public source: https://github.com/FarmerJohnLYH/kiro-usage-simplified. / 公开源码使用独立仓库。
- This record covers local build and installation verification; publication status is shown by GitHub Releases and the Marketplace listing. / 本记录描述本地构建与安装验收，发布状态以 GitHub Releases 和市场页面为准。
