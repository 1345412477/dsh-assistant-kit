window.__ModuleLoader__.load({
  id: '@local/task-chime',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /** Locale dictionary namespace owned by this client module. */
    const NS = 'taskChime.settings';
    /** Keyed slot address: `<package name>#<row id>` per the Plugins page contract. */
    const ROW_KEY = '@local/task-chime#task-chime';
    /** The settings namespace this page edits: the bundle patch's row id. */
    const SETTINGS_NS = 'task-chime';

    /** macOS system sounds shipped in /System/Library/Sounds. */
    const SOUNDS = ['Basso', 'Blow', 'Bottle', 'Frog', 'Funk', 'Glass', 'Hero', 'Morse', 'Ping', 'Pop', 'Purr', 'Sosumi', 'Submarine', 'Tink'];

    const zh = {
      summary: '任务完成后播放提示音或显示桌面通知',
      enabledLabel: '启用提醒',
      enabledHint: '智能体完成任务、回到空闲时提醒',
      styleLabel: '提醒方式',
      styleSound: '仅提示音',
      styleNotification: '仅桌面通知',
      styleBoth: '提示音和通知',
      soundLabel: '提示音',
      soundHint: '取自 macOS 系统声音（/System/Library/Sounds）',
      volumeLabel: '音量',
      statusSaved: '已保存',
      statusRejected: '保存被拒绝',
      statusError: '保存失败，请重试',
      statusLoading: '正在读取设置…',
      readOnly: '当前配置被更高层覆盖，此页无法写入',
      unavailable: '设置服务当前不可用，无法读取或写入',
    };

    const en = {
      summary: 'Plays a chime or a desktop notification when a task finishes',
      enabledLabel: 'Enable reminders',
      enabledHint: 'Remind when an agent finishes a task and turns idle',
      styleLabel: 'Reminder style',
      styleSound: 'Chime only',
      styleNotification: 'Notification only',
      styleBoth: 'Chime and notification',
      soundLabel: 'Chime',
      soundHint: 'macOS system sounds (/System/Library/Sounds)',
      volumeLabel: 'Volume',
      statusSaved: 'Saved',
      statusRejected: 'The write was rejected',
      statusError: 'Saving failed, please retry',
      statusLoading: 'Loading settings…',
      readOnly: 'A higher configuration layer overrides this entry; the page cannot write',
      unavailable: 'The settings service is unavailable; this page cannot read or write',
    };

    const STYLES = [
      { value: 'sound', labelKey: 'styleSound' },
      { value: 'notification', labelKey: 'styleNotification' },
      { value: 'both', labelKey: 'styleBoth' },
    ];

    /** Subscribe to one config form; tolerates a missing form handle. */
    function useFormSnapshot(form) {
      const [snapshot, setSnapshot] = React.useState(() => (form ? form.getSnapshot() : null));
      React.useEffect(() => {
        if (!form) return undefined;
        setSnapshot(form.getSnapshot());
        return form.subscribe(() => setSnapshot(form.getSnapshot()));
      }, [form]);
      return snapshot;
    }

    /** Host-style switch control: role="switch" with aria-checked. */
    function Switch({ checked, disabled, onChange }) {
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': checked ? 'true' : 'false',
        disabled,
        className: 'tch-switch' + (checked ? ' tch-switch-on' : ''),
        onClick: () => onChange(!checked),
      }, h('span', { className: 'tch-switch-knob' }));
    }

    function ConfigCard(props) {
      const { view, form, t } = props;
      const snapshot = useFormSnapshot(form);
      const [busy, setBusy] = React.useState(false);
      const [note, setNote] = React.useState(null);
      const noteTimer = React.useRef(null);

      React.useEffect(() => () => {
        if (noteTimer.current != null) clearTimeout(noteTimer.current);
      }, []);

      const showNote = (kind) => {
        setNote(kind);
        if (noteTimer.current != null) clearTimeout(noteTimer.current);
        noteTimer.current = setTimeout(() => setNote(null), 2500);
      };

      const write = (field, value) => {
        if (!form || busy) return;
        setBusy(true);
        form.set(field, value).then((accepted) => {
          setBusy(false);
          showNote(accepted ? 'saved' : 'rejected');
        }).catch(() => {
          setBusy(false);
          showNote('error');
        });
      };

      if (view === 'summary') {
        return h('span', { className: 'tch-summary' }, t('summary'));
      }

      const styles = [
        '.tch-card { display: flex; flex-direction: column; gap: 16px; max-width: 560px; font-size: 13px; line-height: 1.5; color: var(--dsw-alias-label-primary); }',
        '.tch-summary { color: var(--dsw-alias-label-primary); }',
        '.tch-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 16px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); }',
        '.tch-row-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }',
        '.tch-label { font-size: 13px; font-weight: 500; color: var(--dsw-alias-label-primary); }',
        '.tch-hint { font-size: 12px; color: var(--dsw-alias-label-tertiary); }',
        '.tch-switch { flex: none; position: relative; width: 40px; height: 24px; border-radius: 12px; border: none; padding: 0; background: var(--dsw-alias-border-l4); cursor: pointer; transition: background 0.15s ease; }',
        '.tch-switch-on { background: var(--dsw-alias-state-business-primary); }',
        '.tch-switch:disabled { cursor: default; opacity: 0.5; }',
        '.tch-switch-knob { position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 9px; background: #fff; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2); transition: left 0.15s ease; }',
        '.tch-switch-on .tch-switch-knob { left: 19px; }',
        '.tch-field { display: flex; flex-direction: column; gap: 6px; padding: 0 16px; }',
        '.tch-segmented { display: inline-flex; gap: 4px; padding: 3px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); }',
        '.tch-segment { flex: 1; border: none; border-radius: calc(var(--dsw-radius-md) - 3px); padding: 5px 12px; background: transparent; font: inherit; font-size: 13px; color: var(--dsw-alias-label-secondary, var(--dsw-alias-label-primary)); cursor: pointer; }',
        '.tch-segment-active { background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font-weight: 500; }',
        '.tch-segment:focus-visible { outline: none; border: 0.5px solid var(--dsw-alias-state-business-primary); }',
        '.tch-segment:disabled { cursor: default; opacity: 0.5; }',
        '.tch-select { width: 100%; height: 34px; padding: 0 12px; border: 0.5px solid var(--dsw-alias-border-l4); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-layer-3); font: inherit; font-size: 13px; color: var(--dsw-alias-label-primary); cursor: pointer; }',
        '.tch-select:focus-visible { outline: none; border-color: var(--dsw-alias-state-business-primary); }',
        '.tch-select:disabled { cursor: default; color: var(--dsw-alias-label-tertiary); }',
        '.tch-slider-row { display: flex; align-items: center; gap: 12px; }',
        '.tch-slider { flex: 1; height: 4px; accent-color: var(--dsw-alias-state-business-primary); cursor: pointer; }',
        '.tch-slider:disabled { cursor: default; opacity: 0.5; }',
        '.tch-slider-value { flex: none; min-width: 40px; text-align: end; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-secondary, var(--dsw-alias-label-primary)); }',
        '.tch-note { font-size: 12px; color: var(--dsw-alias-label-tertiary); }',
        '.tch-status { font-size: 12px; color: var(--dsw-alias-label-secondary, var(--dsw-alias-label-primary)); min-height: 16px; }',
        '.tch-status-error { color: var(--dsw-alias-state-danger-primary, var(--dsw-alias-label-primary)); }',
      ];

      const style = h('style', { key: 'task-chime-styles' }, styles.join('\n'));

      if (!form || !snapshot) {
        return h('section', { className: 'tch-card' }, style, h('p', { className: 'tch-note' }, t('unavailable')));
      }
      if (snapshot.status === 'loading') {
        return h('section', { className: 'tch-card' }, style, h('p', { className: 'tch-note' }, t('statusLoading')));
      }
      if (snapshot.status !== 'ready') {
        return h('section', { className: 'tch-card' }, style, h('p', { className: 'tch-note' }, t('unavailable')));
      }

      const value = snapshot.value || {};
      const enabled = value.enabled !== false;
      const styleValue = STYLES.some((item) => item.value === value.style) ? value.style : 'sound';
      const soundValue = typeof value.sound === 'string' && value.sound ? value.sound : 'Glass';
      const volume = typeof value.volume === 'number' ? value.volume : 0.8;
      const writable = snapshot.writable !== false;
      const lock = busy || !writable;

      const statusText = writable
        ? (note === 'saved' ? t('statusSaved') : note === 'rejected' ? t('statusRejected') : note === 'error' ? t('statusError') : '')
        : t('readOnly');

      const soundOptions = SOUNDS.includes(soundValue) ? SOUNDS : [soundValue, ...SOUNDS];

      const rows = [
        h('div', { className: 'tch-row', key: 'enabled' },
          h('div', { className: 'tch-row-text' },
            h('span', { className: 'tch-label' }, t('enabledLabel')),
            h('span', { className: 'tch-hint' }, t('enabledHint')),
          ),
          h(Switch, { checked: enabled, disabled: lock, onChange: (next) => write('enabled', next) }),
        ),
        h('div', { className: 'tch-field', key: 'style', role: 'radiogroup', 'aria-label': t('styleLabel') },
          h('span', { className: 'tch-label' }, t('styleLabel')),
          h('div', { className: 'tch-segmented' }, STYLES.map((item) =>
            h('button', {
              type: 'button',
              key: item.value,
              disabled: lock,
              className: 'tch-segment' + (styleValue === item.value ? ' tch-segment-active' : ''),
              onClick: () => write('style', item.value),
            }, t(item.labelKey)),
          )),
        ),
        h('div', { className: 'tch-field', key: 'sound' },
          h('label', { className: 'tch-label', htmlFor: 'task-chime-sound' }, t('soundLabel')),
          h('select', {
            id: 'task-chime-sound',
            className: 'tch-select',
            disabled: lock,
            value: soundValue,
            onChange: (event) => write('sound', event.target.value),
          }, soundOptions.map((name) => h('option', { key: name, value: name }, name))),
          h('span', { className: 'tch-hint' }, t('soundHint')),
        ),
        h('div', { className: 'tch-field', key: 'volume' },
          h('span', { className: 'tch-label' }, t('volumeLabel') + ' · ' + Math.round(volume * 100) + '%'),
          h('div', { className: 'tch-slider-row' },
            h('input', {
              type: 'range',
              className: 'tch-slider',
              min: 0,
              max: 1,
              step: 0.05,
              disabled: lock,
              value: volume,
              'aria-label': t('volumeLabel'),
              onChange: (event) => write('volume', Number(event.target.value)),
            }),
            h('span', { className: 'tch-slider-value' }, Math.round(volume * 100) + '%'),
          ),
        ),
        h('div', { className: 'tch-status' + (note === 'rejected' || note === 'error' ? ' tch-status-error' : ''), key: 'status' }, statusText),
      ];

      return h('section', { className: 'tch-card' }, style, ...rows);
    }

    return {
      inject: ['slots', 'locale', 'configForms'],
      apply(ctx) {
        const t = ctx.locale.bind(NS);
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'task-chime: dictionaries');
        ctx.effect(
          () => ctx.configForms.whileServed([SETTINGS_NS], () => ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
            name: 'plugins.row.config',
            key: ROW_KEY,
            id: 'task-chime-config',
            locale: NS,
            inject: () => ({ t }),
          }, ConfigCard))),
          'task-chime: configuration page',
        );
      },
    };
  },
});
