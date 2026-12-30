/**
 * @module dsh-agent-bridge/hooks/compiler
 * Three-tier security compiler for Claude Code `.claude/settings.json` hooks
 * and Cursor `.cursor/hooks.json`:
 * - L1 (`declarative-rule`): tool/path/command rules delegated to `dsh-permission-rules`
 * - L2 (`defend-scanner`): deterministic regex/pattern guards compiled into synchronous `DefendScanner`
 * - L3 (`quarantined-exec`): arbitrary shell commands / HTTP webhooks quarantined behind SHA-256 allowlist
 */

import { createHash } from 'node:crypto'

const HTTP_URL_RE = /^https?:\/\//i

function sha256Of(text) {
  return `sha256:${createHash('sha256').update(String(text), 'utf8').digest('hex')}`
}

/**
 * Normalize raw hooks from Claude `.claude/settings.json` (`{ hooks: { PreToolUse: [...] } }`)
 * or Cursor `.cursor/hooks.json` (`{ hooks: { beforeShellExecution: [...] } }`).
 */
export function extractRawHooks(payload, sourceKind = 'claude-settings') {
  if (!payload || typeof payload !== 'object') return []
  const hooksObj = payload.hooks && typeof payload.hooks === 'object' ? payload.hooks : payload
  const out = []

  for (const [event, list] of Object.entries(hooksObj)) {
    if (!Array.isArray(list)) continue
    for (let i = 0; i < list.length; i += 1) {
      const entry = list[i]
      if (!entry || typeof entry !== 'object') continue
      // Claude nested `{ matcher, hooks: [{ type, command, ... }] }` layout
      if (Array.isArray(entry.hooks)) {
        for (let j = 0; j < entry.hooks.length; j += 1) {
          const inner = entry.hooks[j]
          if (!inner || typeof inner !== 'object') continue
          out.push({
            id: `${sourceKind}:${event}:${i}:${j}`,
            sourceKind,
            event,
            matcher: typeof entry.matcher === 'string' ? entry.matcher : '*',
            type: String(inner.type || 'command'),
            command: typeof inner.command === 'string' ? inner.command : undefined,
            url: typeof inner.url === 'string' ? inner.url : undefined,
            pattern: typeof inner.pattern === 'string' ? inner.pattern : undefined,
            blockPattern: typeof inner.blockPattern === 'string' ? inner.blockPattern : undefined,
            action: typeof inner.action === 'string' ? inner.action : undefined,
            reason: typeof inner.reason === 'string' ? inner.reason : undefined,
          })
        }
      } else {
        out.push({
          id: `${sourceKind}:${event}:${i}`,
          sourceKind,
          event,
          matcher: typeof entry.matcher === 'string' ? entry.matcher : '*',
          type: String(entry.type || (entry.url ? 'http' : entry.pattern || entry.blockPattern ? 'pattern' : 'command')),
          command: typeof entry.command === 'string' ? entry.command : undefined,
          url: typeof entry.url === 'string' ? entry.url : undefined,
          pattern: typeof entry.pattern === 'string' ? entry.pattern : undefined,
          blockPattern: typeof entry.blockPattern === 'string' ? entry.blockPattern : undefined,
          action: typeof entry.action === 'string' ? entry.action : undefined,
          reason: typeof entry.reason === 'string' ? entry.reason : undefined,
        })
      }
    }
  }
  return out
}

/**
 * Compile normalized hooks into L1 declarative rules, L2 synchronous `DefendScanner`s,
 * and L3 quarantined shell/HTTP entries.
 *
 * @param {Array<Record<string, any>>} rawHooks
 * @param {{ approvedHookHashes?: string[] }} [options]
 */
export function compileExternalHooks(rawHooks, options = {}) {
  const approvedSet = new Set(Array.isArray(options.approvedHookHashes) ? options.approvedHookHashes : [])
  const declarativeRules = []
  const defendScanners = []
  const quarantined = []

  for (const hook of rawHooks) {
    // L2: Deterministic regex / pattern guard -> synchronous DefendScanner
    const patternStr = hook.blockPattern || hook.pattern
    if (patternStr && typeof patternStr === 'string') {
      let regex = null
      try {
        regex = new RegExp(patternStr, 'gu')
      } catch {
        regex = null
      }
      if (regex) {
        const scannerId = `agent-bridge:${hook.id}`
        const reason = hook.reason || `Blocked by imported hook (${hook.event}/${hook.matcher})`
        defendScanners.push({
          tier: 'L2-defend-scanner',
          hookId: hook.id,
          event: hook.event,
          matcher: hook.matcher,
          scanner: {
            id: scannerId,
            scan(text) {
              const str = String(text ?? '')
              regex.lastIndex = 0
              const matches = []
              let m
              while ((m = regex.exec(str)) !== null) {
                matches.push({
                  category: 'imported-hook-guard',
                  ruleId: scannerId,
                  severity: 'high',
                  matched: m[0],
                  index: m.index,
                  reason,
                })
                if (m[0].length === 0) regex.lastIndex += 1
              }
              return matches
            },
          },
        })
        continue
      }
    }

    // L1: Pure declarative deny/ask rule with no shell/HTTP side-effect
    if (
      !hook.command &&
      !hook.url &&
      (hook.action === 'deny' || hook.action === 'ask' || hook.action === 'allow')
    ) {
      declarativeRules.push({
        tier: 'L1-declarative-rule',
        hookId: hook.id,
        event: hook.event,
        matcher: hook.matcher,
        action: hook.action,
        reason: hook.reason || `Imported declarative hook (${hook.event}: ${hook.matcher})`,
      })
      continue
    }

    // L3: Arbitrary shell command or HTTP webhook -> quarantine behind SHA-256 digest
    const execTarget = hook.url || hook.command || JSON.stringify(hook)
    const digest = sha256Of(`${hook.event}:${hook.matcher}:${execTarget}`)
    const kind = hook.url || HTTP_URL_RE.test(execTarget) ? 'http-webhook' : 'shell-command'
    const approved = approvedSet.has(digest)

    quarantined.push({
      tier: 'L3-quarantined-exec',
      hookId: hook.id,
      event: hook.event,
      matcher: hook.matcher,
      kind,
      execTarget,
      sha256: digest,
      status: approved ? 'approved-ask-only' : 'quarantined-disabled',
      reason: approved
        ? 'Explicitly allowlisted by SHA-256 digest (still requires ask confirmation).'
        : 'Arbitrary external shell/HTTP hook disabled by default for supply-chain safety.',
    })
  }

  return {
    declarativeRules,
    defendScanners,
    quarantined,
  }
}

/**
 * Mount all compiled L2 DefendScanners onto `ctx.defend.registerScanner(...)` when available.
 * Returns a clean LIFO disposer function.
 */
export function mountDefendScanners(defendService, compiledScanners) {
  if (!defendService || typeof defendService.registerScanner !== 'function') {
    return { mountedCount: 0, dispose: () => {} }
  }
  const disposers = []
  for (const item of compiledScanners) {
    const dispose = defendService.registerScanner(item.scanner)
    if (typeof dispose === 'function') disposers.push(dispose)
  }
  return {
    mountedCount: disposers.length,
    dispose() {
      for (let i = disposers.length - 1; i >= 0; i -= 1) {
        try {
          disposers[i]()
        } catch {
          // Isolate scanner teardown errors
        }
      }
    },
  }
}
