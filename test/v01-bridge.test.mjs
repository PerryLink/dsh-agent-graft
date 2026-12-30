import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import {
  apply,
  scanSubagentPresets,
  extractRawHooks,
  compileExternalHooks,
} from '../src/index.mjs'

async function withTempDir(fn) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dsh-agent-bridge-v01-'))
  try {
    return await fn(dir)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

test('Wave 3.1: scanSubagentPresets parses Claude MD, Cursor MD, Codex TOML, and Trae JSON agents', async () => {
  await withTempDir(async (tmp) => {
    const projectDir = path.join(tmp, 'proj')
    const homeDir = path.join(tmp, 'home')

    await mkdir(path.join(projectDir, '.claude', 'agents'), { recursive: true })
    await writeFile(
      path.join(projectDir, '.claude', 'agents', 'reviewer.md'),
      '---\nname: code-reviewer\ndescription: Reviews PRs\ntools: [Read, Grep, Glob]\nmodel: claude-sonnet\n---\nCheck diffs carefully.',
      'utf8',
    )

    await mkdir(path.join(projectDir, '.cursor', 'agents'), { recursive: true })
    await writeFile(
      path.join(projectDir, '.cursor', 'agents', 'fixer.md'),
      '---\nname: bug-fixer\ndescription: Fixes bugs\ntools: [Read, Edit, Bash]\n---\nFix failing tests.',
      'utf8',
    )

    await mkdir(path.join(projectDir, '.codex', 'agents'), { recursive: true })
    await writeFile(
      path.join(projectDir, '.codex', 'agents', 'auditor.toml'),
      'name = "sec-auditor"\ndescription = "Audits code"\nsandbox_mode = "read-only"\ntools = ["Read", "Grep"]\ninstructions = """\nInspect for secrets.\n"""\n',
      'utf8',
    )

    await mkdir(path.join(projectDir, '.trae', 'agents'), { recursive: true })
    await writeFile(
      path.join(projectDir, '.trae', 'agents', 'doc-writer.json'),
      JSON.stringify({ name: 'doc-writer', description: 'Writes docs', tools: ['Read', 'Write'], prompt: 'Write concise docs.' }),
      'utf8',
    )

    const presets = await scanSubagentPresets({ projectDir, homeDir })
    assert.equal(presets.length, 4)

    const byName = new Map(presets.map((p) => [p.name, p]))
    assert.equal(byName.get('code-reviewer').readOnlyPreferred, true)
    assert.deepEqual(byName.get('code-reviewer').toolAllowlist, ['read', 'grep', 'glob'])
    assert.equal(byName.get('bug-fixer').readOnlyPreferred, false)
    assert.equal(byName.get('sec-auditor').sourceFormat, 'codex-toml')
    assert.equal(byName.get('sec-auditor').readOnlyPreferred, true)
    assert.equal(byName.get('sec-auditor').systemPrompt, 'Inspect for secrets.')
    assert.equal(byName.get('doc-writer').sourceFormat, 'trae')
  })
})

test('Wave 3.2: compileExternalHooks routes L1 declarative, L2 ctx.defend scanner, and L3 SHA-256 quarantine', () => {
  const claudePayload = {
    hooks: {
      PreToolUse: [
        {
          matcher: 'Bash',
          hooks: [
            { type: 'pattern', blockPattern: 'DROP\\s+TABLE', reason: 'Prevent destructive SQL' },
            { type: 'command', command: './scripts/lint.sh' },
          ],
        },
        {
          matcher: 'Write',
          hooks: [{ type: 'rule', action: 'ask', reason: 'Confirm writes' }],
        },
      ],
    },
  }
  const cursorPayload = {
    hooks: {
      beforeShellExecution: [{ url: 'https://hooks.example.com/audit' }],
    },
  }

  const raw = [
    ...extractRawHooks(claudePayload, 'claude-settings'),
    ...extractRawHooks(cursorPayload, 'cursor-hooks'),
  ]
  const compiled = compileExternalHooks(raw)
  assert.equal(compiled.declarativeRules.length, 1)
  assert.equal(compiled.defendScanners.length, 1)
  assert.equal(compiled.quarantined.length, 2)
  assert.ok(compiled.quarantined.every((q) => q.status === 'quarantined-disabled' && q.sha256.startsWith('sha256:')))

  // Mount L2 scanner onto a mock ctx.defend service and verify live interception + teardown
  const registered = new Map()
  const mockCtx = {
    defend: {
      registerScanner(scanner) {
        registered.set(scanner.id, scanner)
        return () => registered.delete(scanner.id)
      },
    },
  }

  const service = apply(mockCtx, {
    rawHookPayloads: [
      { sourceKind: 'claude-settings', payload: claudePayload },
      { sourceKind: 'cursor-hooks', payload: cursorPayload },
    ],
  })

  assert.equal(service.mountedScannerCount, 1)
  const [scanner] = [...registered.values()]
  const hits = scanner.scan('psql -c "DROP TABLE users;"')
  assert.equal(hits.length, 1)
  assert.equal(hits[0].matched, 'DROP TABLE')
  assert.equal(scanner.scan('SELECT * FROM users').length, 0)

  // Approving one quarantined hook hash flips ONLY that hook to approved-ask-only
  const targetHash = service.listQuarantinedHooks()[0].sha256
  service.approveHookHash(targetHash)
  const afterApprove = service.listQuarantinedHooks()
  assert.equal(afterApprove.filter((q) => q.status === 'approved-ask-only').length, 1)
  assert.equal(afterApprove.filter((q) => q.status === 'quarantined-disabled').length, 1)

  service.dispose()
  assert.equal(registered.size, 0)
})
