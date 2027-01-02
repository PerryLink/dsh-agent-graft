<div align="center">

# dsh-agent-graft

**DeepSeek Harness के लिए शून्य-निर्भरता Subagent और 3-स्तरीय Lifecycle Hooks ब्रिज प्लगइन**

`v0.2.2` · `DSH ^0.4.1-alpha.1` · `Node ^24.22.3 || >=26.13.1` · `Zero Runtime Deps` · `Apache-2.0`

[简体中文](README.md) · [English](README-en.md) · [繁體中文](README-zh-TW.md) · [日本語](README-ja.md) · [한국어](README-ko.md) · **हिन्दी** · [Español](README-es.md) · [Português](README-pt.md) · [Français](README-fr.md) · [Deutsch](README-de.md) · [Русский](README-ru.md)

</div>

<!-- automd:compat -->
DSH `^0.4.1-alpha.1` · Node `^24.22.3 || >=26.13.1` · Apache-2.0 · Zero runtime deps · Cordis ID `perrylink-agent-graft`
<!-- /automd:compat -->

## समस्या और उद्देश्य

Claude Code, Cursor, Codex या Trae से मौजूदा Subagents और `PreToolUse`/`PostToolUse` हुक्स को सीधे DeepSeek Harness में लाने पर अनियंत्रित बाहरी Shell/HTTP स्क्रिप्ट्स चलने या मौजूदा नियम फ़ाइलें खराब होने का खतरा होता है। `dsh-agent-graft` (Cordis ID `perrylink-agent-graft`) एक **शून्य-निर्भरता रीड-ओनली खोज व सुरक्षा कंपाइलर** है जो बाहरी भूमिकाओं को `DshSubagentPreset` में बदलता है और हुक्स को **3-स्तरीय सुरक्षा मैट्रिक्स में संकलित करता है—डिफ़ॉल्ट रूप से कभी मनमानी स्क्रिप्ट नहीं चलाता**।

- **मल्टी-सोर्स Subagent पार्सिंग (रीड-ओनली)**: `.claude/agents/*.md`, `.cursor/agents/*.md`, `.codex/agents/*.toml` (ट्रिपल-कोटेड मल्टी-लाइन स्ट्रिंग सहित शून्य-निर्भरता TOML पार्सर) और `.trae/agents/*.json|*.md` को DSH नेटिव टूल्स में मैप करता है।
- **3-स्तरीय Hooks सुरक्षा कंपाइलर**: L1 डिक्लेरेटिव नियम `.dsh/rules.yaml` में एटॉमिक रूप से लिखकर `dsh-permission-rules` को सौंपे जाते हैं; L2 पैटर्न गार्ड्स `dsh-defend` पर सिंक `DefendScanner` बनते हैं; L3 मनमाने Shell/HTTP हुक्स `sha256:` हैश के साथ डिफ़ॉल्ट रूप से क्वारंटाइन रहते हैं।
- **प्रोसेस-ट्री क्लीनअप व हॉट-अनुमोदन संरक्षण**: `approveHookHash()` पहले से पंजीकृत डायनामिक हुक्स सुरक्षित रखता है; टाइमआउट पर पूरी प्रोसेस-ट्री (`taskkill /T /F`) समाप्त की जाती है और आउटपुट सख्त UTF-8 बाइट सीमा पर काटा जाता है।

## आर्किटेक्चर और डेटा प्रवाह

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/dsh-agent-graft-flow-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/dsh-agent-graft-flow-light.svg">
  <img alt="dsh-agent-graft Subagent और 3-स्तरीय Hooks कंपाइलर आर्किटेक्चर" src="docs/assets/dsh-agent-graft-flow-light.svg">
</picture>

