import { expect, test } from 'claude-code/testing'

const ROW = { plugin: 'dictation-display', surface: 'desktop', component: 'UserMessage' } as const
const BAND = { plugin: 'dictation-display', surface: 'desktop', component: 'AbovePrompt' } as const
const BAND_PROPS = { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 6, bodyColumns: 80 } as never
const USAGE = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }

type Body = Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>
type On = Parameters<Body>[1]
type Engine = Parameters<Body>[0]

/** A store held in memory, so the plugin's $.store calls have somewhere to go. */
const memoryStore = (on: On, initial: Record<string, unknown> = {}) => {
  const saved = new Map<string, unknown>(Object.entries(initial))
  on('store.get', (_, e) => ({ value: saved.get(e.key) }))
  on('store.set', (_, e) => (saved.set(e.key, e.value), { value: undefined }))
  on('store.keys', () => ({ value: [...saved.keys()] }))
  on('store.delete', (_, e) => (saved.delete(e.key), { value: undefined }))
  return saved
}

/** The model answers `reply`; returns the system prompts and prompts it was sent. */
const fakeModel = (on: On, reply: string) => {
  const calls: { system: string; prompt: string }[] = []
  on('model.complete', (_, e) => (
    calls.push({ system: String(e.system), prompt: String(e.prompt) }),
    { value: { isAnswered: true, text: reply, usage: USAGE } }
  ))
  return calls
}

/** Captures the text each message row is drawn with; register it before the test's first $ call. */
const captureRows = (on: On) => {
  const drawn: string[] = []
  on('ui.render', { component: 'UserMessage' }, (_, e, next) => (drawn.push(e.props.text), next(e)))
  return drawn
}

/** Draws one message row and returns the text it was drawn with. */
const drawRow = async ($: Engine, drawn: string[], text: string, kind = 'composer') => {
  const ui = await $.ui.mount({ ...ROW, props: { text, origin: { kind }, isExpanded: true } as never })
  await ui.unmount()
  return drawn.at(-1)
}

const setLanguage = ($: Engine, args: string) => $.command.run({ command: 'message-language', args } as never)

test('by default a Devanagari message is shown in English', async ($, on) => {
  const rows = captureRows(on)
  memoryStore(on)
  const calls = fakeModel(on, 'My problem is this')
  expect(await drawRow($, rows, 'मेरा मसला ये है')).toBe('My problem is this')
  expect(calls[0]?.system).toContain('display in English')
})

test('after /message-language urdu a Devanagari message is shown in Urdu script', async ($, on) => {
  const rows = captureRows(on)
  const saved = memoryStore(on)
  const calls = fakeModel(on, 'میرا مسئلہ یہ ہے')
  await setLanguage($, 'urdu')
  expect(saved.get('mode')).toBe('ur')
  expect(await drawRow($, rows, 'मेरा मसला ये है')).toBe('میرا مسئلہ یہ ہے')
  expect(calls[0]?.system).toContain('display in Urdu')
})

test('a language can be chosen by code or native name', async ($, on) => {
  const saved = memoryStore(on)
  await setLanguage($, 'es')
  expect(saved.get('mode')).toBe('es')
  await setLanguage($, '日本語')
  expect(saved.get('mode')).toBe('ja')
})

test('with no argument the command lists the languages; an unknown one is refused', async ($, on) => {
  const saved = memoryStore(on)
  expect(JSON.stringify(await setLanguage($, ''))).toContain('ur  Urdu')
  expect(JSON.stringify(await setLanguage($, 'klingon'))).toContain('not one of the languages')
  expect(saved.get('mode')).toBeUndefined()
})

test('a message already in the chosen language script is left alone, at no cost', async ($, on) => {
  const rows = captureRows(on)
  memoryStore(on)
  const calls = fakeModel(on, 'unused')
  await setLanguage($, 'arabic')
  expect(await drawRow($, rows, 'مرحبا كيف حالك')).toBe('مرحبا كيف حالك')
  expect(await drawRow($, rows, 'Keep English')).toBe('Keep English')
  expect(calls.length).toBe(0)
})

test('a reply still in the source script is rejected', async ($, on) => {
  const rows = captureRows(on)
  memoryStore(on)
  fakeModel(on, 'Привет мир')
  expect(await drawRow($, rows, 'Привет мир')).toBe('Привет мир')
})

test('a system reminder in a message is never sent to the model', async ($, on) => {
  const rows = captureRows(on)
  memoryStore(on)
  const calls = fakeModel(on, 'My problem')
  const reminder = '<system-reminder>\nThe user started this session in a scratch workspace. ' + 'x'.repeat(4000) + '\n</system-reminder>\n'
  await drawRow($, rows, reminder + 'मेरा मसला')
  expect(calls.map(c => c.prompt)).toEqual(['मेरा मसला'])
})

