/**
 * dsh-agent-lang — host half (plain JavaScript, no build step).
 *
 * One global dynamic runtime-context entry (`systemPrompt.context`) carries the
 * language rules for up to three channels: tool-call descriptions (the call's
 * UI label; for PTC mode the `run_code` `description`), model thinking, and
 * user-facing replies. A channel can follow the GUI language, force a fixed
 * BCP 47 tag, or stay off. The plugin changes only the prompt side: no preset,
 * persona, tool schema, or shipped file is modified.
 *
 * context() carries the directive in the per-request runtime-context snapshot,
 * the same layer as the sandbox and approval policies. It renders after the tool
 * schemas, so it overrides their English wording. The entry is evaluated at
 * every assembly, so a settings edit or GUI language change lands on the next
 * request. A scoped entry with the same name shadows the global entry (see the
 * audience wiring in apply()).
 *
 * COVERAGE: the context is registered on the HOST plane, so every agent preset
 * that does not seal its own prompt merges it — the built-in ptc (Agent Mode)
 * and standard (Legacy mode), user presets (including an explicitly declared
 * custom `cordis`), and the presets materialized by companion plugins
 * (dsh-ptc-cordis-preset's ptc-cordis, the gitbash variants from
 * dsh-gitbash-shell). `minimal` and `chat` mount a complete persona and
 * suppress runtime context, so their prompt is sealed against every late
 * contributor and no prompt-level plugin reaches them; that is by design.
 *
 * HOW the language is detected per channel (priority order, resolved at every
 * assembly):
 *
 *   1. channel mode 'off'   → contribute nothing for that channel.
 *   2. channel mode 'force' → the channel's locale, if it is a valid BCP 47 tag;
 *                             otherwise fall through to the auto chain.
 *   3. channel mode 'auto':
 *        a. the durable `locale.preference` the built-in locale plugin owns
 *           (Settings → General → Language — the user's explicit choice); read
 *           only here, never written by this plugin;
 *        b. the `uiLocale` field of this plugin's own row Config (`agent-lang`),
 *           written by the browser half: the locale runtime's active locale,
 *           which covers the "user never picked a language" case (browser
 *           navigator match) that leaves no trace in Host settings;
 *        c. neither → contribute nothing (no language detected: zero prompt
 *           noise).
 *
 * Defaults: tool-call descriptions follow the GUI language; thinking and replies
 * are off. English is a regular target language, not an absence signal.
 *
 * SETTINGS: the row Config is the only settings surface. The profile patch
 * stores values under the row id `agent-lang`; fields arrive as Volatile refs
 * and are read through `valueOf` at every assembly. The built-in locale
 * preference is read from `settings.describe()`. The browser half reports the
 * active locale into `uiLocale` and renders the Plugins-page bundle
 * configuration card.
 */

export const name = 'dsh-agent-lang'

/**
 * No hard services: `systemPrompt` is injected locally inside apply(); `settings`
 * and `agents` are optional reads through ctx.get(). A missing systemPrompt
 * skips the context; missing optional services leave the global entry serving
 * whatever agents are present.
 */
export const inject = []


/**
 * The built-in locale plugin's durable namespace, read-only here:
 * `locale.preference` is the user's explicit language choice. While the user
 * never picked one it is absent, which delegates to the browser; the client
 * half reports that active locale into this plugin's own row Config instead.
 */
const LOCALE_NAMESPACE = 'locale'

/** Runtime-context identity (globally unique; duplicates throw). */
const CONTEXT_NAME = 'agent-lang:ui-language'

/**
 * Slot after the centrally allocated CONTEXT_ORDERS entries (WORKING_DIRECTORY
 * 100, OTHER_DIRECTORIES 105, SANDBOX_POLICY 110, APPROVAL_POLICY 115,
 * SUBAGENT_DELEGATION 120; then HARNESS_SOURCE 200, WEB_SURFACE 210,
 * PLUGIN_CLIS 220): the language fact reads as a runtime policy like its
 * neighbors. 130 is free in every supported host's CONTEXT_ORDERS table; pick
 * a different free number if that table grows past 130.
 */
const CONTEXT_ORDER = 130

/** Same grammar as the built-in locale ids (BCP 47-style). */
const BCP47 = /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/u

/** Accepted `mode` values. */
const MODE_PATTERN = /^(auto|off|force)$/

