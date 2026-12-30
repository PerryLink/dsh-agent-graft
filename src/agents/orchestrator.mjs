/**
 * @module dsh-agent-bridge/agents/orchestrator
 * Exports scanned external Subagent presets (.claude/.cursor/.codex/.trae) into a unified
 * DSH multi-agent orchestration manifest and A2A v1.0.1 skill descriptors (for dsh-acp-a2a).
 */

/**
 * Exports a deterministic DSH multi-agent orchestration manifest + A2A skills projection.
 * @param {Array<{
 *   id: string,
 *   name: string,
 *   sourceKind?: string,
 *   description?: string,
 *   model?: string,
 *   dshTools?: string[],
 *   tools?: string[],
 *   systemPrompt?: string,
 * }>} presets
 * @param {{ workspaceName?: string, defaultModel?: string }} [options]
 */
export function exportOrchestrationManifest(presets, options = {}) {
  const list = Array.isArray(presets) ? presets : []
  const agents = list.map((p) => {
    const tools = Array.isArray(p.dshTools) ? [...p.dshTools] : Array.isArray(p.tools) ? [...p.tools] : []
    return {
      id: p.id || `subagent:${p.name}`,
      name: p.name,
      sourceKind: p.sourceKind || 'unknown',
      description: p.description || `Imported subagent "${p.name}"`,
      model: p.model || options.defaultModel || 'inherit',
      tools,
      readOnly: !tools.some((t) => /write|edit|exec|bash|shell|delete/i.test(t)),
      promptLength: typeof p.systemPrompt === 'string' ? p.systemPrompt.length : 0,
    }
  })

  const a2aSkills = agents.map((a) => ({
    id: a.id,
    name: a.name,
    description: a.description,
    tags: ['subagent', a.sourceKind, ...(a.readOnly ? ['read-only'] : ['read-write'])],
  }))

  return {
    schema: 'dsh-orchestration-manifest/v1',
    workspaceName: options.workspaceName || 'default',
    generatedAt: new Date().toISOString(),
    agentCount: agents.length,
    agents,
    a2aSkills,
  }
}
