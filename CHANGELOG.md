## 1.4.1

- IDE 登录尚未就绪且没有可用的备用账号时，状态栏保持灰色。连续 10 次无法读取账号用量才提醒一次，恢复后重新计数。

## 1.4.0

- 默认显示当前 IDE 的 Kiro 账号用量。IDE 能返回用量时，扩展不会启动 Kiro CLI。
- 在用户设置中搜索 `kiro-usage.accountSource` 即可切换为 Kiro CLI 优先。切换立即生效，悬停可查看实际来源。
- IDE 无法获取用量时会尝试 CLI。选择 CLI 优先时，保留原来的未登录回退行为。

## 1.3.2

- 修复 CLI 未登录时等待设备授权直到超时的问题。优先使用 CLI，未登录时尝试读取 Kiro IDE 或 Kiro for VS Code 当前账号的套餐用量。
- 两个来源都不可用时提示运行 `kiro-cli login`，连续后台重试只提醒一次。悬停可查看当前用量来源。
- 避免在日志中记录设备授权码或 IDE 账号资料。切换用量来源时重建日历基线。
- 修复保存日历记录期间点击刷新可能导致图标持续旋转的问题。

## 1.3.1

- 修复导出较大月历 PNG 时出现的调用栈溢出。

## 1.3.0

- 月历单元格采用方案 B 整格柔和渐变，适配明暗主题，保留原有布局。
- 下载按钮旁新增分享按钮，导出当前月份高清 PNG，固定 800 DPI，按当前界面布局和字号所见即所得导出，不限定比例。

## 1.2.0

- 统一 `kiro usage` 输出通道，记录每次 CLI 命令、原始 stdout/stderr、请求编号和详细执行阶段；连续同类错误不再省略。

## 1.1.0

- Toggle calendar values between credits and percentages by clicking a value.
- Display two decimal places with aligned percentage units.
- Export all recorded daily credit data as CSV from the calendar toolbar.
- Improve narrow and medium-width layouts; validate multiple window aspect ratios.

## 1.0.0

- Release the daily credit calendar with the purple ghost-and-chart extension icon.
- Preserve the existing status bar appearance and theme-aware calendar.

## 0.2.2

- Remove the calendar detail footer, divider lines and last-collected information.

## 0.2.1

- Attribute cross-midnight increments to the previous calendar day.
- Simplify calendar UI by removing explanatory notes, partial-record asterisks, timezone subtitle and legend.

## 0.2.0

- Add a theme-aware full-month daily credit calendar, opened by double-clicking the existing status bar or a command.
- Persist local daily deltas with serialized cross-window writes; distinguish partial records, midnight gaps and quota resets.
- Use plan quota for traffic-light thresholds; preserve existing status bar appearance.

# Changelog / 更新日志

## 0.1.2

- Manual refresh replaces the existing status icon with a spinner and keeps the usage text unchanged. Automatic refresh remains quiet.
- 主动刷新时仅将状态图标替换为旋转图标，保留用量文字；自动刷新保持静默。

## 0.1.1

- Keep the current status bar text, color and tooltip while refreshing; remove the updating label and spinner.
- 刷新期间保留当前状态栏文字、颜色和提示，移除 updating 标签与旋转图标。

## 0.1.0

- Show Kiro credit usage, percentage and threshold colors in the status bar.
- Add manual refresh, configurable polling, timeout and executable path.
- Handle missing CLI, authentication, unsupported output, timeout and process failures without unhandled rejections.
- Mark cached values as stale after failures; cancel requests on configuration changes and shutdown.
- Add bilingual documentation, automated tests and VSIX packaging checks.

- 在状态栏显示 Kiro 用量、百分比和阈值颜色。
- 支持手动刷新、刷新间隔、超时和可执行文件路径配置。
- 处理 CLI 缺失、认证失败、输出不兼容、超时和进程错误，避免未处理的异步异常。
- 失败时明确标记旧数据；配置变更或退出时取消请求。
- 补充中英双语文档、自动化测试和 VSIX 打包检查。
