# dsh-agent-lang

[![Awesome DSH Plugin](https://awesome-dsh-plugin.com/badge.svg)](https://awesome-dsh-plugin.com)

[简体中文](README.md) | English | [日本語](README_JA.md) | [한국어](README_KO.md)

> Agent language control — three independently configured channels for [DeepSeek Harness (DSH)](https://www.npmjs.com/package/@deepseek-ai/dsh) model output: **tool-call descriptions** (including PTC mode's `run_code` `description`, the call card title), **model thinking**, and **replies** — each follows the GUI language, forces a fixed language, or turns off, with one-click sync-all / off-all shortcuts. By default only the descriptions channel is on.

## Why

Every tool call in DSH carries a required `description` argument that is displayed verbatim as the call's UI label. The tool schemas describe that field with English wording and English examples ("5-10 words … Examples: 'Count TODO markers…'"), so models default to English descriptions regardless of the GUI language.

This plugin changes only the PROMPT side: one global dynamic runtime-context directive states the GUI's display language and applies the configured language rules to tool-call descriptions, model thinking, and user-facing replies independently. No preset, persona, or tool schema is modified — those are deployment-owned assets an upgrade overwrites anyway.

## Coverage

| Mode / preset | Supported | Notes |
|---|---|---|
| `ptc` (Agent Mode, formerly `code`) | ✅ | Web / Desktop default mode; `run_code`'s `description` included |
| `standard` (Legacy mode, formerly Standard mode) | ✅ | Off by default; enable under Settings → Session modes → Advanced settings |
| User presets (incl. `ptc-cordis`, dsh-gitbash-shell variants, an explicitly declared custom `cordis`, etc.) | ✅ | Host-plane registration covers every unsealed preset in the process |
| Agent-Team teammates / ordinary subagents | ✅ **on by default** | Teammate and subagent requests carry the same directive; Settings can switch to "main agent only". Side conversations (`origin: side`) and rewinds (`origin: rewind`) are user-facing and not treated as subagents. A **forked** teammate still inherits the main agent's completed-turn history snapshot (which carries the directive already committed there) — no switch rewrites history |
| `chat` (Chat mode) | ❌ (by design) | Its persona is `complete: true` and suppresses runtime context, sealing the prompt; its own `latest-reminder` only records the Host process language and does not control the three channels |
| `minimal` (Minimal mode) | ❌ (by design) | Hidden by default; minimal mounts a complete persona and suppresses runtime context — its prompt is sealed against every late contributor; no prompt-level plugin can reach it |

The built-in Creation mode (`cordis`) is removed: without an explicitly declared custom preset of that id, `cordis` is an alias of `standard` (Legacy mode); an explicit custom `cordis` declaration is used as a user preset.

## How it works

- **Detection order** (auto mode): the explicit Settings → General → Language choice > the browser-reported active locale. **English is a regular target too**: some models mix languages inside thinking/replies, and an explicit English directive pins them; only a fully undetected language injects nothing.
- **Channel**: `systemPrompt.context()` — the same per-request runtime-context snapshot as the sandbox/approval policies, rendered near the end of each request so recency beats the English tool-schema guidance. A GUI language switch takes effect on the very next request.
- **Settings card**: the Plugins panel → this plugin's bundle detail page hosts the card (the keyed `plugins.bundle.config` seat, key `dsh-agent-lang`; under the Plugins page's dual-column navigation it renders on the bundle detail page). It reads this plugin's row `Config` and the `locale` row through `configForms`; switch behavior (follow GUI language / force a BCP 47 tag — pick from the dropdown or type one, e.g. `zh`, `ja` / off) and inspect the detection chain.

## Install

```bash
dsh plugin --profile web add dsh-agent-lang
```

Plain JS, no build step, no installed dependencies (schemastery is a peer resolved through the profile). Restart DSH after installing.

## Verify

1. Install, restart DSH, open the Web GUI (browser language or setting on Chinese);
2. The current profile's `cordis.patch.yml` user layer gains `- id: agent-lang` and `config.uiLocale: zh` once a page loaded;
3. Any new session: tool-call descriptions come out in Chinese;
4. Switch the GUI language in Settings → General — descriptions switch on the next request;
5. Plugins panel → this plugin's bundle detail page → Language Control: pick `ja` from the force-language dropdown (or type any tag), or switch the channel off.

## Version compatibility

**Supports dsh >= 0.2.2-rc.1**: one codebase serves the 0.2.2, 0.3.0, and 0.4 lines; their host contracts match, so no runtime version probing is needed. The current real-host verification baseline is 0.4.1-alpha.1; historical per-line verification records are in CHANGELOG.

- There is one settings surface: the row `Config` (row id `agent-lang`) plus the client `configForms`; the `get` / `set` / `unset` contract of `configForms.get('agent-lang')` and `get('locale')` is the same on every supported host line.
- Every `Config` field declares `.volatile()`; the browser half writes only `uiLocale`, while the card writes `mode` / `forceLocale` / `thinkMode` / `outMode` / `subagents`. `.volatile()` requires schemastery 3.19.0, so both peer and dev floors are `^3.19.0`.
- The `systemPrompt.context()` contract is unchanged (`PromptContext` is still `{ name, order, text, interpolate, required }`). The current `CONTEXT_ORDERS` order is `WORKING_DIRECTORY 100` / `OTHER_DIRECTORIES 105` / `SANDBOX_POLICY 110` / `APPROVAL_POLICY 115` / `SUBAGENT_DELEGATION 120` / `HARNESS_SOURCE 200` / `WEB_SURFACE 210` / `PLUGIN_CLIS 220`; order 130 is still free. The injected text is BCP47-validated and sets `interpolate: false`, so `{{...}}` interpolation cannot apply.
- `plugins.bundle.config` is still a keyed seat with `key` equal to the package name `dsh-agent-lang`; under the dual-column Plugins navigation it still renders on the bundle detail page, between the description and the rows. The `locale.register` / `getSnapshot` / `locale/change` contract, the `{ agent }` payloads of `agent/created` / `agent/disposed`, and `ctx.agents.list()` are unchanged.
- Subagent classification is authoritative on `session.header.origin`: `subagent` is a delegated child, while `side` and `rewind` are user-facing conversations that carry `parentSession` but are not narrowed by the "main agent only" switch. Only headers without an `origin` fall back to `delegationDepth > 0` / `parentSession`.
- Card chrome uses the official design tokens (radius / focus ring) directly, with no old-literal fallbacks; the page card itself has no card-level collapsible header (its sections still fold with a text `▸`). All 21 dictionaries still ship.
- The client half is a hand-written ModuleLoader bundle that only requires the baseline `react` module; all three `dsh.client.inject` package names (`@deepseek-ai/dsh-client-locale` / `@deepseek-ai/dsh-client-ui-slots` / `@deepseek-ai/dsh-client-ui-settings`) are valid on each line.
- The compatibility gate is decided solely by `engines.dsh >=0.2.2-rc.1` (`app-boot` ignores peers when `engines.dsh` exists); `peerDependencies["@deepseek-ai/dsh"]` mirrors it and stays optional so package managers never auto-install a prerelease-only host. No ceiling. `engines.node` stays `>=24.9.0`; the host process enforces its own Node requirement.

## Relation to dsh's description-first tool wording (complementary, zero conflict)

The `bash` / `pwsh` tool schemas carry the "Provide `description` before `command` in the arguments" guidance, so the UI renders an arrived description already during a call's preparing phase. This is orthogonal to this plugin and complementary:

- **the host owns the order**: nudging the model to send the description first, so the preparing-phase card has a title to render;
- **this plugin owns the language**: the same runtime-context directive decides which language those descriptions (preparing-phase titles included) are written in.

The official English example wording in the schemas is unchanged, so the "Chinese UI, English descriptions" gap is still this plugin's description channel to close. The channel is global and keys off the call's `description` argument, independent of tool-list churn. Re-verified against dsh 0.4.1-alpha.1: the `systemPrompt.context` signature is unchanged, `CONTEXT_ORDERS` is WORKING_DIRECTORY 100 / OTHER_DIRECTORIES 105 / SANDBOX_POLICY 110 / APPROVAL_POLICY 115 / SUBAGENT_DELEGATION 120 / HARNESS_SOURCE 200 / WEB_SURFACE 210 / PLUGIN_CLIS 220, and order 130 still sits between `SUBAGENT_DELEGATION 120` and `HARNESS_SOURCE 200`.

## Known limits

- `chat` and `minimal` are sealed by design (see table).
- Without a browser page (pure CLI deployments) only the explicit choice is detectable.
- The GUI language is one global value; the most recently loaded page's report wins.
- Subagents / workflow models see the directive by default too (their descriptions are user-facing as well); the card's subagent switch can narrow it to the main agent only. Side conversations (`origin: side`) and rewinds (`origin: rewind`) are user-facing conversations, not delegated subagents, so the switch never withholds the directive from them. Two boundaries: (1) a forked subagent inherits the main agent's committed prefix, and the switch does not rewrite that history; (2) external providers with their own prompt (codex / claude-code / acp / sdk) and the sealed `minimal` / `chat` prompts never pass through the host `systemPrompt`, so the switch does not affect them.

## License

MIT
