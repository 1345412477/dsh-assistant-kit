#!/usr/bin/env python3
"""新机器一次性授权：本地监听 3000 端口收回调，换取 user_access_token + refresh_token
并写入 ~/.dsh/.credentials.yaml（FEISHU_USER_ACCESS_TOKEN / FEISHU_USER_REFRESH_TOKEN）。"""
import http.server
import json
import os
import sys
import threading
import urllib.parse
import urllib.request

APP_ID = APP_SECRET = None
CREDS = os.path.expanduser('~/.dsh/.credentials.yaml')
SCOPE = ('offline_access space:document:retrieve docx:document:readonly docs:document.content:read '
         'docs:document.media:download drive:drive.metadata:readonly drive:file:download '
         'drive:file:view_record:readonly search:docs:read wiki:space:retrieve wiki:node:retrieve '
         'wiki:node:read sheets:spreadsheet:read sheets:spreadsheet.meta:read base:app:read '
         'base:table:read base:record:read base:record:retrieve base:record:create base:record:update '
         'base:record:delete im:message:readonly im:chat:read contact:user.basic_profile:readonly auth:user.id:read '
         # 2026-11-19 扩权：文档/云空间/表格/多维表格/知识库/消息/通讯录
         'docx:document.block:convert docx:document drive:drive sheets:spreadsheet bitable:app '
         'bitable:app:readonly wiki:wiki contact:user.employee_id:readonly '
         # 2026-11-30 扩权：审批（请假数据来源）
         # 注：attendance:* / contact:department:readonly 等在授权页报 20043（未开通用户身份类型），
         # 且非必需（考勤走应用身份、全员名单用群成员绕行），故不放入用户授权 scope。
         'approval:approval:readonly '
         # 2026-12-07 扩权：日历共享 ACL（把主日历共享给他人需 calendar:calendar）
         'calendar:calendar')
# 注：im:message:send_as_user 授权页报 20043（后台未开成/应用不支持），2026-11-19 移除
CODE_FILE = '/tmp/feishu_oauth_code.txt' if os.name != 'nt' else os.path.join(os.environ.get('TEMP', '/tmp'), 'feishu_oauth_code.txt')

def read_creds():
    vals = {}
    for line in open(CREDS):
        s = line.strip()
        for key in ('FEISHU_APP_ID', 'FEISHU_APP_SECRET'):
            if s.startswith(key + ':'):
                vals[key] = s.split(':', 1)[1].strip()
    return vals.get('FEISHU_APP_ID'), vals.get('FEISHU_APP_SECRET')

def write_refs(at, rt):
    lines = open(CREDS).read().splitlines(keepends=True)
    out, seen = [], {'at': False, 'rt': False}
    for line in lines:
        s = line.strip()
        indent = line[:len(line) - len(line.lstrip())]
        if s.startswith('FEISHU_USER_ACCESS_TOKEN:'):
            out.append(f'{indent}FEISHU_USER_ACCESS_TOKEN: {at}\n'); seen['at'] = True
        elif s.startswith('FEISHU_USER_REFRESH_TOKEN:'):
            out.append(f'{indent}FEISHU_USER_REFRESH_TOKEN: {rt}\n'); seen['rt'] = True
        else:
            out.append(line)
    for key, flag in (('FEISHU_USER_ACCESS_TOKEN', 'at'), ('FEISHU_USER_REFRESH_TOKEN', 'rt')):
        if not seen[flag]:
            out.append(f'  {key}: {at if flag == "at" else rt}\n')
    tmp = CREDS + '.tmp'
    with open(tmp, 'w') as f:
        f.writelines(out)
    os.chmod(tmp, 0o600)
    os.replace(tmp, CREDS)

class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        q = urllib.parse.urlparse(self.path)
        if q.path == '/callback':
            code = urllib.parse.parse_qs(q.query).get('code', [''])[0]
            if code:
                with open(CODE_FILE, 'w') as f:
                    json.dump({'code': code}, f)
                body = '<meta charset="utf-8"><h2>✅ 授权成功，可关闭此页面</h2>'
            else:
                body = '<meta charset="utf-8"><h2>❌ 授权失败</h2>'
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.end_headers()
            self.wfile.write(body.encode('utf-8'))
            threading.Thread(target=self.server.shutdown, daemon=True).start()
        else:
            self.send_response(404)
            self.end_headers()

    def log_message(self, *a):
        pass

def main():
    app_id, app_secret = read_creds()
    if os.path.exists(CODE_FILE):
        os.remove(CODE_FILE)  # 清掉上次残留的 code，避免拿到过期授权码
    params = urllib.parse.urlencode({
        'app_id': app_id, 'redirect_uri': 'http://localhost:3000/callback',
        'scope': SCOPE, 'state': 'bootstrap',
    })
    url = f'https://accounts.feishu.cn/open-apis/authen/v1/authorize?{params}'
    threading.Thread(target=lambda: (http.server.HTTPServer(('127.0.0.1', 3000), Handler).serve_forever()), daemon=True).start()
    print('AUTH_URL:')
    print(url)
    print('等待浏览器回调（最长 20 分钟，无需回车）...')
    for _ in range(600):
        if os.path.exists(CODE_FILE):
            break
        time.sleep(2)
    if not os.path.exists(CODE_FILE):
        print('❌ 超时未收到授权回调，退出')
        sys.exit(1)
    code = json.load(open(CODE_FILE))['code']
    body = json.dumps({'grant_type': 'authorization_code', 'client_id': app_id,
                       'client_secret': app_secret, 'code': code,
                       'redirect_uri': 'http://localhost:3000/callback'}).encode()
    req = urllib.request.Request('https://open.feishu.cn/open-apis/authen/v2/oauth/token',
                                 data=body, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as r:
        d = json.load(r)
    assert d.get('code') == 0 and d.get('access_token'), d
    write_refs(d['access_token'], d.get('refresh_token', ''))
    print('✅ 用户令牌已写入凭证库')

if __name__ == '__main__':
    import time
    main()
