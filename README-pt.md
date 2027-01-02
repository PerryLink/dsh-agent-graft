<div align="center">

# dsh-agent-graft

**Ponte sem dependências para Subagents e Lifecycle Hooks em 3 níveis no DeepSeek Harness**

`v0.2.2` · `DSH ^0.4.1-alpha.1` · `Node ^24.22.3 || >=26.13.1` · `Zero Runtime Deps` · `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · **Português** · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

<!-- automd:compat -->
DSH `^0.4.1-alpha.1` · Node `^24.22.3 || >=26.13.1` · Apache-2.0 · Zero runtime deps · Cordis ID `perrylink-agent-graft`
<!-- /automd:compat -->

## Problema e objetivo

Migrar Subagents e hooks `PreToolUse`/`PostToolUse` do Claude Code, Cursor, Codex ou Trae diretamente para o DeepSeek Harness traz o risco de executar scripts Shell/HTTP externos arbitrários ou corromper arquivos de regras existentes. O `dsh-agent-graft` (Cordis ID `perrylink-agent-graft`) é um **compilador de segurança e descoberta somente leitura sem dependências** que normaliza papéis externos em `DshSubagentPreset` e compila hooks em uma **matriz de segurança de 3 níveis, sem jamais executar scripts arbitrários por padrão**.

- **Parsing multiorigem de Subagents (somente leitura)**: Normaliza `.claude/agents/*.md`, `.cursor/agents/*.md`, `.codex/agents/*.toml` (parser TOML sem dependências com strings multilinha de aspas triplas) e `.trae/agents/*.json|*.md`, mapeando ferramentas externas para ferramentas nativas do DSH.
- **Compilador de Hooks em 3 níveis**: Regras declarativas L1 são gravadas atomicamente em `.dsh/rules.yaml` para o `dsh-permission-rules`; guardas regex/palavras-chave L2 viram `DefendScanner` síncronos no `dsh-defend`; webhooks Shell/HTTP arbitrários L3 ficam em quarentena com hash `sha256:`.
- **Limpeza da árvore de processos e aprovação a quente**: `approveHookHash()` preserva hooks dinâmicos registrados; timeouts encerram toda a árvore de processos (`taskkill /T /F` no Windows) com truncamento estrito em bytes UTF-8.

## Arquitetura e fluxo de dados

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dsh-agent-graft-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/dsh-agent-graft-flow-light.svg">
  <img alt="Arquitetura do compilador de Subagents e Hooks em 3 níveis do dsh-agent-graft" src="docs/assets/dsh-agent-graft-flow-light.svg">
</picture>

1. **Descoberta somente leitura**: Varre `.claude/agents`, `.cursor/agents`, `.codex/agents`, `.trae/agents` e hooks externos, produzindo `DshSubagentPreset` e hooks classificados.
2. **Compilação de segurança L1 / L2 / L3**:
   - `L1-declarative-rule`: Regras `allow`/`ask`/`deny` sem efeitos colaterais gravadas atomicamente via arquivo temporário + renomeação em `.dsh/rules.yaml`.
   - `L2-defend-scanner`: Guardas síncronas registradas via `ctx.defend.registerScanner(...)` nos 6 hooks de ciclo de vida do `dsh-defend` com desmontagem LIFO.
   - `L3-quarantined-exec`: Hooks Shell/HTTP em `quarantined-disabled` por padrão; passam a `approved-ask-only` apenas quando seu `sha256:` está em `approvedHookHashes`.
3. **Serviço de runtime e ferramentas somente leitura**: Expõe `ctx.provide('agentGraft', service)` e registra `agent_graft_list_presets` e `agent_graft_list_hooks` (removidas automaticamente ao descarregar o plugin).

## Início rápido

### 1. Instalar o plugin

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

### 2. Montar `cordis.patch.yml` no seu perfil

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

### 3. Verificar na sessão

Peça ao modelo chamar `agent_graft_list_presets` para listar os Subagents importados ou `agent_graft_list_hooks` para revisar o nível L1/L2/L3 e o hash `sha256:` de cada hook.

## Capacidades e limites de segurança

| Componente / Nível | Identificador | Mecanismo de segurança e finalidade |
| :--- | :--- | :--- |
| **Ferramenta somente leitura** | `agent_graft_list_presets` | Lista `DshSubagentPreset` do Claude / Cursor / Codex / Trae e mapeamentos de ferramentas |
| **Ferramenta somente leitura** | `agent_graft_list_hooks` | Lista todos os hooks com classificação L1/L2/L3, estado de quarentena e resumo `sha256:` |
| **Compilador L1** | `L1-declarative-rule` | Escrita atômica em `.dsh/rules.yaml` aplicada pelo `dsh-permission-rules` |
| **Scanner síncrono L2** | `L2-defend-scanner` | Sem subprocessos, montado nos 6 hooks do `dsh-defend` com desmontagem LIFO |
| **Execução em quarentena L3** | `L3-quarantined-exec` | Desativado por padrão; passa a `approved-ask-only` apenas com `approvedHookHashes` e encerra a árvore de processos em timeout |

## Configuração

| Chave | Tipo | Padrão | Descrição |
| :--- | :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `boolean` | `true` | Registrar automaticamente guardas L2 como `DefendScanner` síncronos quando `dsh-defend` estiver presente |
| `approvedHookHashes` | `string[]` | `[]` | Lista explícita de `sha256:` permitidos para hooks externos L3 (mesmo aprovados executam em modo `approved-ask-only`) |

## Desenvolvimento e licença

```bash
# Executar todos os testes unitários e verificação de sincronização dos 11 READMEs
npm run check
```

- **Requisitos**: Node `^24.22.3 || >=26.13.1`, DSH `^0.4.1-alpha.1`
- **Capacidades declaradas**: `fs:read`, `defend:scanner`
- **Licença**: [Apache-2.0](LICENSE)
