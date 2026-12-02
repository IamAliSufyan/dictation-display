import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { LangCode } from '../types'

// Display only: rewrites how your own dictated messages are drawn. What Claude
// receives and what the session stores stay exactly as dictated.

const COMMAND = 'message-language'

type Script = 'latin' | 'arabic' | 'devanagari' | 'bengali' | 'cyrillic' | 'han' | 'kana' | 'hangul'

const SCRIPTS: Record<Script, RegExp> = {
  latin: /[A-Za-zÀ-ɏ]/g,
  arabic: /[؀-ۿݐ-ݿ]/g,
  devanagari: /[ऀ-ॿ]/g,
  bengali: /[ঀ-৿]/g,
  cyrillic: /[Ѐ-ӿ]/g,
  han: /[一-鿿]/g,
  kana: /[぀-ヿ]/g,
  hangul: /[가-힯ᄀ-ᇿ]/g,
}

type Lang = { name: string; native: string; scripts: Script[]; hint?: string }

// One line per language: adding a language is adding a line.
const LANGS: Record<LangCode, Lang> = {
  en: {
    name: 'English', native: 'English', scripts: ['latin'],
    hint: 'Hindi and Urdu are not English: translate them into English words. Never reply in Roman Urdu or Roman Hindi (Hindustani written in Latin letters).',
  },
  ur: {
    name: 'Urdu', native: 'اردو', scripts: ['arabic'],
    hint: 'Urdu is often dictated in Hindi (Devanagari) script; spell it as an Urdu speaker would (e.g. मसला → مسئلہ, ज़रूरत → ضرورت).',
  },
  hi: { name: 'Hindi', native: 'हिन्दी', scripts: ['devanagari'] },
  ar: { name: 'Arabic', native: 'العربية', scripts: ['arabic'] },
  bn: { name: 'Bengali', native: 'বাংলা', scripts: ['bengali'] },
  es: { name: 'Spanish', native: 'Español', scripts: ['latin'] },
  fr: { name: 'French', native: 'Français', scripts: ['latin'] },
  de: { name: 'German', native: 'Deutsch', scripts: ['latin'] },
  pt: { name: 'Portuguese', native: 'Português', scripts: ['latin'] },
  ru: { name: 'Russian', native: 'Русский', scripts: ['cyrillic'] },
  tr: { name: 'Turkish', native: 'Türkçe', scripts: ['latin'] },
  id: { name: 'Indonesian', native: 'Bahasa Indonesia', scripts: ['latin'] },
  zh: { name: 'Chinese (Simplified)', native: '中文', scripts: ['han'] },
  ja: { name: 'Japanese', native: '日本語', scripts: ['han', 'kana'] },
  ko: { name: 'Korean', native: '한국어', scripts: ['hangul'] },
}

const CODES = Object.keys(LANGS) as LangCode[]

/** A language code from a code, an English name or a native name; earlier versions saved 'urdu' / 'english'. */
const toCode = (raw: unknown): LangCode | null => {
  if (typeof raw !== 'string') return null
  const s = raw.trim().toLowerCase()
  return CODES.find(c => c === s || LANGS[c].name.toLowerCase() === s || LANGS[c].native.toLowerCase() === s) ?? null
}

const lang = atom({ plugin: 'dictation-display', key: 'mode' } as const, 'en' as LangCode)
const picking = atom({ plugin: 'dictation-display', key: 'isPicking' } as const, false)

const count = (text: string, s: Script) => (text.match(SCRIPTS[s]) ?? []).length

/** The script most of the letters in `text` are written in. */
const dominant = (text: string): { script: Script; letters: number } => {
  let best: Script = 'latin'
  let n = 0
  for (const s of Object.keys(SCRIPTS) as Script[]) {
    const c = count(text, s)
    if (c > n) { best = s; n = c }
  }
  return { script: best, letters: n }
}

// Only the person's own dictation is ever sent to the model: never the engine's
// framing (system reminders, peer messages), nor long pastes, logs or summaries.
const MAX_CHARS = 3000
const FRAMING = /<([a-z][a-z0-9-]*)\b[^>]*>[\s\S]*?<\/\1>/gi
// Origins that are never the person's own words. Rows with `from` or `task` are skipped too.
const OTHER_ORIGINS = new Set([
  'task-notification', 'scheduled-trigger', 'peer', 'peer-send-message', 'projects-relay',
  'channel', 'plugin', 'observer', 'observer-activity', 'coordinator', 'auto-continuation',
])
const isOwn = (kind: string) => !OTHER_ORIGINS.has(kind)

/** The dictated text inside `raw`, or null: short, and mostly in a non-Latin script. */
export const dictated = (raw: string): string | null => {
  const text = raw.replace(FRAMING, '').trim()
  if (!text || text.length > MAX_CHARS) return null
  const { script, letters } = dominant(text)
  // Mostly a non-Latin script: a dictated message, not English text that quotes some.
  return script !== 'latin' && letters >= 2 && letters >= count(text, 'latin') ? text : null
}

