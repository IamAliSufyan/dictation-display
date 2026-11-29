export type LangCode =
  | 'en' | 'ur' | 'hi' | 'ar' | 'bn' | 'es' | 'fr' | 'de'
  | 'pt' | 'ru' | 'tr' | 'id' | 'zh' | 'ja' | 'ko'

declare module 'claude-code' {
  interface PluginState {
    'dictation-display': { mode: LangCode; isPicking: boolean }
  }
}
