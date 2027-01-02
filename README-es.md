<div align="center">

# dsh-agent-graft

**Puente sin dependencias para Subagents y Lifecycle Hooks en 3 niveles para DeepSeek Harness**

`v0.2.3` · `DSH ^0.4.1-alpha.1` · `Node ^24.22.3 || >=26.13.1` · `Zero Runtime Deps` · `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · **Español** · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

<!-- automd:compat -->
DSH `^0.4.1-alpha.1` · Node `^24.22.3 || >=26.13.1` · Apache-2.0 · Zero runtime deps · Cordis ID `perrylink-agent-graft`
<!-- /automd:compat -->

## Problema y propósito

Trasladar Subagents y hooks `PreToolUse`/`PostToolUse` de Claude Code, Cursor, Codex o Trae directamente a DeepSeek Harness conlleva el riesgo de ejecutar scripts Shell/HTTP externos arbitrarios o corromper archivos de reglas existentes. `dsh-agent-graft` (Cordis ID `perrylink-agent-graft`) es un **compilador de seguridad y descubrimiento de solo lectura sin dependencias** que normaliza roles externos a `DshSubagentPreset` y compila los hooks en una **matriz de seguridad de 3 niveles, sin ejecutar nunca scripts arbitrarios por defecto**.

- **Análisis multiorigen de Subagents (solo lectura)**: Normaliza `.claude/agents/*.md`, `.cursor/agents/*.md`, `.codex/agents/*.toml` (parser TOML sin dependencias con cadenas multilínea de comillas triples) y `.trae/agents/*.json|*.md`, mapeando herramientas externas a herramientas nativas de DSH.
- **Compilador de Hooks en 3 niveles**: Reglas declarativas L1 se escriben atómicamente en `.dsh/rules.yaml` para `dsh-permission-rules`; guardias regex/palabras clave L2 se compilan en `DefendScanner` síncronos para `dsh-defend`; webhooks Shell/HTTP arbitrarios L3 quedan en cuarentena con resumen `sha256:`.
- **Limpieza de árbol de procesos y aprobación en caliente**: `approveHookHash()` conserva los hooks dinámicos registrados; los timeouts finalizan todo el árbol de procesos (`taskkill /T /F` en Windows) con truncamiento estricto por bytes UTF-8.

## Arquitectura y flujo de datos

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dsh-agent-graft-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/dsh-agent-graft-flow-light.svg">
  <img alt="Arquitectura de compilador de Subagents y Hooks en 3 niveles de dsh-agent-graft" src="docs/assets/dsh-agent-graft-flow-light.svg">
</picture>

1. **Descubrimiento de solo lectura**: Escanea `.claude/agents`, `.cursor/agents`, `.codex/agents`, `.trae/agents` y hooks externos para producir `DshSubagentPreset` y hooks clasificados.
2. **Compilación de seguridad L1 / L2 / L3**:
   - `L1-declarative-rule`: Reglas `allow`/`ask`/`deny` sin efectos secundarios escritas atómicamente mediante archivo temporal + renombrado en `.dsh/rules.yaml`.
   - `L2-defend-scanner`: Guardias síncronas registradas vía `ctx.defend.registerScanner(...)` en los 6 hooks del ciclo de vida de `dsh-defend` con desmontaje LIFO.
   - `L3-quarantined-exec`: Hooks Shell/HTTP en `quarantined-disabled` por defecto; pasan a `approved-ask-only` únicamente si su `sha256:` figura en `approvedHookHashes`.
3. **Servicio en ejecución y herramientas de solo lectura**: Expone `ctx.provide('agentGraft', service)` y registra `agent_graft_list_presets` y `agent_graft_list_hooks` (con limpieza automática al descargar el plugin).

## Inicio rápido

### 1. Instalar el plugin

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

### 2. Montar `cordis.patch.yml` en tu perfil

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

### 3. Verificar en sesión

Pide al modelo ejecutar `agent_graft_list_presets` para ver los Subagents importados o `agent_graft_list_hooks` para inspeccionar el nivel L1/L2/L3 y el hash `sha256:` de cada hook.

## Capacidades y límites de seguridad

| Componente / Nivel | Identificador | Mecanismo de seguridad y propósito |
| :--- | :--- | :--- |
| **Herramienta solo lectura** | `agent_graft_list_presets` | Lista `DshSubagentPreset` de Claude / Cursor / Codex / Trae y sus mapeos de herramientas |
| **Herramienta solo lectura** | `agent_graft_list_hooks` | Lista todos los hooks con clasificación L1/L2/L3, estado de cuarentena y resumen `sha256:` |
| **Compilador L1** | `L1-declarative-rule` | Escritura atómica en `.dsh/rules.yaml` aplicada por `dsh-permission-rules` |
| **Escáner síncrono L2** | `L2-defend-scanner` | Sin subprocesos, montado en los 6 hooks de `dsh-defend` con desmontaje LIFO |
| **Ejecución en cuarentena L3** | `L3-quarantined-exec` | Desactivado por defecto; pasa a `approved-ask-only` solo con `approvedHookHashes` y mata el árbol de procesos al expirar |

## Configuración

| Clave | Tipo | Predeterminado | Descripción |
| :--- | :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `boolean` | `true` | Registrar automáticamente guardias L2 como `DefendScanner` síncronos cuando `dsh-defend` está presente |
| `approvedHookHashes` | `string[]` | `[]` | Lista blanca explícita `sha256:` para hooks externos L3 (aun aprobados operan en modo `approved-ask-only`) |

## Desarrollo y licencia

```bash
# Ejecutar todas las pruebas unitarias y verificación de sincronización de los 11 README
npm run check
```

- **Requisitos**: Node `^24.22.3 || >=26.13.1`, DSH `^0.4.1-alpha.1`
- **Capacidades declaradas**: `fs:read`, `defend:scanner`
- **Licencia**: [Apache-2.0](LICENSE)