/**
 * Deferred, NOT a static peer import: an unresolvable schemastery would make
 * the Loader skip this whole row silently (no host half, no client bundle,
 * every host log green). Keeping the import deferred lets the language
 * directive still work when the row Config surface is absent. The browser
 * card may then render as unavailable and the uiLocale report is best-effort;
 * the Loader awaits this module, so `Config` is defined before read.
 */
let Schema = null
try {
  Schema = (await import('@deepseek-ai/schemastery')).default
} catch (error) {
  console.warn(
    '[dsh-agent-lang] @deepseek-ai/schemastery is not resolvable here; the row Config surface is absent'
    + ' (the language directive and the browser card do not depend on it): '
    + (error && error.message || String(error)),
  )
}

/**
 * Row Config is the settings surface. The profile patch stores the values under
 * the row id `agent-lang`; every editable field is declared volatile so a write
 * lands without remounting the plugin. Absent (undefined) when schemastery is
 * unresolvable: cordis then passes the row config through unvalidated and the
 * card loses its form controls, instead of the whole row disappearing.
 */
export const Config = Schema === null ? undefined : Schema.object({
  // Browser-reported active GUI locale; the client half writes ONLY this
  // field, so user-configured modes/locales survive every report.
  uiLocale: Schema.string().pattern(BCP47).required(false).volatile(),
  // ── channel: tool-call descriptions.
  mode: Schema.string().pattern(MODE_PATTERN).default('auto').volatile(),
  forceLocale: Schema.string().pattern(BCP47).required(false).volatile(),
  // ── channel: model thinking. Defaults OFF: reasoning language can affect
  // quality, so the model's natural behavior stays until the user opts in.
  thinkMode: Schema.string().pattern(MODE_PATTERN).default('off').volatile(),
  thinkLocale: Schema.string().pattern(BCP47).required(false).volatile(),
  // ── channel: user-facing replies. Defaults OFF: the untouched behavior is
  // "reply in the language the user typed in".
  outMode: Schema.string().pattern(MODE_PATTERN).default('off').volatile(),
  outLocale: Schema.string().pattern(BCP47).required(false).volatile(),
  // ── audience: do teammates / subagents carry the same directive?
  // Defaults TRUE: a teammate writing tool descriptions in another language is
  // exactly as visible in the UI as the main agent doing it. `false` withholds
  // the contribution from delegated child agents (Agent Team members,
  // `subagent`/`spawn_teammate` children at any nesting depth) while the main
  // agent and user-facing conversations (side chats, rewinds) keep it.
  subagents: Schema.boolean().default(true).volatile(),
})

/**
 * Read one Config value: Config fields arrive as Volatile refs; a
 * Config=undefined row or a test fixture may pass a plain value.
 * @param {unknown} value - a resolved Config field.
 * @returns {unknown} the current plain value.
 */
export function valueOf(value) {
  return value && typeof value.get === 'function' ? value.get() : value
}

/**
 * Normalize the `subagents` switch. Anyone who never touched it gets the
 * default TRUE, and only an explicit false (boolean or the string a
 * hand-edited profile patch may carry) withholds the directive from children
 * — an unreadable value must never silently narrow the plugin's coverage.
 * @param {unknown} value - the resolved `subagents` field.
 * @returns {boolean} whether child agents (teammates / subagents) get the directive.
 */
export function subagentsEnabled(value) {
  if (value === false || value === 'false') return false
  return true
}

/**
 * Whether one session header describes a delegated child (an Agent Team member
 * or any other subagent). `origin` is authoritative when present: 'subagent' is
 * a delegated child, while 'side' (side conversation) and 'rewind' are
 * user-facing conversations that also record a parentSession but are not
 * delegated children. A positive numeric `delegationDepth` also marks a child;
 * with no origin, a non-null `parentSession` is the fallback marker for older,
 * restored, or foreign child headers.
 * @param {object|null|undefined} header - `agent.session.header`.
 * @returns {boolean} true for a delegated child session.
 */
export function isSubagentHeader(header) {
  if (!header || typeof header !== 'object') return false
  if (header.origin === 'side' || header.origin === 'rewind') return false
  if (header.origin === 'subagent') return true
  if (typeof header.delegationDepth === 'number' && header.delegationDepth > 0) return true
  return header.parentSession !== undefined && header.parentSession !== null
}

