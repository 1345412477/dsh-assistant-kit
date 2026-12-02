#!/bin/bash
# dsh-kit-sync.sh — DSH 助手套件双向自动同步（拉取 + 推送），每 2 小时由 launchd/计划任务调用
# 设计护栏：
#   1. 凭证值永不进仓库（只同步 ref 名清单，不含值）
#   2. cordis.patch.yml 只按主机名快照备份，绝不自动应用到其他机器（路径/代理端口各机不同）
#   3. 冲突自动 abort 并记日志，下轮重试；单机独占锁防重叠
#   4. 网络失败静默退出（GitHub 间歇性），下轮再试
set -u
KIT_DIR="$HOME/Documents/deepseek-harness/default-workspace/dsh-assistant-kit"
LOG="$HOME/.dsh/scripts/kit-sync.log"
LOCK="/tmp/dsh-kit-sync.lock"
CRED="$HOME/.dsh/.credentials.yaml"
GIT_NAME="<用户>"; GIT_EMAIL="<git-email>"
HOST=$(hostname -s 2>/dev/null || hostname)
PROXY="http://127.0.0.1:7897"

log() { echo "$(date '+%F %T') $*" >> "$LOG"; }

# --- 单机锁：防止上轮未结束又开一轮 ---
mkdir "$LOCK" 2>/dev/null || { log "SKIP: 上一轮仍在运行"; exit 0; }
trap 'rmdir "$LOCK" 2>/dev/null' EXIT

[ -d "$KIT_DIR/.git" ] || { log "ERR: 仓库不存在 $KIT_DIR"; exit 1; }
cd "$KIT_DIR" || exit 1

# --- 第 1 步：本机活跃配置 → 仓库（暂存变更） ---
changed=0
sync_file() {  # sync_file <源> <仓库内相对路径>
  local src="$1" dst="$2"
  [ -f "$src" ] || return 0
  mkdir -p "$(dirname "$dst")"
  if ! cmp -s "$src" "$dst" 2>/dev/null; then cp "$src" "$dst"; changed=1; fi
}
# 手册（agent 直接写的活跃副本）
for f in "$HOME"/.dsh/handbooks/*.md; do sync_file "$f" "handbooks/$(basename "$f")"; done
# 技能
if [ -d "$HOME/.dsh/skills" ]; then
  (cd "$HOME/.dsh/skills" && find . -name '*.md' -type f) | while read -r f; do
    sync_file "$HOME/.dsh/skills/$f" "skills/$f"
  done
fi
# 运维脚本（只收自己写的 .py/.sh，排除日志）
for f in "$HOME"/.dsh/scripts/*.py "$HOME"/.dsh/scripts/*.sh; do
  case "$f" in *kit-sync*) continue;; esac
  sync_file "$f" "scripts/$(basename "$f")"
done
# 本机 profile 配置快照（含 ${credential:} 占位符，不含明文密钥）
sync_file "$HOME/.dsh/profiles/desktop/cordis.patch.yml" "config/snapshots/$HOST.cordis.patch.yml"
# 插件清单快照（精确版本钉子，换机恢复以此为准）
sync_file "$HOME/.dsh/profiles/desktop/package.json" "config/snapshots/$HOST.profile-package.json"
# 凭证 ref 名清单（仅键名）
grep -E "^\s+[A-Z_]+:" "$CRED" 2>/dev/null | sed 's/:.*//;s/^\s*//' | sort -u > "config/snapshots/$HOST.credential-refs.txt"
changed=1  # ref 清单每轮重写，靠 git 判定是否有实质变更

git add -A 2>/dev/null
if ! git diff --cached --quiet; then
  git -c user.name="$GIT_NAME" -c user.email="$GIT_EMAIL" commit -m "auto-sync($HOST): 配置快照与知识更新 $(date '+%F %T')" -q
  log "COMMIT: 本机变更已提交"
else
  log "NOCHANGE: 本机无新变更"
fi

# --- 第 2 步：推送（直连优先，失败走代理；被拒则先 rebase 拉取再推） ---
TOKEN=$(grep 'GITHUB_TOKEN:' "$CRED" 2>/dev/null | sed 's/.*GITHUB_TOKEN: *//' | tr -d ' ')
[ -n "$TOKEN" ] || { log "ERR: 无 GITHUB_TOKEN"; exit 1; }
URL="https://1345412477:${TOKEN}@github.com/1345412477/dsh-assistant-kit.git"
unset HTTPS_PROXY HTTP_PROXY
git remote remove kit-sync-tmp 2>/dev/null
git remote add kit-sync-tmp "$URL"

push_try() { git push kit-sync-tmp main 2>>"$LOG"; }
export HTTPS_PROXY="$PROXY" HTTP_PROXY="$PROXY"
if ! push_try; then
  log "PUSH-REJECTED/FAIL: 尝试 rebase 后重推"
  if git pull --rebase --autostash kit-sync-tmp main >>"$LOG" 2>&1; then
    push_try || log "PUSH-FAIL: 网络或权限（下轮重试）"
  else
    git rebase --abort 2>/dev/null
    log "PULL-CONFLICT: 远端有冲突更新，已保留本机版本（需人工合并）"
  fi
fi
git remote remove kit-sync-tmp 2>/dev/null

# --- 第 3 步：拉取远端 → 应用到本机活跃位置 ---
git remote add kit-sync-tmp "$URL" 2>/dev/null
if ! git fetch kit-sync-tmp main >>"$LOG" 2>&1; then
  git remote remove kit-sync-tmp 2>/dev/null
  log "FETCH-FAIL: 网络（下轮重试）"
  exit 0
fi
git remote remove kit-sync-tmp 2>/dev/null
if git merge --ff-only FETCH_HEAD -q >>"$LOG" 2>&1; then
  applied=0
  # 手册回写
  for f in handbooks/*.md; do
    [ -f "$f" ] || continue
    cmp -s "$f" "$HOME/.dsh/handbooks/$(basename "$f")" 2>/dev/null || { cp "$f" "$HOME/.dsh/handbooks/"; applied=1; }
  done
  # 技能回写
  (cd "$KIT_DIR" && find skills -name '*.md' -type f 2>/dev/null) | while read -r f; do
    cmp -s "$f" "$HOME/.dsh/$f" 2>/dev/null || { mkdir -p "$(dirname "$HOME/.dsh/$f")"; cp "$f" "$HOME/.dsh/$f"; }
  done
  # 脚本回写（排除自身的注册清单类）
  for f in scripts/*.py scripts/*.sh; do
    [ -f "$f" ] || continue
    case "$f" in *kit-sync*) continue;; esac
    cmp -s "$f" "$HOME/.dsh/scripts/$(basename "$f")" 2>/dev/null || { cp "$f" "$HOME/.dsh/scripts/"; chmod +x "$HOME/.dsh/scripts/$(basename "$f")"; applied=1; }
  done
  log "APPLY: 远端更新已应用${applied:+（活跃文件已刷新）}"
else
  log "FF-FAIL: 本地与远端分叉（通常上轮冲突遗留，需人工处理一次）"
fi
log "---- 本轮结束 ----"
