# @local/task-chime — 任务完成提醒

当 DeepSeek Harness 中的智能体完成任务（回合结束、回到空闲状态）时，播放一声系统提示音和/或弹出桌面通知。

## 安装与卸载

**安装**

- 打包产物：工作区根目录的 `local-task-chime-1.1.0.tgz`（自包含，含全部运行文件）。
- 两种安装方式：
  - **标准安装（推荐）**：在 **Plugins（插件）页 → 添加插件** 中填入 tarball 的绝对路径，或直接让助手执行安装。插件及其依赖（`@deepseek-ai/schemastery`）会完整装入 profile（`~/.dsh/profiles/desktop/node_modules`），与源码目录解耦，删除或移动源码不影响使用。
  - **开发模式**：用源码目录 `task-chime/` 安装（链接模式），改完源码重新启用即生效；源码目录移动后失效，适合调试，日常使用建议标准安装。
- 升级：改完源码后重新 `pnpm pack`，卸载旧版再安装新 tarball。

**卸载**

- 在插件页该插件的详情页操作：**启用/停用** 开关立即生效（停用即静音）；**卸载** 移除插件及其全部注册。
- 已保存的设置写在 profile 的 `cordis.patch.yml`（用户补丁层），卸载不会删除；重新安装后条目 id（`task-chime`）相同，设置自动恢复。
- 卸载不影响任何历史会话记录。

## 在哪里设置

打开 **插件（Plugins）页** → 已安装里的 **任务完成提示音** → 行上的 **配置**，即可调整：

- **启用提醒**：总开关；
- **提醒方式**：仅提示音 / 仅桌面通知 / 提示音和通知；
- **提示音**：macOS 系统声音（Glass、Ping、Hero、Submarine 等）；
- **音量**：0–100%。

修改即时生效（volatile 配置），不需要重启 Harness 或刷新页面。

## 工作方式

- 监听 Host 的 `agent/status` 事件；只对"运行中 → 空闲"的转换提醒，智能体创建、销毁或本来空闲时不触发。
- 短时间内多个智能体同时收尾（例如子代理批量完成）合并为一次提醒（`coalesceMs`，默认 800ms）。
- 两次提醒之间有最小间隔（`minGapMs`，默认 2000ms）。
- 提醒方式：
  - **仅提示音**：`afplay` 播放系统声音；
  - **仅桌面通知**：macOS 通知中心横幅，横幅自带所选提示音；
  - **提示音和通知**：播放提示音 + 无声横幅（只响一声）。
- 播放失败只警告一次，绝不影响任务执行。

## YAML 配置（进阶）

进阶参数保留在 profile 的 `cordis.patch.yml` 中，通过条目 id `task-chime` 覆盖：

```yaml
- id: task-chime
  config:
    title: DeepSeek Harness        # 桌面通知标题
    message: 任务完成 · Task completed  # 桌面通知正文
    coalesceMs: 800                # 同时完成的合并窗口（毫秒）
    minGapMs: 2000                 # 两次提醒的最小间隔（毫秒）
```

## 播放方式

- 提示音：macOS `afplay` 播放 `/System/Library/Sounds/<sound>.aiff`；Windows 用 `Media.SoundPlayer` 播放 `notify.wav`；Linux 尽力尝试 `paplay` / `pw-play` / `aplay`。
- 桌面通知：macOS 通过 `osascript` 调用通知中心；其他平台暂未实现（回退为仅提示音）。
