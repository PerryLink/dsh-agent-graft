/**
 * @module dsh-agent-bridge/agents/parser
 * Zero-dependency parser for external Subagent definitions:
 * - `.claude/agents/*.md`
 * - `.cursor/agents/*.md`
 * - `.codex/agents/*.toml`
 * - `.trae/agents/*.json` and `.trae/agents/*.md`
 */

import { access, readdir, readFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const FOREIGN_TOOL_MAP = Object.freeze({
  bash: 'bash',
  shell: 'bash',
  terminal: 'bash',
  read: 'read',
  view: 'read',
  edit: 'edit',
  multiedit: 'edit',
  write: 'write',
  grep: 'grep',
  glob: 'glob',
  webfetch: 'web_fetch',
  websearch: 'web_search',
  todowrite: 'todo_write',
})

const WRITE_TOOLS = new Set(['bash', 'pwsh', 'edit', 'write', 'apply_patch'])

async function exists(p) {
  try {
    await access(p)
    return true
  } catch {
    return false
  }
}

function toKebabCase(raw, fallback = 'subagent') {
  const cleaned = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  return cleaned.length > 0 ? cleaned : fallback
}

function stripQuotes(v) {
  const t = String(v ?? '').trim()
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1)
  }
  return t
}

function mapToolList(rawTools) {
  if (!rawTools) return undefined
  const list = Array.isArray(rawTools)
    ? rawTools
    : String(rawTools)
        .split(/[,\s]+/)
        .filter(Boolean)
  const mapped = []
  for (const t of list) {
    const clean = stripQuotes(t).trim()
    if (!clean) continue
    const lower = clean.toLowerCase()
    mapped.push(FOREIGN_TOOL_MAP[lower] ?? clean)
  }
  return [...new Set(mapped)]
}

function parseMarkdownFrontmatter(raw) {
  const text = String(raw ?? '').replace(/\r\n/g, '\n')
  const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!match) return { fields: {}, body: text.trim() }

  const fields = {}
  const lines = match[1].split('\n')
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const idx = trimmed.indexOf(':')
    if (idx <= 0) continue
    const key = trimmed.slice(0, idx).trim()
    const val = trimmed.slice(idx + 1).trim()
    if (val.startsWith('[') && val.endsWith(']')) {
      fields[key] = val
        .slice(1, -1)
        .split(',')
        .map((s) => stripQuotes(s))
        .filter(Boolean)
    } else {
      fields[key] = stripQuotes(val)
    }
  }
  return { fields, body: (match[2] ?? '').trim() }
}

/**
 * Parse `.claude/agents/*.md` or `.cursor/agents/*.md` into a DshSubagentPreset.
 */
export function parseMarkdownSubagent(rawMarkdown, sourcePath, sourceFormat = 'claude-md') {
  const { fields, body } = parseMarkdownFrontmatter(rawMarkdown)
  const fallback = path.basename(sourcePath, path.extname(sourcePath))
  const name = toKebabCase(fields.name || fallback)
  const toolAllowlist = mapToolList(fields.tools ?? fields['allowed-tools'] ?? fields.allowedTools)
  const readOnlyPreferred =
    Array.isArray(toolAllowlist) && toolAllowlist.length > 0
      ? !toolAllowlist.some((t) => WRITE_TOOLS.has(t))
      : false

  const droppedFields = []
  for (const key of ['hooks', 'permissionMode', 'skills', 'maxTurns']) {
    if (key in fields) droppedFields.push(key)
  }

  return {
    id: `${sourceFormat}:${name}`,
    sourceFormat,
    sourcePath,
    name,
    description: String(fields.description || `Imported ${sourceFormat} subagent ${name}`).slice(0, 400),
    systemPrompt: body,
    toolAllowlist,
    modelHint: fields.model ? String(fields.model) : undefined,
    readOnlyPreferred,
    droppedFields,
  }
}

/**
 * Zero-dependency parser for `.codex/agents/*.toml` subset (key = "val", arrays, triple-quoted strings).
 */