/**
 * The text one assembly contributes. The switch only narrows child coverage:
 * the main agent keeps its directive, and a child is withheld one when the
 * user turned `subagents` off. Everything else (channel modes, language
 * priority, empty-when-undetected) delegates to buildChannelDirectives.
 * @param {object} input - `{ isChild, enabled }` plus the builder's inputs.
 * @returns {string} the directive text, or '' when this assembly contributes none.
 */
export function directiveText(input = {}) {
  if (input.isChild === true && input.enabled !== true) return ''
  return buildChannelDirectives(input)
}

/**
 * Language id → the language's own name, as the model should see it.
 * Mirrors the client half's SELF_NAMES table — the two must carry the SAME
 * set (tests/smoke.mjs compares them), so change one and change the other.
 * 'en' rides in the table only to keep the two sets equal: languageSelfName()
 * answers English before it reaches the table.
 */
const LANGUAGE_SELF_NAMES = {
  'en': 'English',
  'zh': '简体中文',
  'zh-hk': '繁體中文(香港)',
  'zh-mo': '繁體中文(澳門)',
  'zh-tw': '繁體中文(台灣)',
  'ja': '日本語',
  'ko': '한국어',
  'ar': 'العربية',
  'de': 'Deutsch',
  'fr': 'Français',
  'hi': 'हिन्दी',
  'id': 'Bahasa Indonesia',
  'it': 'Italiano',
  'nl': 'Nederlands',
  'pl': 'Polski',
  'pt': 'Português',
  'ru': 'Русский',
  'sv': 'Svenska',
  'th': 'ไทย',
  'tr': 'Türkçe',
  'vi': 'Tiếng Việt',
}

const TAG = '[agent-lang]'

// ── pure helpers (exported for tests) ────────────────────────────────────────

/**
 * Resolve the language tool-call descriptions should be written in.
 * @param {object} [input]
 * @param {string} [input.mode] - 'auto' | 'off' | 'force' (default 'auto').
 * @param {string} [input.forceLocale] - forced language for mode 'force'.
 * @param {string} [input.preference] - the built-in locale namespace's
 *   `preference` (user's explicit choice), when present.
 * @param {string} [input.reported] - the browser half's reported active
 *   locale (`uiLocale`), when present.
 * @returns {string | undefined} a language id, or undefined to contribute
 *   nothing (English stays the default behavior).
 */
export function pickDisplayLanguage({ mode = 'auto', forceLocale, preference, reported } = {}) {
  if (mode === 'off') return undefined
  if (mode === 'force' && typeof forceLocale === 'string' && BCP47.test(forceLocale)) {
    return forceLocale
  }
  // 'auto', or 'force' without a valid forceLocale (falls through): the
  // explicit user choice outranks the browser report because the report
  // already resolves navigator fallbacks the user never confirmed.
  if (typeof preference === 'string' && BCP47.test(preference)) return preference
  if (typeof reported === 'string' && BCP47.test(reported)) return reported
  return undefined
}

/**
 * The language's own name for the directive prose. Every language this
 * plugin ships a dictionary for has its self-name here; unknown ids (external
 * language packs) degrade to naming the BCP-47 tag, which models map to the
 * right language reliably.
 * @param {string} id - a language id.
 * @returns {string} the display name to embed in the directive.
 */
export function languageSelfName(id) {
  const key = String(id).toLowerCase()
  if (key === 'en') return 'English'
  if (Object.prototype.hasOwnProperty.call(LANGUAGE_SELF_NAMES, key)) {
    return LANGUAGE_SELF_NAMES[key]
  }
  return `the language with BCP-47 tag "${id}"`
}

/**
 * The ", not in English" override clause — only meaningful when the target
 * language is NOT English. English is a regular target too: some models mix
 * languages inside their thinking/replies, so an explicit English directive
 * pins the language just like any other.
 * @param {string} lang - resolved language id.
 * @returns {string} ', not in English' or '' for English itself.
 */
function notEnglishClause(lang) {
  return lang.toLowerCase() === 'en' ? '' : ', not in English'
}

/**
 * Build the directive text for one language id — one compact paragraph in
 * the runtime-context snapshot style (the snapshot joins entries with blank
 * lines under its own header, so no markdown heading here). Returns '' only
 * when no language was resolved at all: empty context text is filtered at
 * render. English yields an explicit directive (anti language-mixing).
 * @param {string | undefined} lang - resolved language id.
 * @returns {string} the context text ('' = contribute nothing).
 */
