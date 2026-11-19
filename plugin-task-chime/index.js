/**
 * @local/task-chime — plays a short system notification sound and/or shows a
 * desktop notification whenever an agent finishes a task and the Harness
 * returns to idle.
 *
 * Trigger: the scoped `agent/status` event. A reminder is armed only for the
 * `running` -> `idle` transition of an agent this plugin saw running, so
 * agent creation, disposal, and already-idle agents never fire. Finishes that
 * land within `coalesceMs` of each other (for example a subagent tree
 * settling at once) collapse into a single reminder, and `minGapMs` floors
 * the interval between consecutive reminders.
 *
 * Reminder styles (`style`): `sound` plays the configured system chime,
 * `notification` shows a desktop notification that carries the chime, and
 * `both` plays the chime and shows a silent banner. `enabled` turns the
 * whole plugin off without unmounting it.
 *
 * Settings: the fields rendered on the plugin's configuration page
 * (`enabled`, `style`, `sound`, `volume`) are `.volatile()`, so a change from
 * the Plugins page applies in place without restarting the plugin; values are
 * read at reminder time. The page policy is registered through an optional
 * `settings` child so the plugin also runs without the Settings service.
 *
 * Playback: macOS `afplay` with a system sound from /System/Library/Sounds,
 * Windows `Media.SoundPlayer`, Linux `paplay`/`pw-play`/`aplay` best effort.
 * Desktop notifications use macOS `osascript` (Notification Center). Playback
 * problems are reported once via console.warn and never interrupt the
 * Harness or a running turn.
 * @module @local/task-chime
 */

import { spawn } from 'node:child_process'
import { accessSync, constants } from 'node:fs'
import z from '@deepseek-ai/schemastery'

const LOG_PREFIX = '@local/task-chime'

/** macOS system sound directory; sound names are plain file stems. */
const MAC_SOUND_DIR = '/System/Library/Sounds'

/** Sound names must stay single path stems: no slashes, dots, or traversal. */
const SOUND_NAME_PATTERN = /^[A-Za-z0-9 _-]+$/

/** Reminder styles the plugin implements. */
const STYLES = ['sound', 'notification', 'both']

export const Config = z.object({
  enabled: z.boolean().default(true).volatile().description('Master switch; off stops every reminder.'),
  style: z.union(['sound', 'notification', 'both']).default('sound').volatile().description('How a finished task reminds: chime only, desktop notification only, or both.'),
  sound: z.string().default('Glass').volatile().description('macOS system sound name in /System/Library/Sounds, e.g. Glass, Ping, Hero, Submarine.'),
  volume: z.number().min(0).max(1).default(0.8).volatile().description('Chime playback volume from 0 (silent) to 1 (system default).'),
  title: z.string().default('DeepSeek Harness').description('Desktop notification title; YAML-only.'),
  message: z.string().default('任务完成 · Task completed').description('Desktop notification body; YAML-only.'),
  coalesceMs: z.number().min(0).max(10000).default(800).description('Window that collapses simultaneous finishes into one reminder.'),
  minGapMs: z.number().min(0).max(60000).default(2000).description('Minimum interval between two reminders.'),
})

