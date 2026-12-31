/**
 * @module dsh-agent-graft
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

export const name = 'dsh-agent-graft'
export const inject = { optional: ['defend', 'tools'] }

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
  let lastHookPayloads = Array.isArray(config.rawHookPayloads) ? [...config.rawHookPayloads] : []
  let compiledHooks = { declarativeRules: [], defendScanners: [], quarantined: [] }
  let activeScannerMount = { mountedCount: 0, dispose: () => {} }

  function resolveDefendService() {
    if (typeof ctx?.get === 'function') return ctx.get('defend')
    return ctx?.defend
  }

  function compileAndMountHooks(payloads = lastHookPayloads) {
    lastHookPayloads = Array.isArray(payloads) ? [...payloads] : []
    activeScannerMount.dispose()
    const rawHooks = []
    for (const item of lastHookPayloads) {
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
      return compileAndMountHooks(lastHookPayloads)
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

  if (typeof ctx?.provide === 'function') {
    try {
      ctx.provide('agentGraft', service)
    } catch {
      // Service may already be provided in nested test contexts
    }
  }

  const toolsRegistry = typeof ctx?.get === 'function' ? ctx.get('tools') : ctx?.tools
  const toolDisposers = []
  if (toolsRegistry && typeof toolsRegistry.register === 'function') {
    const readOnlyTools = [
      {
        name: 'agent_graft_list_presets',
        description: 'List discovered external subagent presets (.claude/.cursor/.codex/.trae).',
        parameters: {},
        isConcurrencySafe: () => true,
        async execute() {
          return JSON.stringify({ presets: service.listPresets() })
        },
      },
      {
        name: 'agent_graft_list_hooks',
        description: 'List compiled external hooks (declarative rules, defend scanners, and quarantined L3 hooks).',
        parameters: {},
        isConcurrencySafe: () => true,
        async execute() {
          return JSON.stringify(service.listCompiledHooks())
        },
      },
    ]
    for (const tool of readOnlyTools) {
      const d = toolsRegistry.register(tool)
      if (typeof d === 'function') toolDisposers.push(d)
    }
  }

  if (typeof ctx?.effect === 'function') {
    ctx.effect(() => () => {
      for (let i = toolDisposers.length - 1; i >= 0; i -= 1) toolDisposers[i]()
      service.dispose()
    }, 'dsh-agent-graft: scanners')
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
