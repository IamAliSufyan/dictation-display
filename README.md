<p align="center">
  <img src=".claude-plugin/icon.png" alt="dictation-display icon" width="128" height="128">
</p>

<h1 align="center">dictation-display</h1>

<p align="center">
  <b>A Claude Code plugin (mod) that shows your voice-dictated messages in the language you read.</b><br>
  Fixes dictation written in the wrong script, or translates it and cleans it up, in 15 languages.
</p>

<p align="center">
  <img alt="Claude Code plugin" src="https://img.shields.io/badge/Claude%20Code-plugin-D97757">
  <img alt="Languages" src="https://img.shields.io/badge/languages-15-4F46E5">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-0EA5A4">
</p>

---

## Why

Voice dictation (speech-to-text) writes your speech in whatever script the dictation engine guesses,
and that isn't always a script you can read. Urdu speakers, for example, often get their messages
written in Hindi (Devanagari) script. Scroll back through a Claude Code session and you can't read
your own instructions.

**dictation-display** changes how your own messages are drawn in Claude Code: in your language's
script, or translated into the language you choose. It is **display only**. Claude still receives
exactly what you dictated, so your instructions are never changed.

## Examples

Both examples start from the same message, dictated in Urdu. macOS dictation typed it in Hindi
(Devanagari) script. The output is the plugin's real output from Claude Haiku.

### Hindi-script dictation, shown in English

![Hindi-script dictation on the left, the same message shown in clear English on the right](assets/example-en.png)

> **Dictation typed:** अच्छा, तो जो लॉगिन पेज है ना, उसमें अ, जब मैं पासवर्ड ग़लत डालता हूँ तो एरर मैसेज शो ही नहीं होता, शो ही नहीं होता, तो उसको फ़िक्स कर दो और उसका एक टेस्ट भी लिख दो।
>
> **You see:** So the login page, when I enter a wrong password, the error message just doesn't show. It doesn't show at all. Fix it, and also write a test for it.

The filler "अ" is dropped. The instruction, the bug and the request for a test are all kept.

### Urdu dictated in Hindi script, shown in Urdu script

![Urdu dictated in Hindi script on the left, the same message in Urdu script on the right](assets/example-ur.png)

> **Dictation typed:** अच्छा, तो जो लॉगिन पेज है ना, उसमें अ, जब मैं पासवर्ड ग़लत डालता हूँ तो एरर मैसेज शो ही नहीं होता, शो ही नहीं होता, तो उसको फ़िक्स कर दो और उसका एक टेस्ट भी लिख दो।
>
> **You see:** اچھا، تو جو لاگ ان پیج ہے نا، اس میں جب میں غلط پاس ورڈ ڈالتا ہوں تو ایرر میسج شو ہی نہیں ہوتا۔ اسے ٹھیک کر دو اور اس کا ایک ٹیسٹ بھی لکھ دو۔

In both cases Claude receives the original dictated text. Only the display changes.

## Features

- **Right script:** a message already in your language but written in another script is
  transliterated word for word (for example, Urdu written in Hindi script becomes Urdu script).
- **Translation and clean-up:** a message in another language is translated into clear, natural
  text. Filler words, false starts and repeats are dropped. Every instruction, question and detail
  is kept, and nothing is summarised.
- **15 languages:** English, Urdu, Hindi, Arabic, Bengali, Spanish, French, German, Portuguese,
  Russian, Turkish, Indonesian, Chinese (Simplified), Japanese, Korean.
- **Language picker** in a row above the chat box, plus a `/message-language` slash command.
- **English suggestions and titles:** the chat box's suggested next message, and new session
  titles, stay in English instead of the dictated script.
- **Cheap and private:** one small Haiku call per message, cached. It never sends system text,
  messages from other sessions, or long pastes to the model.
- **Works everywhere Claude Code runs:** the Claude desktop app, the terminal, and mobile through
  Remote Control.

## Install

In a Claude Code terminal session:

```
/plugin install dictation-display --marketplace IamAliSufyan/dictation-display
```

Answer `y` to add the marketplace, then pick the user scope so it runs in every session.

From a shell:

```
claude plugin install dictation-display --marketplace IamAliSufyan/dictation-display
```

In the Claude desktop app: click **+** next to the prompt box, then **Plugins** → **Add marketplace**
with `IamAliSufyan/dictation-display`, then **Add plugin**. Restart the app afterwards.

## Usage

```
/message-language            # show the current language and list the choices
/message-language urdu       # by English name
/message-language es         # by code
/message-language 日本語      # or by native name
```

Or click **Change** in the "Dictation:" row above the chat box. Your choice is remembered across
sessions.

## How it works

1. When you send a message, the mod checks which script it is written in.
2. If it is already in your chosen language's script, nothing happens and it costs nothing.
3. Otherwise Claude Haiku (low effort) rewrites it for display, and the result is cached.
4. Your message row in the transcript is redrawn with the result. The text Claude received is
   unchanged.

If a conversion fails, your message is shown exactly as it was.

## FAQ

**Why is my Urdu dictation written in Hindi script?**
Spoken Urdu and Hindi sound almost the same, so speech-to-text engines often pick Hindi
(Devanagari). This plugin shows those messages in Urdu script, or in English, on screen.

**Does it change what Claude receives?**
No. It only changes how your message is displayed. Claude gets your original dictated text.

**Does it work with dictation in English letters, like Spanish?**
Not yet. Only messages dictated in a non-Latin script (Devanagari, Arabic, Bengali, Cyrillic,
Chinese, Japanese or Korean) are converted.

**What does it cost?**
One Claude Haiku call at low effort per distinct dictated message. Results are cached, so
scrolling back or reopening a session costs nothing.

## License

MIT
