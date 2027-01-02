<div align="center">

# dsh-agent-graft

**DeepSeek Harness를 위한 제로 의존성 Subagent 및 3단계 Lifecycle Hooks 브리지 플러그인**

`v0.2.3` · `DSH ^0.4.1-alpha.1` · `Node ^24.22.3 || >=26.13.1` · `Zero Runtime Deps` · `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · **한국어** · [हिन्दी](README-hi.md) · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

<!-- automd:compat -->
DSH `^0.4.1-alpha.1` · Node `^24.22.3 || >=26.13.1` · Apache-2.0 · Zero runtime deps · Cordis ID `perrylink-agent-graft`
<!-- /automd:compat -->

## 문제와 역할

Claude Code, Cursor, Codex, Trae의 기존 Subagent와 `PreToolUse`/`PostToolUse` 훅을 DeepSeek Harness로 그대로 옮기면 임의의 외부 Shell/HTTP Webhook 스크립트가 무분별하게 실행되거나 기존 규칙 파일이 손상될 위험이 있습니다. `dsh-agent-graft`(Cordis ID `perrylink-agent-graft`)는 **제로 런타임 의존성 읽기 전용 탐색 및 보안 컴파일러**로, 외부 역할을 `DshSubagentPreset`으로 정규화하고 훅을 **3단계 보안 매트릭스로 컴파일해 임의 스크립트의 기본 실행을 원천 차단**합니다.

- **다중 소스 Subagent 파싱(읽기 전용)**: `.claude/agents/*.md`, `.cursor/agents/*.md`, `.codex/agents/*.toml`(삼중 따옴표 지원 제로 의존 TOML 파서), `.trae/agents/*.json|*.md`를 정규화하고 외부 도구 이름을 DSH 네이티브 도구로 매핑합니다.
- **3단계 Hooks 보안 컴파일러**: L1 선언형 규칙은 `.dsh/rules.yaml`에 원자적으로 기록해 `dsh-permission-rules`에 위임, L2 정규식/키워드 가드는 동기 `DefendScanner`로 `dsh-defend`에 등록, L3 임의 Shell/HTTP는 `sha256:` 다이제스트와 함께 기본 격리합니다.
- **프로세스 트리 정리 및 동적 훅 유지**: `approveHookHash()` 승인 시 기존 동적 훅을 유지하며, 타임아웃 시 전체 프로세스 트리를 회수(Windows `taskkill /T /F`)하고 엄격한 UTF-8 바이트 한도로 출력을 절단합니다.

## 아키텍처 및 데이터 흐름

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dsh-agent-graft-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/dsh-agent-graft-flow-light.svg">
  <img alt="dsh-agent-graft Subagent 및 3단계 Hooks 컴파일러 아키텍처" src="docs/assets/dsh-agent-graft-flow-light.svg">
</picture>

1. **읽기 전용 자산 탐색**: `.claude/agents`, `.cursor/agents`, `.codex/agents`, `.trae/agents` 및 훅 설정을 스캔해 `DshSubagentPreset`과 분류된 훅 목록을 생성합니다.
2. **L1 / L2 / L3 보안 컴파일**:
   - `L1-declarative-rule`: 부작용 없는 `allow`/`ask`/`deny` 규칙을 임시 파일 + 이름 바꾸기로 `.dsh/rules.yaml`에 원자적 기록.
   - `L2-defend-scanner`: 선택적 `ctx.defend.registerScanner(...)`를 통해 `dsh-defend` 전체 6개 라이프사이클 훅에 등록(LIFO 해제).
   - `L3-quarantined-exec`: 기본 `quarantined-disabled` 상태이며 `approvedHookHashes`에 등록된 경우에만 `approved-ask-only`로 전환.
3. **런타임 서비스 및 읽기 전용 도구**: `ctx.provide('agentGraft', service)`를 제공하고 플러그인 해제 시 자동 정리되는 `agent_graft_list_presets`, `agent_graft_list_hooks` 도구를 등록합니다.

## 빠른 시작

### 1. 플러그인 설치

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

### 2. 프로필에 `cordis.patch.yml` 마운트

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

### 3. 세션에서 확인

세션에서 `agent_graft_list_presets`를 호출해 가져온 Subagent 프리셋을 확인하거나 `agent_graft_list_hooks`로 모든 훅의 L1/L2/L3 등급과 `sha256:` 다이제스트를 조회하세요.

## 핵심 기능 및 보안 경계

| 컴포넌트 / 계층 | 식별자 | 보안 메커니즘 및 용도 |
| :--- | :--- | :--- |
| **읽기 전용 도구** | `agent_graft_list_presets` | 파싱된 Claude / Cursor / Codex / Trae `DshSubagentPreset` 및 도구 매핑 목록 조회 |
| **읽기 전용 도구** | `agent_graft_list_hooks` | 모든 훅의 L1/L2/L3 분류, 격리 상태, `sha256:` 다이제스트 조회 |
| **L1 규칙 컴파일러** | `L1-declarative-rule` | `.dsh/rules.yaml`에 원자적 기록 후 `dsh-permission-rules`로 집행 |
| **L2 동기 스캐너** | `L2-defend-scanner` | 서브프로세스 없이 `dsh-defend` 6개 훅에 자동 등록 및 LIFO 정리 |
| **L3 격리 실행** | `L3-quarantined-exec` | 기본 비활성화; `approvedHookHashes` 허용 시에만 `approved-ask-only`, 타임아웃 시 프로세스 트리 종료 |

## 설정

| 키 | 타입 | 기본값 | 설명 |
| :--- | :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `boolean` | `true` | `dsh-defend`가 존재할 때 L2 가드를 동기 `DefendScanner`로 자동 등록할지 여부 |
| `approvedHookHashes` | `string[]` | `[]` | L3 외부 훅을 명시적으로 허용할 `sha256:` 화이트리스트(허용 후에도 `approved-ask-only` 유지) |

## 개발 및 라이선스

```bash
# 전체 단위 테스트 및 11개 언어 README 동기화 검사 실행
npm run check
```

- **요구 사항**: Node `^24.22.3 || >=26.13.1`, DSH `^0.4.1-alpha.1`
- **선언 권한**: `fs:read`, `defend:scanner`
- **라이선스**: [Apache-2.0](LICENSE)