/** Quote one string for safe inclusion in an AppleScript program. */
function appleScriptString(value) {
  return `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

/** Resolve the chime player command for the platform, or null when unavailable. */
function resolveChimePlayer(sound, volume) {
  const safeName = SOUND_NAME_PATTERN.test(sound) ? sound : 'Glass'
  if (process.platform === 'darwin') {
    let file = null
    for (const name of [safeName, 'Glass']) {
      const candidate = `${MAC_SOUND_DIR}/${name}.aiff`
      try {
        accessSync(candidate, constants.R_OK)
        file = candidate
        break
      } catch {}
    }
    if (!file) return null
    return { command: '/usr/bin/afplay', args: ['-v', String(volume), file] }
  }
  if (process.platform === 'win32') {
    const file = 'C:\\Windows\\Media\\notify.wav'
    const script = `(New-Object Media.SoundPlayer '${file}').PlaySync()`
    return { command: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-Command', script] }
  }
  if (process.platform === 'linux') {
    const candidates = [
      { command: 'paplay', file: '/usr/share/sounds/freedesktop/stereo/complete.oga' },
      { command: 'pw-play', file: '/usr/share/sounds/freedesktop/stereo/complete.oga' },
      { command: 'aplay', file: '/usr/share/sounds/alsa/Front_Center.wav' },
    ]
    for (const { command, file } of candidates) {
      try {
        accessSync(file, constants.R_OK)
        return { command, args: [file] }
      } catch {}
    }
  }
  return null
}

export function apply(ctx, config) {
  /** Agents observed running; only these may remind on returning to idle. */
  const wasRunning = new WeakSet()
  /** Pending coalescing timer; null when no reminder is armed. */
  let pendingTimer = null
  /** Timestamp of the last reminder actually fired. */
  let lastFiredAt = 0
  /** Ensures playback problems are reported once, not per turn. */
  let warned = false

  const warnOnce = (message) => {
    if (warned) return
    warned = true
    console.warn(`${LOG_PREFIX}: ${message}; further playback problems stay silent.`)
  }

  /** Fire one detached process; failures warn once. */
  const runDetached = (command, args) => {
    try {
      const child = spawn(command, args, { stdio: 'ignore' })
      child.on('error', (error) => warnOnce(`cannot start ${command}: ${error?.message ?? error}`))
      child.on('exit', (code) => {
        if (code) warnOnce(`${command} exited with code ${code}`)
      })
      child.unref?.()
    } catch (error) {
      warnOnce(`cannot start ${command}: ${error?.message ?? error}`)
    }
  }

  const playChime = (sound, volume) => {
    const player = resolveChimePlayer(sound, volume)
    if (!player) {
      warnOnce(`no playable notification sound for ${process.platform} (sound: ${sound})`)
      return
    }
    runDetached(player.command, player.args)
  }

  const showNotification = (sound, withSound) => {
    if (process.platform !== 'darwin') {
      warnOnce(`desktop notifications are only implemented on macOS (style requested on ${process.platform})`)
      return
    }
    let script = `display notification ${appleScriptString(config.message)} with title ${appleScriptString(config.title)}`
    if (withSound && SOUND_NAME_PATTERN.test(sound)) script += ` sound name ${appleScriptString(sound)}`
    runDetached('/usr/bin/osascript', ['-e', script])
  }

  /** Fire one reminder from the current volatile configuration values. */
  const fireReminder = () => {
    pendingTimer = null
    const now = Date.now()
    if (now - lastFiredAt < config.minGapMs) return
    lastFiredAt = now
    if (!config.enabled.get()) return
    const style = STYLES.includes(config.style.get()) ? config.style.get() : 'sound'
    const sound = config.sound.get()
    const volume = config.volume.get()
    if (style === 'sound' || style === 'both') playChime(sound, volume)
    if (style === 'notification' || style === 'both') showNotification(sound, style === 'notification')
  }

  /** Arm one reminder; further finishes inside the window join the same one. */
  const armReminder = () => {
    if (pendingTimer != null) return
    pendingTimer = setTimeout(fireReminder, Math.max(0, config.coalesceMs))
  }

  const disposeListener = ctx.on('agent/status', ({ agent, status }) => {
    if (status === 'running') {
      wasRunning.add(agent)
      return
    }
    if (status === 'idle' && wasRunning.delete(agent)) armReminder()
  })

  // The plugin ships its own configuration page on the Plugins page, so it
  // opts out of automatic schema-generated pages while staying active in
  // profiles without the Settings service.
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })

  return () => {
    disposeListener()
    if (pendingTimer != null) {
      clearTimeout(pendingTimer)
      pendingTimer = null
    }
  }
}