test('long pastes, mostly-English text and peer messages are not converted', async ($, on) => {
  const rows = captureRows(on)
  memoryStore(on)
  const calls = fakeModel(on, 'x')
  await drawRow($, rows, 'मेरा '.repeat(1000))
  await drawRow($, rows, 'Below is a conversation log from a coding session. User said: मेरा मसला')
  await drawRow($, rows, 'मेरा मसला ये है', 'peer')
  expect(calls.length).toBe(0)
})

test('a suggestion in Latin letters is shown as is, with no model call', async ($, on) => {
  const shown: string[] = []
  const calls = fakeModel(on, 'unused')
  on('prompt.suggest', (_, e) => (shown.push(e.text), { isShown: true }))
  await $.prompt.suggest({ text: 'run the tests', origin: { kind: 'suggestion' } })
  expect(shown).toEqual(['run the tests'])
  expect(calls.length).toBe(0)
})

test('a Hindi suggestion is shown in English', async ($, on) => {
  const shown: string[] = []
  fakeModel(on, 'Check it')
  on('prompt.suggest', (_, e) => (shown.push(e.text), { isShown: true }))
  await $.prompt.suggest({ text: 'चेक करो', origin: { kind: 'suggestion' } })
  expect(shown).toEqual(['Check it'])
})

test('a suggestion that cannot be translated is hidden', async ($, on) => {
  const shown: string[] = []
  on('model.complete', () => ({ value: { isAnswered: false, reason: 'empty-reply', usage: USAGE } }))
  on('prompt.suggest', (_, e) => (shown.push(e.text), { isShown: true }))
  await $.prompt.suggest({ text: 'चेक करो', origin: { kind: 'suggestion' } })
  expect(shown).toEqual([])
})

test('a session started in Hindi script gets an English title', async ($, on) => {
  fakeModel(on, 'Build Simple To-Do App')
  on('classic.UserPromptSubmit', () => ({}))
  const first = await $.classic.UserPromptSubmit({ prompt: 'मुझे टू-डू ऐप बनाना है', source: 'user' } as never)
  expect(first.sessionTitle).toBe('Build Simple To-Do App')
  const later = await $.classic.UserPromptSubmit({ prompt: 'और बटन ऐड करो', source: 'user', session_title: 'मेरा टाइटल' } as never)
  expect(later.sessionTitle).toBeUndefined()
})

test('the row above the chat box shows the language and its picker changes it', async ($, on) => {
  const saved = memoryStore(on)
  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface, props: BAND_PROPS })
    expect(JSON.stringify(await ui.find({ type: 'Text' }))).toContain('Dictation:')
    await ui.press({ key: 'change' })
    await ui.press({ key: 'lang-ur' })
    expect(saved.get('mode')).toBe('ur')
    expect(JSON.stringify(await ui.find({ type: 'Text' }))).toContain('Dictation: Urdu')
    await ui.press({ key: 'change' })
    await ui.press({ key: 'lang-en' })
    expect(saved.get('mode')).toBe('en')
    await ui.unmount()
  }
})

test('a Roman Urdu reply in English mode is rejected and asked again', async ($, on) => {
  const rows = captureRows(on)
  memoryStore(on)
  const replies = ['Accha, mujhe ye kaam karna hai aur jaldi karna hai', 'Okay, I need to do this quickly']
  let n = 0
  on('model.complete', () => ({ value: { isAnswered: true, text: replies[n++] ?? '', usage: USAGE } }))
  expect(await drawRow($, rows, 'अच्छा, मुझे ये काम करना है')).toBe('Okay, I need to do this quickly')
  expect(n).toBe(2)
})

test('a failed call is tried a second time', async ($, on) => {
  const rows = captureRows(on)
  memoryStore(on)
  let n = 0
  on('model.complete', () => (n++ === 0
    ? { value: { isAnswered: false, reason: 'timeout', usage: USAGE } }
    : { value: { isAnswered: true, text: 'Check it', usage: USAGE } }) as never)
  expect(await drawRow($, rows, 'चेक करो')).toBe('Check it')
})

test('a message reloaded without an origin stamp is still converted', async ($, on) => {
  const rows = captureRows(on)
  memoryStore(on)
  fakeModel(on, 'Fix this permanently')
  expect(await drawRow($, rows, 'इसको परमानेंटली फिक्स करो', 'unclassified')).toBe('Fix this permanently')
})

test('Roman Urdu saved by an earlier version is cleared at start', async ($, on) => {
  const saved = memoryStore(on, {
    'en3:a:1': { from: 'अच्छा', to: 'Accha, ye kaam karna hai aur jaldi karo' },
    'en3:b:1': { from: 'ठीक', to: 'Okay, that works now.' },
  })
  on('command.register', () => ({ value: undefined }) as never)
  on('session.start', (_, e) => e as never)
  await $.session.start({ cwd: '/tmp' } as never)
  expect(saved.has('en3:a:1')).toBe(false)
  expect(saved.has('en3:b:1')).toBe(true)
})
