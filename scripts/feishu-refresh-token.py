#!/usr/bin/env python3
"""飞书 MCP 用户令牌定时刷新脚本。

流程：从 ~/.dsh/.credentials.yaml 读取 FEISHU_USER_REFRESH_TOKEN，
调用飞书 OAuth v2 刷新接口换取新 access_token（refresh_token 轮换则同步更新），
原子写回凭证文件（权限 600）。DSH 凭证监视器检测到变更后自动重建 MCP 连接。
"""
import json
import os
import sys
import time
import urllib.request

CREDS = os.path.expanduser('~/.dsh/.credentials.yaml')
LOG = os.path.expanduser('~/.dsh/scripts/feishu-refresh.log')
TOKEN_URL = 'https://open.feishu.cn/open-apis/authen/v2/oauth/token'


def log(msg):
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    with open(LOG, 'a') as f:
        f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {msg}\n")


def read_refs():
    vals = {}
    for line in open(CREDS):
        s = line.strip()
        for key in ('FEISHU_APP_ID', 'FEISHU_APP_SECRET', 'FEISHU_USER_REFRESH_TOKEN'):
            if s.startswith(key + ':'):
                vals[key] = s.split(':', 1)[1].strip()
    return vals.get('FEISHU_APP_ID'), vals.get('FEISHU_APP_SECRET'), vals.get('FEISHU_USER_REFRESH_TOKEN')


def update_refs(new_at, new_rt):
    lines = open(CREDS).read().splitlines(keepends=True)
    out, seen_at, seen_rt = [], False, False
    for line in lines:
        s = line.strip()
        indent = line[:len(line) - len(line.lstrip())]
        if s.startswith('FEISHU_USER_ACCESS_TOKEN:'):
            out.append(f'{indent}FEISHU_USER_ACCESS_TOKEN: {new_at}\n')
            seen_at = True
        elif s.startswith('FEISHU_USER_REFRESH_TOKEN:'):
            out.append(f'{indent}FEISHU_USER_REFRESH_TOKEN: {new_rt}\n')
            seen_rt = True
        else:
            out.append(line)
    if not (seen_at and seen_rt):
        raise RuntimeError('凭证文件中缺少待更新的 ref 行')
    tmp = CREDS + '.tmp'
    with open(tmp, 'w') as f:
        f.writelines(out)
    os.chmod(tmp, 0o600)
    os.replace(tmp, CREDS)


def main():
    app_id, app_secret, refresh = read_refs()
    if not all([app_id, app_secret, refresh]):
        log('FAIL 凭证文件缺少 APP_ID / APP_SECRET / USER_REFRESH_TOKEN')
        return 2
    body = json.dumps({
        'grant_type': 'refresh_token',
        'client_id': app_id,
        'client_secret': app_secret,
        'refresh_token': refresh,
    }).encode()
    req = urllib.request.Request(TOKEN_URL, data=body,
                                 headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            d = json.load(r)
    except Exception as e:
        log(f'FAIL 网络异常: {e}')
        return 1
    if d.get('code') != 0 or not d.get('access_token'):
        log(f"FAIL 刷新被拒: code={d.get('code')} msg={d.get('msg')}")
        return 1
    new_at = d['access_token']
    rotated = bool(d.get('refresh_token'))
    new_rt = d.get('refresh_token') or refresh
    try:
        update_refs(new_at, new_rt)
    except Exception as e:
        log(f'FAIL 写回凭证失败: {e}（注意: refresh_token 可能已轮换，旧值作废）')
        return 1
    log(f"OK 刷新成功 expires_in={d.get('expires_in')}s refresh_token轮换={'是' if rotated else '否'}")
    return 0


if __name__ == '__main__':
    sys.exit(main())
