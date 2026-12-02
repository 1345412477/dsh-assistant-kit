#!/usr/bin/env python3
"""
飞书全员考勤报表（应用身份 / tenant_access_token）

用法:
  python3 ~/.dsh/scripts/feishu-attendance-report.py [YYYYMMDD_from] [YYYYMMDD_to] [--raw]
  默认区间: 本月 1 号 ~ 今天

依赖的应用权限（开放平台 → 权限管理，发布版本后生效）:
  attendance:rule:readonly   查询考勤组 / 班次
  attendance:task:readonly   查询打卡流水
  contact:user.base:readonly  读通讯录成员基础信息（列全员）
  contact:department:readonly 读部门（按部门遍历成员）
  并在「通讯录权限范围」中设为: 全部成员
"""
import re, os, sys, json, datetime, urllib.request, urllib.error, urllib.parse as up

CRED = os.path.expanduser('~/.dsh/.credentials.yaml')
BASE = 'https://open.feishu.cn/open-apis'


def cred(pat):
    s = open(CRED).read()
    m = re.search(pat, s)
    return m.group(1) if m else None


APP_ID = cred(r'FEISHU_APP_ID:\s*["\']?([A-Za-z0-9_-]+)')
APP_SECRET = cred(r'FEISHU_APP_SECRET:\s*["\']?([A-Za-z0-9_-]+)')