export function buildLanguageDirective(lang) {
  if (typeof lang !== 'string' || lang.length === 0) return ''
  const selfName = languageSelfName(lang)
  return `Write tool-call descriptions in ${selfName}${notEnglishClause(lang)}; the English wording in tool schemas is format guidance only, including run_code's \`description\` in PTC mode. `
    + 'Keep descriptions short; identifiers, paths, and commands stay in their original script.'
}

/**
 * Resolve ONE channel's language from its own mode/locale pair plus the
 * shared detection chain. Same rules as {@link pickDisplayLanguage}: off →
 * undefined; force+valid tag → the tag; auto → preference over report.
 * @param {object} [channel]
 * @param {string} [channel.mode] - 'auto' | 'off' | 'force'.
 * @param {string} [channel.locale] - the channel's forced tag.
 * @param {string} [channel.preference] - explicit Settings→General choice.
 * @param {string} [channel.reported] - browser-reported active locale.
 * @returns {string | undefined} the channel's language, or undefined.
 */
export function resolveChannelLanguage({ mode = 'auto', locale, preference, reported } = {}) {
  return pickDisplayLanguage({ mode, forceLocale: locale, preference, reported })
}

/**
 * Build the combined directive text for all three channels (descriptions,
 * thinking, replies) — still ONE compact runtime-context entry. Each enabled
 * channel contributes one sentence; the desc sentence keeps the full
 * schema-override rationale (it fights the hardest against the English tool
 * schemas), while think/output state their rule plainly. Returns '' when no
 * enabled channel resolves to a language.
 * @param {object} input - resolved settings plus the detection chain.
 * @param {string} [input.preference] - explicit user language choice.
 * @param {string} [input.reported] - browser-reported locale.
 * @param {string} [input.descMode] - tool-descriptions channel mode.
 * @param {string} [input.descLocale] - tool-descriptions forced tag.
 * @param {string} [input.thinkMode] - thinking channel mode.
 * @param {string} [input.thinkLocale] - thinking forced tag.
 * @param {string} [input.outMode] - replies channel mode.
 * @param {string} [input.outLocale] - replies forced tag.
 * @returns {string} the context text ('' = contribute nothing).
 */
export function buildChannelDirectives(input = {}) {
  const chain = { preference: input.preference, reported: input.reported }
  // Defaults: an omitted desc channel is auto; omitted think/out channels stay
  // off — an unset optional channel must never start overriding the model.
  const desc = resolveChannelLanguage({ mode: input.descMode ?? 'auto', locale: input.descLocale, ...chain })
  const think = resolveChannelLanguage({ mode: input.thinkMode ?? 'off', locale: input.thinkLocale, ...chain })
  const out = resolveChannelLanguage({ mode: input.outMode ?? 'off', locale: input.outLocale, ...chain })
  if (!desc && !think && !out) return ''
  // One leading supersede clause, then one sentence for the languages —
  // channels sharing a language merge into a single clause; differing
  // languages get one clause each — and the schema-override rationale is
  // appended only while the descriptions channel is enabled (it is the only
  // channel that must beat the English examples baked into tool schemas).
  const names = []
  if (desc) names.push('tool-call descriptions')
  if (think) names.push('internal reasoning (thinking)')
  if (out) names.push('user-facing replies')
  const langs = [desc, think, out].filter(Boolean)
  const distinct = [...new Set(langs.map(id => id.toLowerCase()))]
  let sentence
  if (distinct.length === 1) {
    const all = names.length > 1 ? ' all' : ''
    sentence = `${joinNames(names)} must${all} be written in ${languageSelfName(langs[0])}${notEnglishClause(langs[0])}`
  } else {
    const clauses = []
    if (desc) clauses.push(`tool-call descriptions in ${languageSelfName(desc)}`)
    if (think) clauses.push(`internal reasoning in ${languageSelfName(think)}`)
    if (out) clauses.push(`user-facing replies in ${languageSelfName(out)}`)
    sentence = `Write ${joinNames(clauses)}`
  }
  const parts = [sentence]
  if (desc) {
    parts.push('the English wording in tool schemas is format guidance only, including run_code\'s \`description\` in PTC mode; keep descriptions short, with identifiers, paths, and commands in their original script')
  }
  return `Current language rules supersede earlier language directives. ${parts.join('; ')}.`
}

