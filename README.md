# Kiro Usage (Simplified)

[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=YuanhaoLiu.kiro-usage-simplified) · [Open VSX](https://open-vsx.org/extension/YuanhaoLiu/kiro-usage-simplified) · [Issues / 问题反馈](https://github.com/FarmerJohnLYH/kiro-usage-simplified/issues)

```text
🟢 25.5/100 · 25.5%
```

## 中文

在 VS Code 和 Kiro IDE 的状态栏查看 Kiro 额度用量。

1. 安装 [Kiro CLI](https://kiro.dev/docs/getting-started/installation/)，确保当前环境能运行 `kiro-cli`。扩展优先读取 CLI 账号的用量。
2. 安装本扩展，右侧状态栏会自动显示用量；点击即可刷新，也可运行 **Kiro Usage: Refresh**。
3. 若显示 **CLI not found**，在 **Kiro Usage: Open Settings** 中设置 CLI 绝对路径；Windows 使用 `.exe`。修改 PATH 后需重启 VS Code。

🟢 <60% · 🟡 60–90% · 🔴 >90%。`(stale)` 表示刷新失败，当前显示旧数据；悬停可查看原因。

### CLI 未登录时

扩展会尝试通过 Kiro IDE 或 VS Code 中的 [Kiro for VS Code](https://kiro.dev/docs/extensions/vscode/setup/) 查询当前 Kiro 账号的套餐用量。悬停可查看来源（CLI / IDE）。查询最多等待 5 秒。此功能依赖 Kiro 的内部命令，已核对两款产品的 1.7.76 版本。仅配置 AWS Toolkit 或 AWS 环境变量无法提供此命令。

如果 IDE 也无法返回有效用量，点击「打开终端」，运行 `kiro-cli login`，完成后点击用量刷新。连续自动刷新失败只提醒一次。登录恢复后，扩展会自动优先使用 CLI。CLI 路径错误、普通网络超时或用量格式错误仍显示各自的原因。

需要桌面版 VS Code 1.85+ 或兼容的 Kiro IDE。使用 WSL、SSH 或容器时，请在对应的远程环境中安装 CLI 并执行登录命令。扩展不会在本机与远程之间复制登录凭据。

## English

View Kiro credit usage in the status bar of VS Code or Kiro IDE.

1. Install and sign in to [Kiro CLI](https://kiro.dev/docs/getting-started/installation/). Make sure `kiro-cli` runs in the extension host's environment.
2. Install this extension. Usage appears on the right; click to refresh, or run **Kiro Usage: Refresh**.
3. If **CLI not found** appears, open **Kiro Usage: Open Settings** and set the absolute CLI path. Use an `.exe` on Windows. Restart VS Code after changing PATH.

🟢 <60% · 🟡 60–90% · 🔴 >90%. `(stale)` means a refresh failed and the previous value is shown; hover for details.

If the CLI is signed out, the extension checks the current Kiro account in Kiro IDE or Kiro for VS Code. Hover for the source. This uses an internal Kiro command seen in 1.7.76 and waits up to five seconds. If usage is unavailable, choose **Open Terminal**, run `kiro-cli login` and refresh. Repeated background failures show one warning. Signing in restores CLI priority.

Requires desktop VS Code 1.85+ or a compatible Kiro IDE. For WSL, SSH or containers, install and authenticate the CLI in that remote environment. The extension does not copy credentials between hosts.

## 设置 / Settings

| Setting | Default | 说明 / Description |
| --- | --- | --- |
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

在“视图 → 输出”中选择 **kiro usage**。扩展会记录命令、请求编号、耗时和处理阶段。首次检查登录状态及等待登录恢复时会运行 `kiro-cli whoami`，不记录其返回的账号资料。CLI 用量查询仍通过 `execFile` 执行，捕获上限为 1 MiB。检测到设备授权提示时会立即停止该次查询，避免等待授权超时。

普通 CLI 用量响应在进程结束后写入日志。登录提示、设备码、取消请求的输出及 IDE 原始返回值不会写入日志。分享日志前仍请检查其中的本地路径和用量信息。

### 分享月历图片

点击月历右上角下载图标旁的分享图标，将当前查看月份保存为 PNG。图片保留当前明暗主题和数值/百分比显示模式，使用整格柔和渐变；已有 CSV 导出不变。

导出采用所见即所得方式，直接捕获当前月历内容（含标题、概览、导航和操作按钮），保留当前宽度、完整高度、字体和样式，不重新排版或固定比例。按 **800 DPI** 渲染并写入 PNG pHYs 元数据；像素尺寸随当前布局变化。文件大小随月历内容变化，保存完成后会显示实际大小。导出在本机完成，不上传数据。
