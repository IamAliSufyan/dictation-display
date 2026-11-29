# dictation-display

Voice dictation writes your speech in whatever script the dictation engine guesses, and that isn't
always a script you read. If you speak Urdu, for example, macOS dictation often writes it in Hindi
(Devanagari) script. The words are yours, but the writing isn't. This mod changes how your own
messages are drawn on screen: in your language's script, or translated into a language you choose.

It is **display only**. Claude still receives, and the session still stores, exactly the text your
dictation produced. Only what you see changes.

## What it does

- **Shows your dictated messages in the language you pick.** If a message is already in that
  language but written in another script, it is transliterated word for word. Otherwise it is
  translated into clear, natural text, with filler words, false starts and repeats dropped. Every
  instruction, question and detail is kept. It never summarises and never answers.
- **15 languages:** English, Urdu, Hindi, Arabic, Bengali, Spanish, French, German, Portuguese,
  Russian, Turkish, Indonesian, Chinese (Simplified), Japanese, Korean.
- **A row above the chat box** shows the current language. **Change** opens a picker.
- **Keeps the chat box's suggested next message in English**, and hides a suggestion that can't be
  translated rather than showing it in the wrong script.
- **Gives a new session a short English title** when its first message is dictated in a
  non-Latin script.

## Usage

```
/message-language            # show the current language and list the choices
/message-language urdu       # by English name
/message-language es         # by code
/message-language 日本語      # or by native name
```

Your choice is remembered across sessions.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install dictation-display --marketplace IamAliSufyan/dictation-display
```

Answer `y` to add the marketplace, then pick the user scope so it runs in every session.
From a shell instead:

```
claude plugin install dictation-display --marketplace IamAliSufyan/dictation-display
```

In the Claude desktop app: click **+** next to the prompt box, then **Plugins** → **Add marketplace**
with `IamAliSufyan/dictation-display`, then **Add plugin**. Restart the app afterwards.

## License

MIT

## What it costs

One Haiku call, at low effort, per distinct dictated message. Each result is cached, so redraws,
scrolling back and later sessions cost nothing extra. A message is skipped with no model call when:

- it is already written in the chosen language's script;
- it is mostly Latin letters;
- it is longer than 3,000 characters;
- it isn't your own message (notifications, messages from other sessions, system text).

If a conversion fails, or comes back still in the original script, your message is shown as it was.

## Limits

A message is only converted when it is dictated in a **non-Latin script** (Devanagari, Arabic,
Bengali, Cyrillic, Chinese, Japanese or Korean script). A message dictated in Latin letters, such
as Spanish shown in English, is left as it is.
