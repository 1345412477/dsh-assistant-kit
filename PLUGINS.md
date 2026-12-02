# DSH 插件清单（当前环境基线）

> 换机恢复时按此清单装齐插件；各机器的**精确版本**以 `config/snapshots/<主机名>.profile-package.json` 为准（sync 任务每 2 小时自动刷新）。
> 安装入口：DSH 侧边栏 **插件** → **Add plugin**（npm 插件直接输入包名，装完重启 DSH）。

| 插件 | 版本 | 来源 | 用途 |
|---|---|---|---|
| `dsh-notify-me` | 1.28.7 | npm | 离开页面也收提醒：系统通知 / 标题标记 / 提示音，审批快捷裁决与外部推送（**取代旧插件 plugin-task-chime**）|
| `dsh-memory-evolve` | ^0.1.0 | npm | 分层长期记忆 / 待办 / 技能管理 / 外部 CLI 调度 |
| `dshmarket` | ^1.85.1 | npm | DSH 可视化插件市场 |
| `@local/mcp-hub` | 1.0.0 | 本仓库 `plugin-mcp-hub/`（Add plugin 选目录）| MCP 服务器管理面板 |

## dsh-notify-me 装完必做（macOS）

1. 编译系统通知助手（需 Xcode Command Line Tools，几秒钟）：

   ```bash
   bash ~/.dsh/profiles/desktop/node_modules/dsh-notify-me/macos/build.sh
   ```

2. 第一次弹通知时在系统弹窗选「允许」；点错不会有第二次弹窗，去 **系统设置 → 通知 → DSH Notify** 手动打开。
3. 验证：设置 → 通知提醒 → 高级设置 → 运行环境与诊断，「macOS 通知助手」显示**已就绪**即全链路打通。
4. 编完不用重启 DSH，宿主会自动重新探测；macOS 桌面端通知不带「同意/拒绝」按钮，点通知回对话里裁决（平台限制）。

Windows 桌面端无需助手：宿主直接发原生 Toast，审批带「同意 / 拒绝」按钮。

## 变更记录

- 2026-12-02：通知插件由自研 `plugin-task-chime` 换为社区 `dsh-notify-me`（旧源码已从仓库移除，需要时可在历史提交中找回）。