export function parseCodexTomlSubagent(rawToml, sourcePath) {
  const text = String(rawToml ?? '').replace(/\r\n/g, '\n')
  const fields = {}
  const lines = text.split('\n')

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim()
    if (!line || line.startsWith('#') || line.startsWith('[')) continue
    const eq = line.indexOf('=')
    if (eq <= 0) continue
    const key = line.slice(0, eq).trim()
    let val = line.slice(eq + 1).trim()

    if (val.startsWith('"""') || val.startsWith("'''")) {
      const delim = val.slice(0, 3)
      const rest = val.slice(3)
      const sameLineEnd = rest.indexOf(delim)
      if (sameLineEnd >= 0) {
        fields[key] = rest.slice(0, sameLineEnd)
        continue
      }
      const buf = [rest]
      let j = i + 1
      while (j < lines.length) {
        const endIdx = lines[j].indexOf(delim)
        if (endIdx >= 0) {
          buf.push(lines[j].slice(0, endIdx))
          i = j
          break
        }
        buf.push(lines[j])
        j += 1
      }
      fields[key] = buf.join('\n').trim()
      continue
    }

    if (val.startsWith('[') && val.endsWith(']')) {
      fields[key] = val
        .slice(1, -1)
        .split(',')
        .map((s) => stripQuotes(s))
        .filter(Boolean)
      continue
    }

    fields[key] = stripQuotes(val)
  }

  const fallback = path.basename(sourcePath, path.extname(sourcePath))
  const name = toKebabCase(fields.name || fallback)
  const toolAllowlist = mapToolList(fields.tools ?? fields.allowed_tools)
  const readOnlyPreferred =
    fields.sandbox_mode === 'read-only' ||
    (Array.isArray(toolAllowlist) && toolAllowlist.length > 0 && !toolAllowlist.some((t) => WRITE_TOOLS.has(t)))

  const droppedFields = []
  for (const key of ['sandbox_mode', 'approval_policy', 'mcp_servers']) {
    if (key in fields) droppedFields.push(key)
  }

  return {
    id: `codex-toml:${name}`,
    sourceFormat: 'codex-toml',
    sourcePath,
    name,
    description: String(fields.description || `Imported Codex subagent ${name}`).slice(0, 400),
    systemPrompt: String(fields.instructions || fields.developer_instructions || fields.prompt || '').trim(),
    toolAllowlist,
    modelHint: fields.model ? String(fields.model) : undefined,
    readOnlyPreferred,
    droppedFields,
  }
}

/**
 * Parse `.trae/agents/*.json` or `.trae/agents/*.md`.
 */
export function parseTraeSubagent(rawContent, sourcePath) {
  if (sourcePath.toLowerCase().endsWith('.md')) {
    return parseMarkdownSubagent(rawContent, sourcePath, 'trae')
  }
  const data = JSON.parse(rawContent)
  const fallback = path.basename(sourcePath, path.extname(sourcePath))
  const name = toKebabCase(data?.name || data?.id || fallback)
  const toolAllowlist = mapToolList(data?.tools ?? data?.allowedTools)
  const readOnlyPreferred =
    Array.isArray(toolAllowlist) && toolAllowlist.length > 0
      ? !toolAllowlist.some((t) => WRITE_TOOLS.has(t))
      : false

  return {
    id: `trae:${name}`,
    sourceFormat: 'trae',
    sourcePath,
    name,
    description: String(data?.description || `Imported Trae agent ${name}`).slice(0, 400),
    systemPrompt: String(data?.prompt || data?.systemPrompt || data?.instructions || '').trim(),
    toolAllowlist,
    modelHint: data?.model ? String(data.model) : undefined,
    readOnlyPreferred,
    droppedFields: [],
  }
}

/**
 * Read-only scan of standard local Subagent directories across Claude, Cursor, Codex, and Trae.
 * @param {{ projectDir?: string, homeDir?: string }} [options]
 */
export async function scanSubagentPresets(options = {}) {
  const project = options.projectDir || process.cwd()
  const home = options.homeDir || os.homedir()

  const dirs = [
    { dir: path.join(home, '.claude', 'agents'), kind: 'claude-md' },
    { dir: path.join(project, '.claude', 'agents'), kind: 'claude-md' },
    { dir: path.join(project, '.cursor', 'agents'), kind: 'cursor-md' },
    { dir: path.join(home, '.codex', 'agents'), kind: 'codex-toml' },
    { dir: path.join(project, '.codex', 'agents'), kind: 'codex-toml' },
    { dir: path.join(project, '.trae', 'agents'), kind: 'trae' },
  ]

  const presets = []
  for (const spec of dirs) {
    if (!(await exists(spec.dir))) continue
    let entries
    try {
      entries = await readdir(spec.dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const e of entries) {
      if (!e.isFile()) continue
      const fullPath = path.join(spec.dir, e.name)
      const lower = e.name.toLowerCase()
      try {
        if ((spec.kind === 'claude-md' || spec.kind === 'cursor-md') && lower.endsWith('.md')) {
          presets.push(parseMarkdownSubagent(await readFile(fullPath, 'utf8'), fullPath, spec.kind))
        } else if (spec.kind === 'codex-toml' && lower.endsWith('.toml')) {
          presets.push(parseCodexTomlSubagent(await readFile(fullPath, 'utf8'), fullPath))
        } else if (spec.kind === 'trae' && (lower.endsWith('.json') || lower.endsWith('.md'))) {
          presets.push(parseTraeSubagent(await readFile(fullPath, 'utf8'), fullPath))
        }
      } catch {
        // Isolate malformed single agent files
      }
    }
  }
  return presets
}
