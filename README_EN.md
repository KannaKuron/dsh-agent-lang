# dsh-agent-lang

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

[简体中文](README.md) | English | [日本語](README_JA.md) | [한국어](README_KO.md)

> Choose how DeepSeek Harness describes tool calls. You can read tool descriptions in your own language and still get replies in English.

## Install

**Desktop:** Open Plugins and install `dsh-agent-lang`.

**Web:** Run the following command, then restart DSH:

```bash
dsh plugin --profile web add dsh-agent-lang
```

## Want replies in another language?

Open **Plugins → Language Control**. By default, only **tool descriptions** follow the interface language. Thinking and replies stay as they are.

- To use the interface language for all three, choose **Sync all to GUI**.
- To keep the interface in English and get replies in Japanese, set only the reply language to Japanese.
- To leave teammates and subagents alone, select **Main agent only**.

Changes apply from the next turn. The plugin gives the model language instructions; it doesn’t translate existing messages.

Works in Agent mode, Legacy mode, and custom presets that accept these instructions. Chat mode, Minimal mode, and external agents with their own prompts are unaffected.

---

[Release notes](https://github.com/KannaKuron/dsh-agent-lang/releases) · [Report an issue](https://github.com/KannaKuron/dsh-agent-lang/issues) · [MIT](LICENSE)
