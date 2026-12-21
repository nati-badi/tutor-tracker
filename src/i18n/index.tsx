import { createContext, useContext, type ReactNode } from 'react';
import type { Language } from '../db/types';
import { getItemDisplayName } from '../logic/settingsRules';
import { am } from './am';
import { en } from './en';

export type TranslationKey = keyof typeof am;
export type TranslationParams = Record<string, string | number>;

const dictionaries: Record<Language, Record<TranslationKey, string>> = {
  am,
  en,
};

export function translate(
  lang: Language,
  key: TranslationKey,
  params?: TranslationParams,
): string {
  const template = dictionaries[lang][key] ?? dictionaries.am[key];
  if (!params) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (_, name: string) =>
    params[name] !== undefined ? String(params[name]) : `{${name}}`,
  );
}

export function getLocalizedName(
  item: { name?: string | null; nameAm?: string; nameEn?: string },
  lang: Language,
): string {
  return getItemDisplayName(item, lang);
}

interface I18nContextValue {
  lang: Language;
  t: (key: TranslationKey, params?: TranslationParams) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'am',
  t: (key, params) => translate('am', key, params),
});

export function I18nProvider({
  lang,
  children,
}: {
  lang: Language;
  children: ReactNode;
}) {
  const value: I18nContextValue = {
    lang,
    t: (key, params) => translate(lang, key, params),
  };
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
