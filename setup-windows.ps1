# DeepSeek 助手套件 Windows 安装脚本（2026-12-21 版 · DSH 0.3.0-rc.4）
# 用法: powershell -ExecutionPolicy Bypass -File setup-windows.ps1
# 前置: DeepSeek Harness 已安装并登录; Git/Node.js/Python 已装并加入 PATH
$ErrorActionPreference = "Continue"
$KIT_DIR = $PSScriptRoot
$DSH_HOME = "$env:USERPROFILE\.dsh"

Write-Host "== 1. 复制手册、技能与脚本 =="
New-Item -ItemType Directory -Force -Path "$DSH_HOME\handbooks", "$DSH_HOME\skills\feishu-docs", "$DSH_HOME\scripts", "$DSH_HOME\bin" | Out-Null
Copy-Item "$KIT_DIR\handbooks\feishu-assistant.md" "$DSH_HOME\handbooks\" -Force
Copy-Item "$KIT_DIR\skills\feishu-docs\SKILL.md" "$DSH_HOME\skills\feishu-docs\" -Force
Copy-Item "$KIT_DIR\scripts\*.py", "$KIT_DIR\scripts\*.bat" "$DSH_HOME\scripts\" -Force

Write-Host "== 2. 凭证（交互式填 Token，回车可跳过）=="
python "$DSH_HOME\scripts\setup-credentials.py"

Write-Host "== 3. 飞书用户令牌授权（浏览器点一次授权）=="
python "$DSH_HOME\scripts\feishu-bootstrap-oauth.py"

Write-Host "== 4. 注册每小时令牌刷新计划任务 =="
powershell -ExecutionPolicy Bypass -File "$DSH_HOME\scripts\setup-windows-task.ps1"

Write-Host "== 5. GitHub MCP 服务器二进制 =="
Write-Host "从 https://github.com/github/github-mcp-server/releases 下载 github-mcp-server_Windows_x86_64.zip"
Write-Host "解压 github-mcp-server.exe 到 $DSH_HOME\bin\"
$exe = "$DSH_HOME\bin\github-mcp-server.exe"
if (Test-Path $exe) { Write-Host "✓ 已就位: $exe" } else { Write-Host "⚠ 未找到 $exe —— 请按提示手动下载解压" }

Write-Host "== 6. MCP 接入配置（手动合并，详见 MCP.md）=="
Write-Host "把 $KIT_DIR\config\mcp-manager-entry.yml 的 - id: mcp-manager 段合进:"
Write-Host "  $DSH_HOME\profiles\desktop\cordis.patch.yml （顶层 YAML 列表）"
Write-Host "（把 /Users/terrytang 换成你的用户目录；github.command 改为 $exe；已有 mcp-manager 段就改 servers 别重复追加）"
Write-Host "三台 MCP 都是 toolLoading: on-demand：mcp__<server>__load_tools 之后再用工具。"

Write-Host "== 7. 注册双向自动同步（每 2 小时拉取+推送）=="
Copy-Item "$KIT_DIR\sync\dsh-kit-sync.ps1" "$DSH_HOME\scripts\" -Force
schtasks /Create /F /TN "DshKitSync" /SC HOURLY /MO 2 /TR "powershell.exe -ExecutionPolicy Bypass -WindowStyle Hidden -File $DSH_HOME\scripts\dsh-kit-sync.ps1" | Out-Null
Write-Host "同步任务已注册（日志: $DSH_HOME\scripts\kit-sync.log）。Windows 版 KIT_DIR 默认 = %USERPROFILE%\dsh-assistant-kit。"

Write-Host "== 8. 安装 DSH 插件（手动，清单见 PLUGINS.md）=="
Write-Host "重启 DSH → 侧边栏 插件 → 添加插件："
Write-Host "  npm 包: dshmarket / dsh-memory-evolve / dsh-notify-me / dsh-whale-widget"
Write-Host "  官方连接器: @deepseek-ai/dsh-tencent-meeting / @deepseek-ai/dsh-wecom"
Write-Host "  ❌ 不要装 @deepseek-ai/dsh-feishu / @deepseek-ai/dsh-tencent-docs（与 MCP 重合）"
Write-Host "装完必跑: python $KIT_DIR\scripts\apply-memory-evolve-patch.py"
Write-Host "Windows 桌面端通知由宿主发原生 Toast（审批带按钮），无需编译通知助手"

Write-Host ""
Write-Host "✅ 完成。重启 DSH 后新会话验证：说「看下我的飞书」"