def http(method, path, token=None, body=None):
    url = path if path.startswith('http') else BASE + path
    data = json.dumps(body).encode() if body is not None else None
    h = {'Content-Type': 'application/json; charset=utf-8'}
    if token:
        h['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request(url, data=data, method=method, headers=h)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as ex:
        try:
            return json.loads(ex.read().decode())
        except Exception:
            return {'code': ex.code, 'msg': 'HTTP %s' % ex.code}
    except Exception as ex:
        return {'code': -1, 'msg': str(ex)}


def tenant_token():
    r = http('POST', '/auth/v3/tenant_access_token/internal',
             body={'app_id': APP_ID, 'app_secret': APP_SECRET})
    if r.get('code') != 0:
        raise SystemExit('取 tenant_access_token 失败: %s' % r)
    return r['tenant_access_token']


def die_if_denied(tag, r):
    if r.get('code') == 0:
        return True
    pv = [x.get('subject') for x in (r.get('error') or {}).get('permission_violations', [])]
    print('[%s] 失败 code=%s msg=%s' % (tag, r.get('code'), r.get('msg')))
    if pv:
        print('   缺少权限: %s' % ', '.join(pv))
    return False


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    raw = '--raw' in sys.argv
    today = datetime.date.today()
    if len(args) >= 2:
        d_from, d_to = args[0], args[1]
    else:
        d_from = today.replace(day=1).strftime('%Y%m%d')
        d_to = today.strftime('%Y%m%d')
    print('区间: %s ~ %s' % (d_from, d_to))

    tt = tenant_token()
    print('应用身份令牌: OK')

    # 1) 考勤组 / 班次
    groups = http('GET', '/attendance/v1/groups?page_size=50', tt)
    if not die_if_denied('考勤组', groups):
        return 2
    gitems = (groups.get('data') or {}).get('group_list') or (groups.get('data') or {}).get('items') or []
    print('考勤组: %d 个 -> %s' % (len(gitems), [g.get('group_name') for g in gitems]))

    shifts = http('GET', '/attendance/v1/shifts?page_size=50', tt)
    sitems = (shifts.get('data') or {}).get('shift_list') or []
    print('班次: %d 个' % len(sitems))

    # 2) 全员名单（通讯录）
    users = []
    r = http('GET', '/contact/v3/users/find_by_department?department_id=0&page_size=50&department_id_type=open_department_id&user_id_type=open_id', tt)
    if r.get('code') == 0:
        users = (r.get('data') or {}).get('items') or []
    else:
        print('[通讯录 find_by_department] code=%s msg=%s' % (r.get('code'), r.get('msg')))
        # 退路：遍历部门
        deps = http('GET', '/contact/v3/departments?page_size=50&department_id_type=open_department_id&user_id_type=open_id', tt)
        if deps.get('code') == 0:
            for d in (deps.get('data') or {}).get('items', []):
                u = http('GET', '/contact/v3/users/find_by_department?department_id=%s&page_size=50&department_id_type=open_department_id&user_id_type=open_id' % up.quote(d.get('open_department_id', '')), tt)
                if u.get('code') == 0:
                    users += (u.get('data') or {}).get('items') or []
    # 去重
    seen, uniq = set(), []
    for u in users:
        k = u.get('open_id') or u.get('user_id')
        if k and k not in seen:
            seen.add(k)
            uniq.append(u)
    users = uniq
    print('通讯录成员: %d 人' % len(users))
    if not users:
        print('⚠️ 拿不到成员名单：需开通 contact:user.base:readonly / contact:department:readonly，并把「通讯录权限范围」设为全部成员')
        return 3

    if raw and users:
        print('成员字段样例:', json.dumps({k: users[0].get(k) for k in ('name', 'open_id', 'user_id', 'employee_no', 'employee_id') if users[0].get(k) is not None}, ensure_ascii=False))

    # 3) 打卡流水：employee_type 依次尝试
    ids = None
    emp_type = None
    for t, key in (('employee_id', 'employee_id'), ('employee_no', 'employee_no'), ('employee_id', 'user_id')):
        vals = [u.get(key) for u in users if u.get(key)]
        if not vals:
            continue
        r = http('POST', '/attendance/v1/user_tasks/query?employee_type=%s&ignore_invalid_users=true' % t,
                 tt, {'user_ids': vals, 'check_date_from': int(d_from), 'check_date_to': int(d_to)})
        if r.get('code') == 0:
            ids, emp_type = vals, t
            print('打卡流水: 用 %s 查询成功（%d 人）' % (t, len(vals)))
            break
        else:
            print('[打卡流水 employee_type=%s key=%s] code=%s msg=%s' % (t, key, r.get('code'), str(r.get('msg'))[:100]))
            if not die_if_denied('打卡流水', r):
                return 2

    if not ids:
        return 4

    r = http('POST', '/attendance/v1/user_tasks/query?employee_type=%s&ignore_invalid_users=true' % emp_type,
             tt, {'user_ids': ids, 'check_date_from': int(d_from), 'check_date_to': int(d_to)})
    if not die_if_denied('打卡流水', r):
        return 2
    results = (r.get('data') or {}).get('user_task_results') or []

    if raw:
        print('原始返回样例:', json.dumps(results[:1], ensure_ascii=False)[:1500])

    # 4) 汇总
    print('\n%s' % ('=' * 78))
    print('%-16s %-8s %-8s %-6s %-6s %s' % ('姓名', '应出勤', '实出勤', '异常', '迟到', '日均工时'))
    print('-' * 78)
    name_by_id = {u.get('user_id'): u.get('name') for u in users}
    for res in results:
        nm = res.get('name') or name_by_id.get(res.get('user_id')) or res.get('employee_no') or str(res.get('user_id'))
        tasks = res.get('tasks') or []
        expect = len(tasks)
        ok = late = 0
        for t in tasks:
            if t.get('is_need_check'):
                # 判定：有打卡且无异常视为出勤
                if (t.get('check_in_record') or t.get('check_out_record')):
                    ok += 1
                if t.get('late_off_times') or t.get('late_off_duration') or (t.get('check_in_result') == 'Late'):
                    late += 1
        bad = expect - ok
        print('%-16s %-8s %-8s %-6s %-6s %s' % (nm, expect, ok, bad, late, '-'))
    print('=' * 78)
    return 0


if __name__ == '__main__':
    sys.exit(main())
