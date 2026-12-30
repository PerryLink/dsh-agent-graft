/**
 * @module dsh-agent-bridge
 * Cordis plugin entry point bridging external Subagents (.claude/.cursor/.codex/.trae)
 * and PreToolUse/PostToolUse Hooks onto DSH subagent presets, dsh-permission-rules, and ctx.defend.
 */

import {
  parseMarkdownSubagent,
  parseCodexTomlSubagent,
  parseTraeSubagent,
  scanSubagentPresets,
} from './agents/parser.mjs'
import { exportOrchestrationManifest } from './agents/orchestrator.mjs'
import {
  extractRawHooks,
  compileExternalHooks,
  mountDefendScanners,
} from './hooks/compiler.mjs'
import {
  serializeDeclarativeRulesYaml,
  writeDeclarativeRulesFile,
} from './hooks/rules-writer.mjs'
import {
  buildScrubbedEnv,
  runApprovedQuarantinedHook,
} from './hooks/sandbox-runner.mjs'

export const name = 'dsh-agent-bridge'
export const inject = { optional: ['defend'] }

/**
 * Cordis plugin entry point.
 * @param {any} ctx
 * @param {{
 *   projectDir?: string,
 *   homeDir?: string,
 *   rawHookPayloads?: Array<{ sourceKind?: string, payload: unknown }>,
 *   approvedHookHashes?: string[],
 *   autoRegisterDefendScanners?: boolean,
 * }} [config]
 */
export function apply(ctx, config = {}) {
  const approvedHashes = new Set(Array.isArray(config.approvedHookHashes) ? config.approvedHookHashes : [])
  let presets = []
  let compiledHooks = { declarativeRules: [], defendScanners: [], quarantined: [] }
  let activeScannerMount = { mountedCount: 0, dispose: () => {} }

  function resolveDefendService() {
    if (typeof ctx?.get === 'function') return ctx.get('defend')
    return ctx?.defend
  }

  function compileAndMountHooks(payloads = config.rawHookPayloads ?? []) {
    activeScannerMount.dispose()
    const rawHooks = []
    for (const item of payloads) {
      rawHooks.push(...extractRawHooks(item.payload, item.sourceKind || 'claude-settings'))
    }
    compiledHooks = compileExternalHooks(rawHooks, {
      approvedHookHashes: [...approvedHashes],
    })
    if (config.autoRegisterDefendScanners !== false) {
      activeScannerMount = mountDefendScanners(resolveDefendService(), compiledHooks.defendScanners)
    } else {
      activeScannerMount = { mountedCount: 0, dispose: () => {} }
    }
    return compiledHooks
  }

  if (Array.isArray(config.rawHookPayloads) && config.rawHookPayloads.length > 0) {
    compileAndMountHooks(config.rawHookPayloads)
  }

  const service = {
    async refreshPresets(opts = {}) {
      presets = await scanSubagentPresets({
        projectDir: opts.projectDir ?? config.projectDir,
        homeDir: opts.homeDir ?? config.homeDir,
      })
      return presets
    },
    listPresets() {
      return [...presets]
    },
    getPreset(presetName) {
      return presets.find((p) => p.name === presetName || p.id === presetName) ?? null
    },
    exportOrchestrationManifest(opts = {}) {
      return exportOrchestrationManifest(presets, opts)
    },
    compileHooks(payloads) {
      return compileAndMountHooks(payloads)
    },
    listCompiledHooks() {
      return compiledHooks
    },
    listQuarantinedHooks() {
      return [...compiledHooks.quarantined]
    },
    approveHookHash(sha256) {
      approvedHashes.add(String(sha256))
      return compileAndMountHooks(config.rawHookPayloads ?? [])
    },
    writeDeclarativeRules(opts) {
      return writeDeclarativeRulesFile({
        targetPath: opts.targetPath,
        declarativeRules: opts.declarativeRules ?? compiledHooks.declarativeRules,
        dryRun: opts.dryRun,
        backup: opts.backup,
      })
    },
    runQuarantinedHook(hookIdOrSha, opts = {}) {
      const entry = compiledHooks.quarantined.find(
        (q) => q.hookId === hookIdOrSha || q.sha256 === hookIdOrSha
      )
      if (!entry) {
        throw new Error(`Quarantined hook not found: ${hookIdOrSha}`)
      }
      return runApprovedQuarantinedHook(entry, {
        ...opts,
        approvedHookHashes: [...approvedHashes],
      })
    },
    get mountedScannerCount() {
      return activeScannerMount.mountedCount
    },
    dispose() {
      activeScannerMount.dispose()
    },
  }

  if (typeof ctx?.effect === 'function') {
    ctx.effect(() => () => service.dispose(), 'dsh-agent-bridge: scanners')
  }

  return service
}

export {
  parseMarkdownSubagent,
  parseCodexTomlSubagent,
  parseTraeSubagent,
  scanSubagentPresets,
  exportOrchestrationManifest,
  extractRawHooks,
  compileExternalHooks,
  mountDefendScanners,
  serializeDeclarativeRulesYaml,
  writeDeclarativeRulesFile,
  buildScrubbedEnv,
  runApprovedQuarantinedHook,
}