1. **रीड-ओनली खोज**: `.claude/agents`, `.cursor/agents`, `.codex/agents`, `.trae/agents` और हुक कॉन्फ़िग स्कैन कर `DshSubagentPreset` और वर्गीकृत हुक्स बनाता है।
2. **L1 / L2 / L3 सुरक्षा संकलन**:
   - `L1-declarative-rule`: बिना साइड-इफ़ेक्ट वाले `allow`/`ask`/`deny` नियम अस्थायी फ़ाइल + रीनेम के ज़रिए `.dsh/rules.yaml` में एटॉमिक रूप से लिखे जाते हैं।
   - `L2-defend-scanner`: वैकल्पिक `ctx.defend.registerScanner(...)` से `dsh-defend` के सभी 6 लाइफसाइकल हुक्स पर पंजीकृत (LIFO अनलोड सहित)।
   - `L3-quarantined-exec`: डिफ़ॉल्ट रूप से `quarantined-disabled`; केवल `approvedHookHashes` में `sha256:` जोड़ने पर `approved-ask-only` बनता है।
3. **रनटाइम सेवा व रीड-ओनली टूल्स**: `ctx.provide('agentGraft', service)` प्रदान करता है और अनलोड पर स्वतः साफ़ होने वाले `agent_graft_list_presets` तथा `agent_graft_list_hooks` पंजीकृत करता है।

## त्वरित शुरुआत

### 1. प्लगइन इंस्टॉल करें

```bash
dsh plugin --profile <name> add dsh-agent-graft
```

### 2. प्रोफ़ाइल में `cordis.patch.yml` जोड़ें

```yaml
- insert:
    - id: perrylink-agent-graft
      name: dsh-agent-graft
      config:
        autoRegisterDefendScanners: true
        approvedHookHashes: []
```

### 3. सत्र में सत्यापन

सत्र में `agent_graft_list_presets` से आयातित Subagent प्रीसेट देखें या `agent_graft_list_hooks` से सभी हुक्स के L1/L2/L3 स्तर व `sha256:` हैश जाँचें।

## मुख्य क्षमताएँ और सुरक्षा सीमाएँ

| घटक / स्तर | पहचानकर्ता | सुरक्षा तंत्र और उद्देश्य |
| :--- | :--- | :--- |
| **रीड-ओनली टूल** | `agent_graft_list_presets` | पार्स किए गए Claude / Cursor / Codex / Trae `DshSubagentPreset` व टूल मैपिंग सूचीबद्ध करता है |
| **रीड-ओनली टूल** | `agent_graft_list_hooks` | सभी हुक्स का L1/L2/L3 स्तर, क्वारंटाइन स्थिति और `sha256:` डाइजेस्ट दिखाता है |
| **L1 नियम कंपाइलर** | `L1-declarative-rule` | `dsh-permission-rules` के लिए `.dsh/rules.yaml` में एटॉमिक लेखन |
| **L2 सिंक स्कैनर** | `L2-defend-scanner` | बिना सबप्रोसेस के `dsh-defend` के सभी 6 हुक्स पर पंजीकरण व LIFO सफाई |
| **L3 क्वारंटाइन निष्पादन** | `L3-quarantined-exec` | डिफ़ॉल्ट रूप से अक्षम; केवल `approvedHookHashes` द्वारा `approved-ask-only`, टाइमआउट पर प्रोसेस-ट्री समाप्ति |

## कॉन्फ़िगरेशन

| कुंजी | प्रकार | डिफ़ॉल्ट | विवरण |
| :--- | :--- | :--- | :--- |
| `autoRegisterDefendScanners` | `boolean` | `true` | `dsh-defend` उपलब्ध होने पर L2 गार्ड्स को सिंक `DefendScanner` के रूप में स्वतः पंजीकृत करें |
| `approvedHookHashes` | `string[]` | `[]` | L3 बाहरी हुक्स के लिए स्पष्ट `sha256:` अलाउलिस्ट (अनुमोदन के बाद भी `approved-ask-only` मोड में) |

## विकास और लाइसेंस

```bash
# सभी यूनिट टेस्ट और 11-भाषा README सिंक जाँच चलाएँ
npm run check
```

- **आवश्यकताएँ**: Node `^24.22.3 || >=26.13.1`, DSH `^0.4.1-alpha.1`
- **घोषित अनुमतियाँ**: `fs:read`, `defend:scanner`
- **लाइसेंस**: [Apache-2.0](LICENSE)