/** Join 2-3 names/clauses with commas and a final "and" (Oxford). */
function joinNames(items) {
  if (items.length <= 1) return items[0] ?? ''
  if (items.length === 2) return items[0] + ' and ' + items[1]
  return items[0] + ', ' + items[1] + ', and ' + items[2]
}

/** Test surface: constants and pure helpers for helper-level tests. */
export const _internal = {
  LOCALE_NAMESPACE,
  CONTEXT_NAME,
  CONTEXT_ORDER,
  BCP47,
  MODE_PATTERN,
  LANGUAGE_SELF_NAMES,
  pickDisplayLanguage,
  resolveChannelLanguage,
  languageSelfName,
  buildLanguageDirective,
  buildChannelDirectives,
  valueOf,
  subagentsEnabled,
  isSubagentHeader,
  directiveText,
}

// ── plugin ──────────────────────────────────────────────────────────────────

/**
 * Resolve this plugin's current settings (pure helper factory).
 *
 * The row Config IS the surface: fields arrive as Volatile refs, read through
 * `valueOf`. The locale preference is the `locale` entry's live Config form
 * (`settings.describe()` projects every active entry; fresh on every call, no
 * cache to go stale), so the explicit user choice outranks the browser report.
 * @param {object|null|undefined} config - apply()'s resolved Config.
 * @returns {{ own: () => object, preference: (settings: unknown) => unknown }}
 *   readers for the directive's text closure.
 */
function readersOf(config) {
  const own = () => {
    if (!config || typeof config !== 'object') return {}
    return {
      uiLocale: valueOf(config.uiLocale),
      mode: valueOf(config.mode),
      forceLocale: valueOf(config.forceLocale),
      thinkMode: valueOf(config.thinkMode),
      thinkLocale: valueOf(config.thinkLocale),
      outMode: valueOf(config.outMode),
      outLocale: valueOf(config.outLocale),
      subagents: valueOf(config.subagents),
    }
  }
  /** The user's explicit language choice from the locale entry's Config form. */
  const preference = (settings) => {
    try {
      if (!settings || typeof settings.describe !== 'function') return undefined
      const form = settings.describe().find((d) => d && d.ns === LOCALE_NAMESPACE)
      const value = form && form.value
      return value && typeof value.preference === 'string' ? value.preference : undefined
    } catch {
      return undefined
    }
  }
  return { own, preference }
}

/**
 * Wire the feature onto whatever scope mounts this plugin. On the HOST plane
 * (the bundle-patch row) the context entry is GLOBAL: every unsealed agent
 * preset in the process merges it into its per-request assembly.
 * @param {import('@deepseek-ai/cordis').Context} ctx - mounting context.
 * @param {object} [config] - resolved row Config (volatile refs).
 */
