window.__ModuleLoader__.load({
  id: '@local/mcp-hub',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect } = React;

    const NS = 'mcpHub';
    const ENTRY_ID = 'mcp-manager';

    const zh = {
      title: 'MCP 管理',
      summary: '管理已接入的 MCP 服务器：查看连接状态，自由启用或停用，更改立即生效。',
      intro: '以下为当前配置的 MCP 服务器。开关切换后立即生效（连接自动重建），可随时再次切换回来。',
      noServers: '尚未接入任何 MCP 服务器。',
      loading: '加载中…',
      readonly: '设置文档当前只读，无法修改。',
      saveFailed: '保存失败，请重试。',
      transportStdio: '本地进程',
      transportHttp: '远程 HTTP',
      enabled: '启用',
      st_connected: '已连接',
      st_connecting: '连接中…',
      st_reconnecting: '重连中…',
      st_offline: '离线',
      st_disabled: '已停用',
      st_waiting: '等待凭证',
      st_failed: '失败',
      st_unknown: '未知状态',
      reasonLabel: '原因：',
    };
    const en = {
      title: 'MCP management',
      summary: 'Manage your connected MCP servers: see connection status and enable or disable each one. Changes apply immediately.',
      intro: 'These are the configured MCP servers. Toggles apply immediately (connections rebuild automatically) and can be switched back at any time.',
      noServers: 'No MCP servers connected yet.',
      loading: 'Loading…',
      readonly: 'The settings document is read-only right now.',
      saveFailed: 'Save failed, please retry.',
      transportStdio: 'Local process',
      transportHttp: 'Remote HTTP',
      enabled: 'Enabled',
      st_connected: 'Connected',
      st_connecting: 'Connecting…',
      st_reconnecting: 'Reconnecting…',
      st_offline: 'Offline',
      st_disabled: 'Disabled',
      st_waiting: 'Waiting for credentials',
      st_failed: 'Failed',
      st_unknown: 'Unknown',
      reasonLabel: 'Reason: ',
    };

    const STATUS_META = {
      connected: { key: 'st_connected', color: '#22a06b' },
      connecting: { key: 'st_connecting', color: '#d9a514' },
      reconnecting: { key: 'st_reconnecting', color: '#d9a514' },
      'waiting-credentials': { key: 'st_waiting', color: '#d9a514' },
      disabled: { key: 'st_disabled', color: '#8a8a8a' },
      offline: { key: 'st_offline', color: '#8a8a8a' },
      failed: { key: 'st_failed', color: '#cf4444' },
    };

    function normalizeViews(item) {
      if (Array.isArray(item)) return item;
      if (item && typeof item === 'object') {
        for (const key of ['servers', 'list', 'items', 'views']) {
          if (Array.isArray(item[key])) return item[key];
        }
      }
      return [];
    }

    function Switch(props) {
      const { on, disabled, onClick, label } = props;
      return h('button', {
        onClick,
        disabled,
        role: 'switch',
        'aria-checked': on,
        'aria-label': label,
        style: {
          width: 40, height: 22, borderRadius: 11, border: 'none', cursor: disabled ? 'default' : 'pointer',
          background: on ? '#22a06b' : '#c9c9c9', position: 'relative', padding: 0, opacity: disabled ? 0.55 : 1,
          transition: 'background 120ms', flexShrink: 0,
        },
      }, h('span', {
        style: {
          position: 'absolute', top: 2, left: on ? 20 : 2, width: 18, height: 18, borderRadius: 9,
          background: '#ffffff', boxShadow: '0 1px 2px rgba(0,0,0,0.25)', transition: 'left 120ms',
        },
      }));
    }

    return {
      inject: ['slots', 'locale', 'configForms', 'remote', 'remote.mcpManager'],
      apply(ctx) {
        const t = ctx.locale.bind(NS);
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'mcp-hub: dictionaries');

        const form = ctx.configForms.get(ENTRY_ID);
        const mgr = () => ctx.remote.mcpManager;

        // 实时服务器视图的小型订阅（优先 watch 流，失败退化为 10 秒轮询 list）
        let liveViews = [];
        const listeners = new Set();
        const publish = () => listeners.forEach((l) => l());
        const setViews = (next) => { liveViews = normalizeViews(next); publish(); };
        let watchStarted = false;
        ctx.effect(() => {
          const ac = new AbortController();
          (async () => {
            try {
              const stream = mgr().watch(ac.signal);
              if (stream && typeof stream[Symbol.asyncIterator] === 'function') {
                for await (const item of stream) setViews(item);
              } else {
                setViews(await stream);
              }
            } catch (e) {
              if (!ac.signal.aborted) console.warn('[mcp-hub] watch failed:', e);
            }
          })();
          return () => ac.abort();
        }, 'mcp-hub: watch');
        ctx.effect(() => {
          const poll = setInterval(() => {
            if (liveViews.length === 0) {
              Promise.resolve(mgr().list()).then((l) => setViews(l)).catch(() => {});
            }
          }, 10000);
          const initial = setTimeout(() => {
            Promise.resolve(mgr().list()).then((l) => setViews(l)).catch(() => {});
          }, 1200);
          return () => { clearInterval(poll); clearTimeout(initial); };
        }, 'mcp-hub: list fallback');

        function McpHubTab(props) {
          const view = props && props.view === 'summary' ? 'summary' : 'page';
          const [snap, setSnap] = useState(() => { try { return form.getSnapshot(); } catch { return null; } });
          const [err, setErr] = useState('');
          const [busy, setBusy] = useState('');

          useEffect(() => {
            const un = form.subscribe(() => setSnap(form.getSnapshot()));
            setSnap(form.getSnapshot());
            return un;
          }, []);

          if (view === 'summary') {
            return h('div', { style: { color: 'inherit', opacity: 0.85 } }, t('summary'));
          }

          let configServers = null;
          try { configServers = (snap && snap.value && snap.value.servers) || null; } catch { /* ignore */ }
          const viewsByName = {};
          for (const v of liveViews || []) viewsByName[v.name] = v;

          const names = configServers
            ? Object.keys(configServers)
            : (liveViews || []).filter((v) => v.configured === false).map((v) => v.name);

          const rows = [];
          for (const name of names) {
            const entry = (configServers && configServers[name]) || null;
            const view = viewsByName[name] || (liveViews || []).find((v) => v.name === name);
            const enabled = entry.enabled !== false;
            rows.push({ name, entry, view, enabled, configured: configServers ? true : (view ? view.configured !== false : false) });
          }
          for (const v of liveViews || []) {
            if (v.configured === false && !rows.some((r) => r.name === v.name)) {
              rows.push({ name: v.name, entry: null, view: v, enabled: false, configured: false });
            }
          }

          const statusOf = (row) => {
            const state = (row.view && row.view.status && row.view.status.state)
              || (row.enabled === false ? 'disabled' : 'connecting');
            const meta = STATUS_META[state] || { key: 'st_unknown', color: '#8a8a8a' };
            const detail = state === 'failed'
              ? ((row.view && row.view.status && row.view.status.lastError)
                || (row.view && row.view.status && row.view.status.result && row.view.status.result.cleanupError) || '')
              : '';
            return { state, label: t(meta.key), color: meta.color, detail };
          };

          const toggle = (name, next) => {
            setErr(''); setBusy(name);
            form.mutate([{ op: 'set', path: ['servers', name, 'enabled'], value: next }])
              .then((ok) => { if (!ok) setErr(t('saveFailed')); })
              .catch((e) => setErr(String((e && e.message) || e)))
              .finally(() => setBusy(''));
          };

          const writable = !snap || snap.writable !== false;

          return h('div', { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
            h('p', { style: { margin: '0 0 4px', color: 'inherit', opacity: 0.8 } }, t('intro')),
            err ? h('div', { role: 'alert', style: { color: '#cf4444', fontSize: 13 } }, err) : null,
            snap === null ? h('div', { style: { opacity: 0.7 } }, t('loading')) : null,
            snap && snap.status === 'unavailable' ? h('div', { style: { opacity: 0.7 } }, t('readonly')) : null,
            snap && snap.status === 'ready' && !snap.writable
              ? h('div', { style: { color: '#d9a514', fontSize: 13 } }, t('readonly')) : null,
            rows.length === 0 && snap && snap.status === 'ready'
              ? h('div', { style: { opacity: 0.7 } }, t('noServers')) : null,
            h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
              rows.map((row) => {
                const s = statusOf(row);
                const isBusy = busy === row.name;
                const detail = row.entry
                  ? (row.entry.transport === 'stdio'
                    ? t('transportStdio') + ' · ' + (row.entry.command || '')
                    : t('transportHttp') + ' · ' + (row.entry.url || ''))
                  : '';
                return h('div', {
                  key: row.name,
                  style: {
                    display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px',
                    border: '1px solid rgba(127,127,127,0.28)', borderRadius: 10,
                  },
                },
                  h('div', { style: { flex: 1, minWidth: 0 } },
                    h('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                      h('span', { style: { fontWeight: 600 } }, row.name),
                      h('span', {
                        style: { fontSize: 11, padding: '1px 8px', borderRadius: 8, background: 'rgba(127,127,127,0.14)' },
                      }, row.entry ? (row.entry.transport === 'stdio' ? t('transportStdio') : t('transportHttp')) : ''),
                      h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13 } },
                        h('span', { style: { width: 8, height: 8, borderRadius: 4, background: s.color, display: 'inline-block' } }),
                        s.label),
                    ),
                    detail ? h('div', {
                      style: { fontSize: 12, opacity: 0.75, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
                    }, detail) : null,
                    s.detail ? h('div', {
                      style: { fontSize: 12, color: '#cf4444', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
                    }, t('reasonLabel') + s.detail) : null,
                  ),
                  row.configured
                    ? h(Switch, {
                        on: row.enabled, disabled: isBusy || !writable,
                        onClick: () => toggle(row.name, !row.enabled),
                        label: t('enabled') + ' · ' + row.name,
                      })
                    : null,
                );
              }),
            ),
          );
        }

        // 渲染兜底：组件崩溃时显示原因而不是白屏
        function SafeMcpHubTab(props) {
          try {
            return McpHubTab(props);
          } catch (e) {
            return h('div', { style: { color: '#cf4444', fontSize: 13, padding: 12 } },
              'MCP 管理页面渲染出错：' + String((e && e.message) || e));
          }
        }

        ctx.effect(
          () => ctx.configForms.whileServed([ENTRY_ID], () => ctx.slots.inject('plugins.item', () => ctx.slots.register(
            {
              name: 'plugins.item',
              id: ENTRY_ID,
              order: 40,
              label: () => t('title'),
              locale: NS,
            },
            SafeMcpHubTab,
          ))),
          'mcp-hub: plugins tab',
        );
      },
    };
  },
});
