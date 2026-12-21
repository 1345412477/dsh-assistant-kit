# 快照说明

- 文件名前缀 = 主机名（`hostname -s`）；由 `dsh-kit-sync.sh/.ps1` 每 2 小时自动刷新。
- `TerrydeMacBook-Air.*` = 当前这台 Mac 的基线（2026-12-21，DSH 0.3.0-rc.4，MCP 已去重 + on-demand）。
- `Jianqis-MacBook-Air.*` = 11-19 的旧机快照，仅历史参考（当时还有 @local/mcp-hub）。
- `*.cordis.patch.yml` 里有该机的绝对路径（`/Users/terrytang/...`），**不能整段直接套到新机**；按 `MCP.md` 的说明改路径、只取 mcp-manager 段。
- `*.credential-refs.txt` 只有 ref 键名，没有任何值。
