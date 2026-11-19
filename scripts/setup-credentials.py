#!/usr/bin/env python3
"""交互式写入 ~/.dsh/.credentials.yaml 的 refs（新机器凭证初始化）。"""
import os
import sys

CREDS = os.path.expanduser('~/.dsh/.credentials.yaml')
REFS = [
    ('FEISHU_APP_ID', '飞书应用 App ID（cli_ 开头）'),
    ('FEISHU_APP_SECRET', '飞书应用 App Secret'),
    ('TENCENT_DOCS_TOKEN', '腾讯文档个人 Token（docs.qq.com/open/auth/mcp.html 获取）'),
    ('GITHUB_TOKEN', 'GitHub PAT（github_pat_ 或 ghp_ 开头）'),
    ('ZAI_CODING_CN_API_KEY', 'Z.ai 编程 API Key（可选，回车跳过）'),
]

def main():
    os.makedirs(os.path.dirname(CREDS), exist_ok=True)
    if not os.path.exists(CREDS):
        with open(CREDS, 'w') as f:
            f.write('version: 1\nrefs: {}\n')
        os.chmod(CREDS, 0o600)
    values = {}
    for key, tip in REFS:
        v = input(f'{key}（{tip}，回车跳过）: ').strip()
        if v:
            values[key] = v
    lines = open(CREDS).read().splitlines(keepends=True)
    out, written = [], []
    for line in lines:
        s = line.strip()
        replaced = False
        for key, v in values.items():
            if s.startswith(key + ':'):
                indent = line[:len(line) - len(line.lstrip())]
                out.append(f'{indent}{key}: {v}\n')
                written.append(key)
                replaced = True
                break
        if not replaced:
            out.append(line)
    for key, v in values.items():
        if key not in written:
            out.append(f'  {key}: {v}\n')
            written.append(key)
    tmp = CREDS + '.tmp'
    with open(tmp, 'w') as f:
        f.writelines(out)
    os.chmod(tmp, 0o600)
    os.replace(tmp, CREDS)
    print('已写入:', ', '.join(written))
    print('注意: DSH 凭证监视器会自动重载；飞书用户令牌请再运行 feishu-bootstrap-oauth.py')

if __name__ == '__main__':
    main()
