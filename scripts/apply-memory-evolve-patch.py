#!/usr/bin/env python3
"""dsh-memory-evolve 0.1.0 × DSH 0.3.x compatibility patch.

DSH 0.3.x guards `ctx.root` behind inject. dsh-memory-evolve's advisor does
    const root = ctx.get?.('root') ?? ctx.root
which throws "cannot get property root without inject" during apply() and
kills the whole plugin fiber -> memory / dtodo / skill_manage tools disappear.

This script wraps that lookup in try/catch. Idempotent; backs up first.
Re-run after reinstalling or upgrading dsh-memory-evolve (pnpm overwrites the file).

Usage: python3 apply-memory-evolve-patch.py [path-to-advisor-index.js]
"""
from __future__ import annotations

import re
import shutil
import sys
import time
from pathlib import Path

DEFAULT = (
    Path.home()
    / ".dsh/profiles/desktop/node_modules/dsh-memory-evolve/lib/advisor/index.js"
)

OLD_RE = re.compile(
    r"^(?P<indent>[ \t]*)const root = ctx\.get\?\.\('root'\) \?\? ctx\.root\s*$",
    re.M,
)


def main() -> int:
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT
    if not target.is_file():
        print(f"✗ 找不到 {target}\n  请先在 DSH 插件页安装 dsh-memory-evolve，或用参数指定 advisor/index.js")
        return 1

    src = target.read_text(encoding="utf-8")

    if "try { root = ctx.get?.('root') ?? ctx.root } catch" in src:
        print("✓ 已是修补后的版本，无需改动")
        return 0

    m = OLD_RE.search(src)
    if not m:
        print("✗ 没找到待修补的 `const root = ctx.get?.('root') ?? ctx.root` 行。")
        print("  插件版本可能已变，请人工看 lib/advisor/index.js：给 ctx.root 的读取加 try/catch。")
        return 2

    indent = m.group("indent")
    new = (
        f"{indent}// [local patch] DSH 0.3.x: ctx.root 未 inject 时读取会抛，探测失败退回本作用域 ctx.llm\n"
        f"{indent}let root\n"
        f"{indent}try {{ root = ctx.get?.('root') ?? ctx.root }} catch {{ root = undefined }}"
    )
    patched = src[: m.start()] + new + src[m.end() :]

    backup_dir = Path.home() / ".dsh/backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    backup = backup_dir / f"dsh-memory-evolve-advisor-index.{time.strftime('%Y%m%d-%H%M%S')}.bak"
    shutil.copy2(target, backup)
    target.write_text(patched, encoding="utf-8")

    print(f"✓ 已修补 {target}")
    print(f"  备份：{backup}")
    print("  请完全退出并重开 DSH（或重载插件），再验证 memory / dtodo 工具是否回来。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
