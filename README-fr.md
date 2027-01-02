<div align="center">

# dsh-agent-graft

**Passerelle sans dépendance pour Subagents et Lifecycle Hooks à 3 niveaux dans DeepSeek Harness**

`v0.2.2` · `DSH ^0.4.1-alpha.1` · `Node ^24.22.3 || >=26.13.1` · `Zero Runtime Deps` · `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · **Français** · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

<!-- automd:compat -->
DSH `^0.4.1-alpha.1` · Node `^24.22.3 || >=26.13.1` · Apache-2.0 · Zero runtime deps · Cordis ID `perrylink-agent-graft`
<!-- /automd:compat -->

## Problème et positionnement

Importer directement des Subagents et hooks `PreToolUse`/`PostToolUse` de Claude Code, Cursor, Codex ou Trae dans DeepSeek Harness expose à l'exécution aveugle de scripts Shell/HTTP arbitraires ou à la corruption de vos règles existantes. `dsh-agent-graft` (Cordis ID `perrylink-agent-graft`) est un **compilateur de sécurité et outil de découverte lecture seule sans dépendance** qui normalise les rôles externes en `DshSubagentPreset` et compile les hooks selon une **matrice de sécurité à 3 niveaux, sans jamais exécuter de script arbitraire par défaut**.

- **Analyse multi-sources des Subagents (lecture seule)** : Normalise `.claude/agents/*.md`, `.cursor/agents/*.md`, `.codex/agents/*.toml` (parseur TOML sans dépendance gérant les chaînes multilignes à triples guillemets) et `.trae/agents/*.json|*.md`, tout en traduisant les outils externes vers les outils natifs DSH.
- **Compilateur de Hooks à 3 niveaux** : Règles déclaratives L1 écrites atomiquement dans `.dsh/rules.yaml` pour `dsh-permission-rules` ; gardes regex/mots-clés L2 compilées en `DefendScanner` synchrones sur `dsh-defend` ; webhooks Shell/HTTP arbitraires L3 mis en quarantaine avec empreinte `sha256:`.
- **Nettoyage d'arbre de processus & approbation à chaud** : `approveHookHash()` préserve les hooks dynamiques enregistrés ; les timeouts terminent tout l'arbre de processus (`taskkill /T /F` sous Windows) avec troncature stricte en octets UTF-8.

## Architecture et flux de données

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dsh-agent-graft-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/dsh-agent-graft-flow-light.svg">
  <img alt="Architecture du compilateur de Subagents et Hooks à 3 niveaux dsh-agent-graft" src="docs/assets/dsh-agent-graft-flow-light.svg">
</picture>

1. **Découverte en lecture seule** : Analyse `.claude/agents`, `.cursor/agents`, `.codex/agents`, `.trae/agents` et les hooks externes pour produire `DshSubagentPreset` et des hooks classifiés.
2. **Compilation de sécurité L1 / L2 / L3** :
   - `L1-declarative-rule` : Règles `allow`/`ask`/`deny` sans effet de bord écrites atomiquement via fichier temporaire + renommage dans `.dsh/rules.yaml`.
   - `L2-defend-scanner` : Gardes synchrones enregistrées via `ctx.defend.registerScanner(...)` sur les 6 hooks de cycle de vie de `dsh-defend` avec démontage LIFO.
   - `L3-quarantined-exec` : Hooks Shell/HTTP en `quarantined-disabled` par défaut ; passent en `approved-ask-only` uniquement si leur `sha256:` figure dans `approvedHookHashes`.
3. **Service runtime & outils lecture seule** : Expose `ctx.provide('agentGraft', service)` et enregistre `agent_graft_list_presets` et `agent_graft_list_hooks` (nettoyés automatiquement au déchargement).

## Démarrage rapide

### 1. Installer le plugin

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

### 2. Monter `cordis.patch.yml` dans votre profil

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

### 3. Vérifier en session

Demandez au modèle d'appeler `agent_graft_list_presets` pour voir les Subagents importés ou `agent_graft_list_hooks` pour inspecter le niveau L1/L2/L3 et le hash `sha256:` de chaque hook.

## Capacités et limites de sécurité

| Composant / Niveau | Identifiant | Mécanisme de sécurité et rôle |
| :--- | :--- | :--- |
| **Outil lecture seule** | `agent_graft_list_presets` | Liste les `DshSubagentPreset` Claude / Cursor / Codex / Trae et leurs correspondances d'outils |
| **Outil lecture seule** | `agent_graft_list_hooks` | Liste tous les hooks avec niveau L1/L2/L3, état de quarantaine et empreinte `sha256:` |
| **Compilateur L1** | `L1-declarative-rule` | Écriture atomique dans `.dsh/rules.yaml` appliquée par `dsh-permission-rules` |
| **Scanner synchrone L2** | `L2-defend-scanner` | Zéro sous-processus, monté sur les 6 hooks de `dsh-defend` avec démontage LIFO |
| **Exécution en quarantaine L3** | `L3-quarantined-exec` | Désactivé par défaut ; passe en `approved-ask-only` uniquement via `approvedHookHashes`, termine l'arbre de processus au timeout |

## Configuration

| Clé | Type | Défaut | Description |
| :--- | :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `boolean` | `true` | Enregistrer automatiquement les gardes L2 comme `DefendScanner` synchrones lorsque `dsh-defend` est présent |
| `approvedHookHashes` | `string[]` | `[]` | Liste blanche explicite `sha256:` pour les hooks externes L3 (même approuvés, ils restent en mode `approved-ask-only`) |

## Développement et licence

```bash
# Lancer tous les tests unitaires et la synchronisation des 11 README
npm run check
```

- **Prérequis** : Node `^24.22.3 || >=26.13.1`, DSH `^0.4.1-alpha.1`
- **Capacités déclarées** : `fs:read`, `defend:scanner`
- **Licence** : [Apache-2.0](LICENSE)
