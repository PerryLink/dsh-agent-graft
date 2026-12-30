import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  apply,
  buildScrubbedEnv,
  exportOrchestrationManifest,
  serializeDeclarativeRulesYaml,
  writeDeclarativeRulesFile,
  runApprovedQuarantinedHook,
} from '../src/index.mjs'

test('L1 rules writer preserves deny > ask > allow order, supports dry-run, backup, and idempotent managed block', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-ab-rules-'))
  try {
    const rulesPath = join(dir, '.dsh', 'rules.yaml')
    const rules = [
      { hookId: 'h-allow', event: 'PreToolUse', matcher: 'Read', action: 'allow', reason: 'allow reads' },
      { hookId: 'h-deny', event: 'PreToolUse', matcher: 'Bash(rm -rf *)', action: 'deny', reason: 'block destructive rm' },
      { hookId: 'h-ask', event: 'PreToolUse', matcher: 'Write', action: 'ask', reason: 'confirm writes' },
    ]

    const yaml = serializeDeclarativeRulesYaml(rules)
    assert.ok(yaml.indexOf('action: deny') < yaml.indexOf('action: ask'))
    assert.ok(yaml.indexOf('action: ask') < yaml.indexOf('action: allow'))

    // Dry-run does not create file
    const dry = await writeDeclarativeRulesFile({ targetPath: rulesPath, declarativeRules: rules, dryRun: true })
    assert.equal(dry.written, false)
    assert.equal(dry.ruleCount, 3)

    // Real write creates file
    const first = await writeDeclarativeRulesFile({ targetPath: rulesPath, declarativeRules: rules, dryRun: false })
    assert.equal(first.written, true)
    assert.equal(first.backupPath, null)

    // Prepend existing user rule and re-write -> backup created & user rule preserved
    const current = await readFile(rulesPath, 'utf8')
    await writeFile(rulesPath, `# User custom rule\n${current}`, 'utf8')
    const second = await writeDeclarativeRulesFile({
      targetPath: rulesPath,
      declarativeRules: rules.slice(1),
      dryRun: false,
      backup: true,
    })
    assert.equal(second.written, true)
    assert.ok(second.backupPath?.endsWith('.bak'))
    const updated = await readFile(rulesPath, 'utf8')
    assert.match(updated, /# User custom rule/)
    assert.equal(updated.split('# >>> dsh-agent-bridge:L1:start >>>').length, 2)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

test('L3 sandbox runner scrubs secrets, blocks unapproved/unconfirmed hooks, and runs approved shell hook cleanly', async () => {
  const scrubbed = buildScrubbedEnv({
    PATH: process.env.PATH,
    OPENAI_API_KEY: 'sk-should-be-stripped',
    DEEPSEEK_TOKEN: 'ds-should-be-stripped',
    CUSTOM_SAFE_FLAG: 'yes',
  }, ['CUSTOM_SAFE_FLAG'])
  assert.equal(scrubbed.OPENAI_API_KEY, undefined)
  assert.equal(scrubbed.DEEPSEEK_TOKEN, undefined)
  assert.equal(scrubbed.CUSTOM_SAFE_FLAG, 'yes')
  assert.equal(scrubbed.DSH_HOOK_SANDBOX, '1')

  const service = apply(null, {
    rawHookPayloads: [
      {
        sourceKind: 'claude-settings',
        payload: {
          hooks: {
            PostToolUse: [
              {
                matcher: 'Write',
                hooks: [{ type: 'command', command: 'node -e "console.log(process.env.DSH_HOOK_SANDBOX, Boolean(process.env.OPENAI_API_KEY))"' }],
              },
            ],
          },
        },
      },
    ],
  })

  const [q] = service.listQuarantinedHooks()
  assert.equal(q.status, 'quarantined-disabled')

  // Unapproved -> denied
  await assert.rejects(() => service.runQuarantinedHook(q.hookId, { confirmed: true }), /unapproved/)

  // Approve hash, still denied without confirmed: true
  service.approveHookHash(q.sha256)
  await assert.rejects(() => service.runQuarantinedHook(q.hookId, { confirmed: false }), /confirmation/)

  // Approved + confirmed -> runs cleanly with scrubbed env
  const res = await service.runQuarantinedHook(q.hookId, { confirmed: true, timeoutMs: 5000 })
  assert.equal(res.ok, true)
  assert.match(res.stdout.trim(), /^1 false$/)

  // TOCTOU tamper check: mutated execTarget rejected even if hash was approved
  await assert.rejects(
    () =>
      runApprovedQuarantinedHook(
        { ...q, status: 'approved-ask-only', execTarget: 'echo tampered' },
        { confirmed: true, approvedHookHashes: [q.sha256] }
      ),
    /SHA-256 digest mismatch/
  )
})

test('exportOrchestrationManifest produces DSH orchestration manifest and A2A skills projection', () => {
  const manifest = exportOrchestrationManifest(
    [
      {
        id: 'claude:reviewer',
        name: 'reviewer',
        sourceKind: 'claude-code',
        description: 'Read-only PR reviewer',
        dshTools: ['read_file', 'grep_search'],
        systemPrompt: 'Review diffs carefully.',
      },
      {
        id: 'cursor:fixer',
        name: 'fixer',
        sourceKind: 'cursor',
        description: 'Code fixer',
        dshTools: ['read_file', 'write_file'],
        systemPrompt: 'Fix bugs.',
      },
    ],
    { workspaceName: 'perrylink-demo' }
  )

  assert.equal(manifest.schema, 'dsh-orchestration-manifest/v1')
  assert.equal(manifest.agentCount, 2)
  assert.equal(manifest.agents[0].readOnly, true)
  assert.equal(manifest.agents[1].readOnly, false)
  assert.equal(manifest.a2aSkills.length, 2)
  assert.ok(manifest.a2aSkills[0].tags.includes('read-only'))
})