/** The dictated text in `raw` when it is not already in the target language's script. */
const toConvert = (raw: string, target: LangCode): string | null => {
  const text = dictated(raw)
  return text && !LANGS[target].scripts.includes(dominant(text).script) ? text : null
}

// Common Hindi/Urdu words: a reply full of them is Roman Urdu, not English.
const HINDUSTANI = new Set(('hai hain kar karo karna raha rahi rahe tha thi mein ko ka ki ke nahi nahin aur yeh ye woh wo ' +
  'kya bhi jo hum mujhe usko isko accha acha achha theek kuch abhi hamara hamari humare tum lagta hoga sabse jab').split(' '))
export const isRomanHindustani = (text: string) => {
  const words = text.toLowerCase().match(/[a-z]+/g) ?? []
  const hits = words.filter(w => HINDUSTANI.has(w)).length
  return hits >= 3 && hits / words.length > 0.15
}

/** A reply fit to show: not empty, not still in the source script, and English that is really English. */
const isGood = (code: LangCode, text: string, out: string) =>
  !!out && dominant(out).script !== dominant(text).script && !(code === 'en' && isRomanHindustani(out))

const NON_LATIN = /[^\u0000-ɏ -⁯₠-⃏←-⇿─-➿︀-️\u{1F000}-\u{1FAFF}]/u

const systemFor = (code: LangCode) => {
  const l = LANGS[code]
  return `You rewrite a dictated message for display in ${l.name} (${l.native}).
Voice dictation may have written it in the wrong script for the speaker's language.
- If the message is already in ${l.name}, only written in another script, transliterate it: keep the exact same words, spelled the way a ${l.name} speaker writes them.
- Otherwise translate it into clear, natural ${l.name}. It is spoken, so drop filler words, false starts and accidental repeats, and say a repeated point once. Keep every instruction, question and detail, in the speaker's own voice.
${l.hint ? `${l.hint}\n` : ''}Leave code, file paths, URLs and numbers unchanged. Do not answer the message.
Reply with the rewritten message only.`
}

const SUGGEST_SYSTEM = `You rewrite a short suggested next message into plain, natural English.
Keep its meaning and keep it short.
Leave code, file paths, slash commands and numbers unchanged.
Reply with the English text only, nothing else.`

const TITLE_SYSTEM = `Write a short English title (2 to 6 words) for a work session that starts with the message below.
The message may be in any language or script, possibly dictated in the wrong script.
Use plain English words only, Title Case, no quotes, no trailing punctuation.
Reply with the title only.`

// One conversion per distinct text and language, shared by the submit hook and every redraw.
const pending = new Map<string, Promise<string | null>>()

const keyOf = (code: LangCode, text: string) => {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0
  return `${code}3:${h.toString(36)}:${text.length}`
}

const convert = ($: EngineInterface, code: LangCode, text: string): Promise<string | null> => {
  const id = `${code}\n${text}`
  const known = pending.get(id)
  if (known) return known
  const job = (async () => {
    const key = keyOf(code, text)
    const saved = (await $.store.get(key)) as { from: string; to: string } | undefined
    if (saved && saved.from === text) return saved.to
    // A second try when the first reply fails or is unfit (empty, wrong script, Roman Urdu).
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await $.model.complete({
        model: 'haiku',
        system: systemFor(code),
        prompt: text,
        effort: 'low',
        maxTokens: Math.min(8000, 256 + text.length * 3),
        timeoutMs: 25000,
      })
      const out = r.isAnswered ? r.text.trim() : ''
      if (!isGood(code, text, out)) continue
      await $.store.set(key, { from: text, to: out })
      return out
    }
    return null
  })()
  pending.set(id, job)
  // A failed attempt may be retried on a later redraw.
  job.then(v => { if (v === null) pending.delete(id) }, () => pending.delete(id))
  return job
}

const label = (code: LangCode) =>
  LANGS[code].native === LANGS[code].name ? LANGS[code].name : `${LANGS[code].name} (${LANGS[code].native})`

