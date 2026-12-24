# Kiro Usage (Simplified)

[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=YuanhaoLiu.kiro-usage-simplified) · [Open VSX](https://open-vsx.org/extension/YuanhaoLiu/kiro-usage-simplified) · [Issues / 问题反馈](https://github.com/FarmerJohnLYH/kiro-usage-simplified/issues)

```text
🟢 25.5/100 · 25.5%
```

## 中文

在 VS Code 和 Kiro IDE 的状态栏查看 Kiro 额度用量。

1. 登录 Kiro IDE，或在 VS Code 中登录 [Kiro for VS Code](https://kiro.dev/docs/extensions/vscode/setup/)。扩展默认显示当前 IDE 的 Kiro 账号用量，读取成功时无需安装或启动 CLI。
2. 在用户设置中搜索 `kiro-usage.accountSource`，通过 **Kiro Usage → Account Source** 切换优先账号。选择后立即刷新，重置该项可恢复 IDE 优先。
3. 悬停在状态栏用量上可确认实际来源（IDE / CLI）。单击刷新，双击打开日历。

| 优先来源 | 取值 | 回退行为 |
| --- | --- | --- |
| 当前 IDE（默认） | `ide` | IDE 无法提供有效用量时，尝试 Kiro CLI。IDE 查询最多等待 5 秒。 |
| Kiro CLI | `cli` | 优先使用 CLI。仅在 CLI 未登录或会话失效时尝试当前 IDE。 |

每次刷新都先查询首选来源。设置只影响用量显示，不会切换 Kiro 登录账号或复制凭据。IDE 查询使用 Kiro 的内部命令。仅配置 AWS Toolkit 或 AWS 环境变量无法提供此命令。

如需使用 [Kiro CLI](https://kiro.dev/docs/getting-started/installation/)，请在扩展运行的环境中安装并运行 `kiro-cli login`。使用 SSH、WSL 或容器时，请在对应的远程终端操作。若显示 **CLI not found**，可在 **Kiro Usage → CLI Path** 中指定可执行文件的绝对路径。Windows 使用 `.exe`。

🟢 <60% · 🟡 60–90% · 🔴 >90%。`(stale)` 表示当前显示旧数据，悬停可查看原因。需要桌面版 VS Code 1.85+ 或兼容的 Kiro IDE。

## English

View Kiro credit usage in the status bar of VS Code or Kiro IDE.

Sign in to Kiro IDE or [Kiro for VS Code](https://kiro.dev/docs/extensions/vscode/setup/). The default **Current IDE** option reads Kiro usage without starting the CLI when the IDE returns valid data.

Search user settings for `kiro-usage.accountSource`. Changing **Kiro Usage → Account Source** refreshes immediately. Hover over the status bar to check the actual source, click to refresh or double-click for the calendar.

- **Current IDE** (`ide`, default) checks the IDE for up to five seconds, then tries Kiro CLI if needed.
- **Kiro CLI** (`cli`) tries the IDE only if CLI authentication fails.

Each refresh starts with your preference. The setting does not change the account signed in to either product. IDE usage relies on an internal Kiro command. To use [Kiro CLI](https://kiro.dev/docs/getting-started/installation/), install it and run `kiro-cli login` on the extension host, including in remote sessions. Set an absolute executable path in **Kiro Usage → CLI Path** if needed.

🟢 <60% · 🟡 60–90% · 🔴 >90%. Hover over `(stale)` to see why the previous value is shown. Requires desktop VS Code 1.85+ or a compatible Kiro IDE.

## 设置 / Settings

| Setting | Default | 说明 / Description |
| --- | --- | --- |
| `kiro-usage.accountSource` | `ide` | 优先显示的账号来源 / Preferred account source (`ide` or `cli`) |
| `kiro-usage.cliPath` | `kiro-cli` | CLI 路径，不含额外引号或参数 / Executable path, without surrounding quotes or arguments |
| `kiro-usage.refreshIntervalSeconds` | `60` | 刷新间隔（秒），`0` 仅手动 / Refresh delay in seconds; `0` for manual only |
| `kiro-usage.timeoutSeconds` | `30` | 请求超时（5–120 秒） / Request timeout (5–120 seconds) |

独立社区扩展，非 Kiro/AWS 官方产品。 / Independent community extension, not affiliated with Kiro or AWS.

[MIT](LICENSE)

## 每日用量日历 / Daily calendar

点击月历中的用量数字可切换全部用量为百分比，再次点击恢复 credits。用量统一保留两位小数，百分比单位 `%` 在固定列对齐；日期格按当天套餐额度计算，零额度显示 `—`。

双击右下角状态栏打开完整月历；单击仍刷新（等待 450 ms 区分双击）。也可运行 **Kiro Usage: Open Daily Calendar**。状态栏原有图标、文字、颜色与刷新动画保持不变。

- 页面底色、文字、控件使用 VS Code 主题变量，随亮色、暗色、高对比度主题更新。
- 按本机时区自然日（00:00 分界）记录累计额度的增量，数据保存在扩展的本地全局存储中，多个窗口共用并加锁写入。
- 月额度使用当前来源的套餐总额度，不叠加试用、赠送或超额额度。绿色：日用量 ≤ 0.8 × 月额度 / 22；黄色：超过绿色阈值且 ≤ 2 × 月额度 / 22；红色：超过红色阈值。等于阈值归入较低档。无有效额度不分级。
- 从第一次采集建立基线，不把既有月累计量计为今天的用量。历史不能回填，首次使用显示 0。跨午夜的增量统一计入本次采集日期的前一个自然日（跨多日也采用同一规则）；额度重置、套餐或时区变化、CLI 与 IDE 来源切换都会重新建立基线，跨来源的差值不计入消耗。当天同一时区、同一额度下的连续读数差值计入当日。
- 自动刷新开启时也会在午夜安排一次查询；VS Code 关闭、休眠或刷新失败时无法保证午夜采集。`refreshIntervalSeconds: 0` 保持仅手动刷新。
- 此记录是本机采样统计，不是服务端账单。切换登录账号前请备份并清理扩展存储中的 `daily-usage-v1.json`，CLI 当前用量输出没有账号标识。
- 每日颜色采用该日最后采集的套餐额度。未记录与未来日期显示 `—`，不会标成零用量。

自定义颜色：`kiroUsage.calendarLow`、`kiroUsage.calendarMedium`、`kiroUsage.calendarHigh`，可在 `workbench.colorCustomizations` 中覆盖。

点击月历右上角导出图标，可一次导出全部已记录日期的 CSV（含今日当前累计），不受当前月份或百分比显示影响。每行一天，按日期升序，列为 `date`、`credits`、`plan_credits`；未记录日期不补零。

### 运行日志

在“视图 → 输出”中选择 **kiro usage**。扩展会记录命令、请求编号、耗时和处理阶段。首次需要 CLI 以及等待 CLI 恢复登录时会运行 `kiro-cli whoami`，不记录其返回的账号资料。CLI 用量查询仍通过 `execFile` 执行，捕获上限为 1 MiB。检测到设备授权提示时会立即停止该次查询，避免等待授权超时。

普通 CLI 用量响应在进程结束后写入日志。登录提示、设备码、取消请求的输出及 IDE 原始返回值不会写入日志。分享日志前仍请检查其中的本地路径和用量信息。

### 分享月历图片

点击月历右上角下载图标旁的分享图标，将当前查看月份保存为 PNG。图片保留当前明暗主题和数值/百分比显示模式，使用整格柔和渐变；已有 CSV 导出不变。

导出采用所见即所得方式，直接捕获当前月历内容（含标题、概览、导航和操作按钮），保留当前宽度、完整高度、字体和样式，不重新排版或固定比例。按 **800 DPI** 渲染并写入 PNG pHYs 元数据；像素尺寸随当前布局变化。文件大小随月历内容变化，保存完成后会显示实际大小。导出在本机完成，不上传数据。
