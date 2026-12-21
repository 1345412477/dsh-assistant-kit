# DSH 插件清单（2026-12-21 基线 · DSH 0.3.0-rc.4）

> 精确版本与 bundle 顺序看 `config/snapshots/TerrydeMacBook-Air.profile-package.json`。
> 安装入口：DSH 侧边栏 **插件** → 添加插件（npm 包直接搜索包名，装完重启 DSH）。
> `dshmarket` 是插件市场，装上后可以搜社区插件。

## 已安装并启用

| 插件 | 版本 | 来源 | 用途 / 状态 |
|---|---|---|---|
| `dshmarket` | 1.88.7 | npm | 可视化插件市场 |
| `dsh-memory-evolve` | 0.1.0 | npm | 长期记忆 / dtodo / skill_manage；**DSH 0.3.x 需本地补丁**（见下）|
| `dsh-notify-me` | 1.28.15 | npm | 系统通知 / 标题标记 / 提示音（取代旧自研 plugin-task-chime）|
| `dsh-whale-widget` | 0.4.3 | npm | 右下角余额小鲸鱼挂件（可选）|
| `@deepseek-ai/dsh-tencent-meeting` | 0.3.0-rc.4 | 官方连接器 | tmeet 腾讯会议，装了 skill；**本机已登录** |
| `@deepseek-ai/dsh-wecom` | 0.3.0-rc.4 | 官方连接器 | wecom-cli 企业微信，skill；**本机未授权**（插件页扫码） |

## 已装但停用（与 MCP 重合，2026-12-21）

| 插件 | 版本 | 处理 |
|---|---|---|
| `@deepseek-ai/dsh-feishu` | 0.3.0-rc.4 | `cordis.patch.yml` 末尾 `- id: feishu / disabled: true`；与 feishu MCP 重合（lark-cli 也没配置过）|
| `@deepseek-ai/dsh-tencent-docs` | 0.3.0-rc.1 | `- id: tencent-docs / disabled: true`；与 tencent-docs MCP 重合，OAuth 也没授权 |

> 这两条**别和 MCP 同时开**（tencent-docs 插件会注册同名 server 直接冲突）。要换官方路线看 `MCP.md` §2。

## 已退役

- `@local/mcp-hub`（本仓库旧 `plugin-mcp-hub/`）：2026-12-14 卸载，DSH 0.3 已自带 MCP 管理/设置页；源码只在 git 历史里。

## 装完必做

### 1. dsh-memory-evolve 本地补丁（每次重装/升级后）

DSH 0.3.x 下 `dsh-memory-evolve 0.1.0` 的 advisor 会读 `ctx.root` 而抛
`cannot get property "root" without inject`，整个插件 fiber 失败 → **memory / dtodo / skill_manage 工具全消失**。

```bash
python3 ~/dsh-assistant-kit/scripts/apply-memory-evolve-patch.py
```

（改 `~/.dsh/profiles/desktop/node_modules/dsh-memory-evolve/lib/advisor/index.js`：把 `const root = ctx.get?.('root') ?? ctx.root` 包成 try/catch。脚本幂等、会先备份。装完/升级插件后重跑，然后重启 DSH。）

### 2. dsh-notify-me（macOS）

```bash
bash ~/.dsh/profiles/desktop/node_modules/dsh-notify-me/macos/build.sh
```

首次弹通知点「允许」；点错就去 **系统设置 → 通知 → DSH Notify** 手动开。
验证：设置 → 通知提醒 → 高级设置 → 运行环境与诊断 → 「macOS 通知助手：已就绪」。
Windows 桌面端无需助手（宿主直接发原生 Toast，审批带按钮）。

### 3. 官方连接器（按需，在插件页完成）

- **腾讯会议**：插件页 → 腾讯会议 → 登录（tmeet 与终端共用登录态）。
- **企业微信**：插件页 → 企业微信 → 连接（扫码）。`wecom-cli` 的 skill 会随插件下来。
- 安装时若提示「待处理构建脚本」：`@tencentcloud/tmeet`、`@larksuite/cli`（仅当你要装 feishu 插件时）需**允许这些脚本并重试**，否则没有可执行文件。

### 4. 重启 + 自检

完全退出 DSH 再开（客户端挂件/插件改动需重启），新会话验证：

- 「看下我的飞书」→ 模型先 `mcp__feishu__load_tools`，再能列文件（见 `MCP.md`）。
- 「检查记忆工具」→ `memory` / `dtodo` 工具在。
- 检查 sync：`launchctl list | grep terrytang` 有 `com.terrytang.dsh-kit-sync`，日志 `~/.dsh/scripts/kit-sync.log` 最近一轮以 `---- 本轮结束 ----` 结尾。
