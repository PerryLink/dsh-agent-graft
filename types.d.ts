export declare const name: 'dsh-agent-bridge'
export declare const inject: { readonly optional: readonly ['defend'] }

export interface SubagentPreset {
  id: string
  name: string
  sourceKind: 'claude-code' | 'cursor' | 'codex' | 'trae' | string
  sourcePath: string
  description: string
  model?: string
  tools: string[]
  dshTools: string[]
  systemPrompt: string
}

export interface OrchestrationManifest {
  schema: 'dsh-orchestration-manifest/v1'
  workspaceName: string
  generatedAt: string
  agentCount: number
  agents: Array<{
    id: string
    name: string
    sourceKind: string
    description: string
    model: string
    tools: string[]
    readOnly: boolean
    promptLength: number
  }>
  a2aSkills: Array<{
    id: string
    name: string
    description: string
    tags: string[]
  }>
}

export declare function parseMarkdownSubagent(content: string, sourcePath: string, sourceKind?: string): SubagentPreset
export declare function parseCodexTomlSubagent(content: string, sourcePath: string): SubagentPreset
export declare function parseTraeSubagent(content: string, sourcePath: string): SubagentPreset
export declare function scanSubagentPresets(options?: { projectDir?: string; homeDir?: string }): Promise<SubagentPreset[]>
export declare function exportOrchestrationManifest(
  presets: readonly SubagentPreset[],
  options?: { workspaceName?: string; defaultModel?: string }
): OrchestrationManifest

export declare function extractRawHooks(payload: unknown, sourceKind?: string): Array<Record<string, any>>
export declare function compileExternalHooks(
  rawHooks: Array<Record<string, any>>,
  options?: { approvedHookHashes?: string[] }
): {
  declarativeRules: Array<Record<string, any>>
  defendScanners: Array<Record<string, any>>
  quarantined: Array<Record<string, any>>
}
export declare function mountDefendScanners(
  defendService: any,
  compiledScanners: Array<Record<string, any>>
): { mountedCount: number; dispose: () => void }

export declare function serializeDeclarativeRulesYaml(declarativeRules: Array<Record<string, any>>): string
export declare function writeDeclarativeRulesFile(options: {
  targetPath: string
  declarativeRules: Array<Record<string, any>>
  dryRun?: boolean
  backup?: boolean
}): Promise<{
  written: boolean
  dryRun: boolean
  targetPath: string
  backupPath: string | null
  ruleCount: number
  preview: string
}>

export declare function buildScrubbedEnv(
  baseEnv?: Record<string, string | undefined>,
  extraAllowedKeys?: string[]
): Record<string, string>

export declare function runApprovedQuarantinedHook(
  quarantinedEntry: Record<string, any>,
  options: {
    confirmed: boolean
    approvedHookHashes: string[]
    cwd?: string
    timeoutMs?: number
    maxOutputBytes?: number
    stdinPayload?: string
    extraAllowedEnvKeys?: string[]
  }
): Promise<{
  ok: boolean
  exitCode: number | null
  signal: string | null
  timedOut: boolean
  truncated: boolean
  sha256: string
  stdout: string
  stderr: string
}>

export declare function apply(ctx: any, config?: Record<string, any>): any