export function apply(ctx, config) {
  const log = ctx && ctx.logger && typeof ctx.logger.info === 'function'
    ? (msg) => ctx.logger.info(msg)
    : (msg) => console.log(msg)
  if (!ctx || typeof ctx.inject !== 'function') return

  const readers = readersOf(config)

  /**
   * Resolve the directive for ONE assembly; `isChild` selects the audience
   * (main agent vs a teammate/subagent). Evaluated at every assembly, so a
   * language switch, a mode flip, or the audience switch itself lands on the
   * next request with no restart and no re-registration.
   * @param {object} sctx - the context owning this registration (service reads go through `get`).
   * @param {boolean} isChild - whether this registration serves a child agent.
   * @returns {string} the contribution text, '' when this assembly gets none.
   */
  const textFor = (sctx, isChild) => {
    try {
      // The callback's context declares only 'systemPrompt', so `sctx.settings`
      // is an undeclared-property read that silently resolves undefined.
      // Optional services must go through ctx.get('name'), which needs no
      // inject declaration and returns undefined only when the service is
      // genuinely absent.
      const settings = sctx.get('settings')
      const own = readers.own()
      // Three channels — descriptions, thinking, replies — each independently
      // auto/force/off; disabled channels contribute nothing. The audience
      // switch narrows delegated children only.
      return directiveText({
        isChild,
        enabled: subagentsEnabled(own.subagents),
        preference: readers.preference(settings),
        reported: own.uiLocale,
        descMode: own.mode,
        descLocale: own.forceLocale,
        thinkMode: own.thinkMode,
        thinkLocale: own.thinkLocale,
        outMode: own.outMode,
        outLocale: own.outLocale,
      })
    } catch {
      return ''
    }
  }

  // ── the directive: one global dynamic runtime-context entry, re-evaluated
  // at EVERY assembly so a GUI language switch (or a settings edit) lands on
  // the next request with no restart. GLOBAL is the load-bearing choice: the
  // main agent, every preset, every agent created before this plugin loads,
  // and any delegation path this plugin cannot classify all inherit it, so
  // the audience switch can only ever REMOVE coverage from agents it
  // positively identified as children (never lose it from the main agent).
  try {
    ctx.inject(['systemPrompt'], (pctx) => {
      try {
        pctx.effect(() => pctx.systemPrompt.context({
          name: CONTEXT_NAME,
          order: CONTEXT_ORDER,
          // interpolate: false renders the directive text literally, so prompt
          // variable interpolation cannot misfire on it even though the three
          // language sources are already validated against BCP47.
          interpolate: false,
          text: () => textFor(pctx, false),
        }), 'dsh-agent-lang: ui-language context')
        log(`${TAG} ui-language directive context active (${CONTEXT_NAME})`)
      } catch (error) {
        log(`${TAG} context registration failed: ${error?.message ?? error}`)
      }

      // ── audience: CHILD agents get their own SCOPED entry under the same
      // name. `SystemPrompt` merges the global layer first and lets the scope
      // chain shadow by name (packages/core/scope/src/store.ts `merge()`:
      // "scoped entries shadow global entries with the same name"), so this
      // one entry decides the child's contribution outright: identical text
      // while the switch is on, '' when the user turned it off — the global
      // entry cannot slip past it. Registration rides the CHILD's own context
      // (the canonical per-agent pattern of `file-reference-local`), so it is
      // scoped to that agent and disposed with it; a nested subagent's own
      // scope is nearer than its parent's, so the nearest shadow wins.
      const agents = (() => {
        try {
          return pctx.get('agents')
        } catch {
          return undefined
        }
      })()
      const shadows = new Map()
      const disposeShadow = (agent) => {
        const fiber = shadows.get(agent)
        if (fiber === undefined) return
        shadows.delete(agent)
        try {
          Promise.resolve(fiber.dispose()).catch((error) => {
            log(`${TAG} child context disposal failed: ${error?.message ?? error}`)
          })
        } catch (error) {
          log(`${TAG} child context disposal failed: ${error?.message ?? error}`)
        }
      }
      const installShadow = (agent) => {
        try {
          if (!agent || typeof agent !== 'object' || shadows.has(agent)) return
          const header = agent.session && agent.session.header
          if (!isSubagentHeader(header)) return
          if (!agent.ctx || typeof agent.ctx.inject !== 'function') return
          const fiber = agent.ctx.inject(['systemPrompt'], (sctx) => {
            sctx.systemPrompt.context({
              name: CONTEXT_NAME,
              order: CONTEXT_ORDER,
              interpolate: false,
              text: () => textFor(sctx, true),
            })
          })
          shadows.set(agent, fiber)
          log(`${TAG} child agent joined the audience switch: ${header && header.id ? header.id : 'unknown'}`)
        } catch (error) {
          log(`${TAG} child context registration failed: ${error?.message ?? error}`)
        }
      }
      try {
        // Agents that already exist (a restored session, or a plugin loaded
        // after a child was created) are classified once here.
        if (agents && typeof agents.list === 'function') {
          for (const agent of agents.list()) installShadow(agent)
        }
        // Every new agent, including teammates and nested subagents: the
        // event is scope-tagged, and an untagged listener is admitted globally
        // (`scopeTarget` in packages/core/scope/src/index.ts), which is how
        // sibling plugins observe the whole process.
        pctx.on('agent/created', ({ agent }) => { installShadow(agent) })
        pctx.on('agent/disposed', ({ agent }) => { disposeShadow(agent) })
        pctx.effect(() => () => {
          for (const agent of [...shadows.keys()]) disposeShadow(agent)
        }, 'dsh-agent-lang: child ui-language contexts')
      } catch (error) {
        log(`${TAG} child audience wiring failed: ${error?.message ?? error}`)
      }
    })
  } catch (error) {
    log(`${TAG} systemPrompt inject wiring failed: ${error?.message ?? error}`)
  }
}