const choose = async ($: EngineInterface, code: LangCode) => {
  await update($, lang, () => code)
  await $.store.set('mode', code)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'Choose the language your dictated messages are shown in',
      argumentHint: 'language name or code, e.g. english, urdu, es',
    })
    const saved = await $.store.get('mode')
    const code = toCode(saved === 'english' ? 'en' : saved === 'urdu' ? 'ur' : saved)
    if (code) await update($, lang, () => code)
    // One-time clean-up of conversions saved before the dictation filter existed.
    if (!(await $.store.get('purged-v1'))) {
      for (const key of await $.store.keys()) {
        const v = (await $.store.get(key)) as { from?: unknown } | undefined
        if (v && typeof v.from === 'string' && dictated(v.from) !== v.from) await $.store.delete(key)
      }
      await $.store.set('purged-v1', true)
    }
    // One-time clean-up of English conversions that came back as Roman Urdu.
    if (!(await $.store.get('purged-v2'))) {
      for (const key of await $.store.keys()) {
        if (!key.startsWith('en')) continue
        const v = (await $.store.get(key)) as { from?: unknown; to?: unknown } | undefined
        if (v && typeof v.to === 'string' && typeof v.from === 'string' && !isGood('en', v.from, v.to)) await $.store.delete(key)
      }
      await $.store.set('purged-v2', true)
    }
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    const arg = e.args.trim()
    const list = CODES.map(c => `${c}  ${label(c)}`).join('\n')
    if (!arg) {
      return { text: `Dictated messages show in ${label(await read($, lang))}.\nChoose one with /${COMMAND} <name or code>:\n${list}` }
    }
    const code = toCode(arg)
    if (!code) return { text: `"${arg}" is not one of the languages:\n${list}` }
    await choose($, code)
    return { text: `Your dictated messages now show in ${label(code)}.` }
  }).catch(() => ({ text: 'Could not change the message language.' }))

  // The prompt box's dim next-message suggestion: always shown in English.
  on('prompt.suggest', async ($, e, next) => {
    // Already in Latin letters: show as is, no model call.
    if (!NON_LATIN.test(e.text)) return next(e)
    const r = await $.model.complete({
      model: 'haiku',
      system: SUGGEST_SYSTEM,
      prompt: e.text,
      effort: 'low',
      maxTokens: 400,
      timeoutMs: 15000,
    })
    const out = r.isAnswered ? r.text.trim() : ''
    if (out && !NON_LATIN.test(out)) return next({ ...e, text: out })
    // Could not translate: hide it rather than show it in another script.
    return { isShown: false }
  })

  // A new session's title is always English: on the first prompt, when it is
  // dictated in a non-Latin script, give the session a short English title.
  on('classic.UserPromptSubmit', async ($, e, next) => {
    const result = await next(e)
    const isFirst = !e.session_title
    if (!isFirst || (e.source && e.source !== 'user' && e.source !== 'sdk')) return result
    if (result.sessionTitle && !NON_LATIN.test(result.sessionTitle)) return result
    const text = dictated(e.prompt)
    if (!text) return result
    const r = await $.model.complete({
      model: 'haiku',
      system: TITLE_SYSTEM,
      prompt: text,
      effort: 'low',
      maxTokens: 40,
      timeoutMs: 10000,
    })
    const title = r.isAnswered ? r.text.trim().replace(/^["'`]+|["'`.]+$/g, '').slice(0, 80) : ''
    if (!title || NON_LATIN.test(title)) return result
    return { ...result, sessionTitle: title }
  }).catch(($, e, next) => next(e))

  // Start converting as soon as you press Enter, without delaying the turn.
  on('prompt.submit', async ($, e, next) => {
    if (e.command || e.isMeta || !isOwn(e.origin.kind)) return next(e)
    const code = await read($, lang)
    const text = toConvert(e.text, code)
    if (!text) return next(e)
    const job = convert($, code, text).catch(() => null)
    const result = await next(e)
    await job
    return result
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'UserMessage' }, async ($, e, next) => {
    const { origin, from, task } = e.props
    if (from || task || !isOwn(origin.kind)) return next(e)
    const code = await read($, lang)
    const text = toConvert(e.props.text, code)
    if (!text) return next(e)
    const shown = await convert($, code, text).catch(() => null)
    if (!shown) return next(e)
    return next({ ...e, props: { ...e.props, text: shown } })
  })

  // A row above the chat box: the current language, and a picker that opens on
  // "Change". Drawn on every surface (desktop, terminal, mobile).
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const current = await read($, lang)
    const { Box, Button, Text } = $.ui.resolve(e)
    if (!(await read($, picking))) {
      return (
        <Box>
          <Text dimColor>Dictation: {label(current)} </Text>
          <Button key="change" label="Change" onPress={() => update($, picking, () => true)} />
        </Box>
      )
    }
    // Rows laid out here rather than by wrapping: a wrapped row of Buttons
    // overlaps the next on the desktop, where a Button is taller than a line.
    const close = () => update($, picking, () => false)
    const items = [
      ...CODES.map(c => ({
        key: `lang-${c}`,
        label: c === current ? `• ${LANGS[c].native}` : LANGS[c].native,
        onPress: async () => { await choose($, c); await close() },
      })),
      { key: 'close', label: 'Close', onPress: close },
    ]
    const rows: (typeof items)[] = []
    let row: typeof items = []
    let used = 0
    for (const item of items) {
      const width = [...item.label].reduce((n, ch) => n + (/[⺀-鿿가-힯]/.test(ch) ? 2 : 1), 0) + 6
      if (used + width > e.props.bodyColumns && row.length) { rows.push(row); row = []; used = 0 }
      row.push(item)
      used += width
    }
    rows.push(row)
    return (
      <Box flexDirection="column" rowGap={1}>
        <Text dimColor>Show my dictated messages in:</Text>
        {rows.map((row, i) => (
          <Box key={`row-${i}`} columnGap={1}>
            {row.map(item => <Button key={item.key} label={item.label} onPress={item.onPress} />)}
          </Box>
        ))}
      </Box>
    )
  })
}
