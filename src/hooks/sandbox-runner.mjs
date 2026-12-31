/**
 * @module dsh-agent-graft/hooks/sandbox-runner
 * Controlled sandbox executor for explicitly SHA-256-approved L3 quarantined hooks.
 * Enforces:
 * 1. Explicit user confirmation (`confirmed: true`) + SHA-256 allowlist membership
 * 2. TOCTOU re-hashing right before execution
 * 3. Scrubbed environment variables (strips tokens, API keys, secrets, cloud creds)
 * 4. Hard timeout + bounded stdout/stderr capture
 */

import { createHash } from 'node:crypto'
import { spawn } from 'node:child_process'

const SENSITIVE_ENV_RE =
  /(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|AUTH|COOKIE|PRIVATE|BEARER|SESSION|API_|AWS_|AZURE_|GCP_|GOOGLE_|OPENAI_|ANTHROPIC_|DEEPSEEK_|GITHUB_|GITLAB_|NPM_)/i

const BASE_SAFE_ENV_KEYS = new Set([
  'PATH',
  'Path',
  'PATHEXT',
  'SYSTEMROOT',
  'SystemRoot',
  'COMSPEC',
  'ComSpec',
  'TEMP',
  'TMP',
  'HOME',
  'USERPROFILE',
  'LANG',
  'LC_ALL',
  'NODE_ENV',
])

function sha256Of(text) {
  return `sha256:${createHash('sha256').update(String(text), 'utf8').digest('hex')}`
}

/**
 * Produces a scrubbed environment object stripping all secret/token/cloud-credential keys.
 * @param {Record<string, string | undefined>} [baseEnv]
 * @param {string[]} [extraAllowedKeys]
 * @returns {Record<string, string>}
 */
export function buildScrubbedEnv(baseEnv = process.env, extraAllowedKeys = []) {
  const extra = new Set(extraAllowedKeys)
  const out = {}
  for (const [k, v] of Object.entries(baseEnv || {})) {
    if (typeof v !== 'string') continue
    if (SENSITIVE_ENV_RE.test(k)) continue
    if (BASE_SAFE_ENV_KEYS.has(k) || extra.has(k)) {
      out[k] = v
    }
  }
  out.DSH_HOOK_SANDBOX = '1'
  return out
}

/**
 * Executes an explicitly approved L3 quarantined shell hook in a scrubbed-env, timeout-bounded child process.
 *
 * @param {{
 *   tier: string,
 *   hookId: string,
 *   event: string,
 *   matcher: string,
 *   kind: string,
 *   execTarget: string,
 *   sha256: string,
 *   status: string,
 * }} quarantinedEntry
 * @param {{
 *   confirmed: boolean,
 *   approvedHookHashes: string[],
 *   cwd?: string,
 *   timeoutMs?: number,
 *   maxOutputBytes?: number,
 *   stdinPayload?: string,
 *   extraAllowedEnvKeys?: string[],
 * }} options
 */
export async function runApprovedQuarantinedHook(quarantinedEntry, options) {
  if (!quarantinedEntry || quarantinedEntry.tier !== 'L3-quarantined-exec') {
    throw new Error('Sandbox runner only accepts L3 quarantined hook entries')
  }
  if (quarantinedEntry.kind !== 'shell-command') {
    throw new Error(`Unsupported L3 hook kind "${quarantinedEntry.kind}" (only shell-command is executable)`)
  }
  if (options?.confirmed !== true) {
    throw new Error('Execution denied: explicit user confirmation (confirmed: true) is required for L3 hooks')
  }
  const approvedSet = new Set(Array.isArray(options.approvedHookHashes) ? options.approvedHookHashes : [])
  const recomputed = sha256Of(`${quarantinedEntry.event}:${quarantinedEntry.matcher}:${quarantinedEntry.execTarget}`)
  if (recomputed !== quarantinedEntry.sha256 || !approvedSet.has(recomputed)) {
    throw new Error(`Execution denied: SHA-256 digest mismatch or unapproved hook (${recomputed})`)
  }

  const timeoutMs = Math.min(30_000, Math.max(100, Number(options.timeoutMs) || 5000))
  const maxOutputBytes = Math.min(256 * 1024, Math.max(512, Number(options.maxOutputBytes) || 16 * 1024))
  const env = buildScrubbedEnv(process.env, options.extraAllowedEnvKeys || [])

  return new Promise((resolve) => {
    const child = spawn(quarantinedEntry.execTarget, {
      shell: true,
      cwd: options.cwd || process.cwd(),
      env,
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    let stdout = ''
    let stderr = ''
    let truncated = false
    let timedOut = false

    const appendBounded = (current, chunk) => {
      const text = chunk.toString('utf8')
      const currentBytes = Buffer.byteLength(current, 'utf8')
      const chunkBytes = Buffer.byteLength(text, 'utf8')
      if (currentBytes + chunkBytes <= maxOutputBytes) {
        return current + text
      }
      truncated = true
      const remaining = Math.max(0, maxOutputBytes - currentBytes)
      if (remaining === 0) return current
      return current + Buffer.from(text, 'utf8').subarray(0, remaining).toString('utf8')
    }

    child.stdout?.on('data', (c) => {
      stdout = appendBounded(stdout, c)
    })
    child.stderr?.on('data', (c) => {
      stderr = appendBounded(stderr, c)
    })

    const killTree = () => {
      if (process.platform === 'win32' && typeof child.pid === 'number') {
        try {
          const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
            windowsHide: true,
            stdio: 'ignore',
          })
          killer.on('error', () => {
            try { child.kill('SIGKILL') } catch { /* ignore */ }
          })
          return
        } catch {
          // fallback below
        }
      }
      try {
        child.kill('SIGTERM')
        setTimeout(() => {
          try { child.kill('SIGKILL') } catch { /* ignore */ }
        }, 250).unref?.()
      } catch {
        // ignore
      }
    }

    const timer = setTimeout(() => {
      timedOut = true
      killTree()
    }, timeoutMs)

    child.on('close', (code, signal) => {
      clearTimeout(timer)
      resolve({
        ok: !timedOut && code === 0,
        exitCode: code,
        signal,
        timedOut,
        truncated,
        sha256: recomputed,
        stdout,
        stderr,
      })
    })

    child.on('error', (err) => {
      clearTimeout(timer)
      resolve({
        ok: false,
        exitCode: -1,
        signal: null,
        timedOut,
        truncated,
        sha256: recomputed,
        stdout,
        stderr: `${stderr}\n${err.message}`.trim(),
      })
    })

    if (options.stdinPayload && child.stdin) {
      child.stdin.write(String(options.stdinPayload))
    }
    child.stdin?.end()
  })
}
