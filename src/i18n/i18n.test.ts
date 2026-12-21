import { describe, expect, it } from 'vitest';
import { am } from './am';
import { en } from './en';
import { getLocalizedName, translate } from './index';

describe('i18n', () => {
  it('has the exact same keys in both am.ts and en.ts', () => {
    const amKeys = Object.keys(am).sort();
    const enKeys = Object.keys(en).sort();
    expect(amKeys).toEqual(enKeys);
  });

  it('has non-empty translations for every key in both am.ts and en.ts', () => {
    for (const [key, value] of Object.entries(am)) {
      expect(value.trim().length, `am.${key}`).toBeGreaterThan(0);
    }
    for (const [key, value] of Object.entries(en)) {
      expect(value.trim().length, `en.${key}`).toBeGreaterThan(0);
    }
  });

  it('translates keys and replaces placeholders', () => {
    expect(translate('am', 'nav.home')).toBe('መነሻ');
    expect(translate('en', 'nav.home')).toBe('Home');
    expect(translate('en', 'home.backupDaysAgo', { days: 9 })).toBe(
      'The last backup was 9 days ago. Back up now?',
    );
  });

  it('picks name when set, otherwise nameAm or nameEn depending on language with fallback', () => {
    // Built-in items (name is null/undefined) translate automatically
    expect(getLocalizedName({ name: null, nameAm: 'ማትስ', nameEn: 'Math' }, 'am')).toBe('ማትስ');
    expect(getLocalizedName({ name: null, nameAm: 'ማትስ', nameEn: 'Math' }, 'en')).toBe('Math');
    expect(getLocalizedName({ nameAm: 'ማትስ', nameEn: '' }, 'en')).toBe('ማትስ');
    expect(getLocalizedName({ nameAm: 'ማትስ' }, 'en')).toBe('ማትስ');
    expect(getLocalizedName({ nameAm: '', nameEn: 'Math' }, 'am')).toBe('Math');

    // Custom / edited items (name is set) show exactly as typed in both languages
    expect(getLocalizedName({ name: 'Algebra', nameAm: 'ማትስ', nameEn: 'Math' }, 'am')).toBe('Algebra');
    expect(getLocalizedName({ name: 'Algebra', nameAm: 'ማትስ', nameEn: 'Math' }, 'en')).toBe('Algebra');
    expect(getLocalizedName({ name: 'KG' }, 'am')).toBe('KG');
    expect(getLocalizedName({ name: 'KG' }, 'en')).toBe('KG');
  });

  it('has no label starting with a typed "+" in either language file', () => {
    for (const [key, value] of Object.entries(am)) {
      expect(value.trimStart().startsWith('+'), `am.${key}: ${value}`).toBe(false);
    }
    for (const [key, value] of Object.entries(en)) {
      expect(value.trimStart().startsWith('+'), `en.${key}: ${value}`).toBe(false);
    }
  });

  it('uses "Parent or guardian" wording instead of "Mother" in people labels', () => {
    expect(en['people.parentName']).toContain('Parent or guardian name');
    expect(en['people.parentPhone']).toContain('Parent or guardian phone');
    expect(am['people.parentName']).toContain('ወላጅ ወይም አሳዳጊ');
    expect(am['people.parentPhone']).toContain('ወላጅ ወይም አሳዳጊ');
    expect(en['people.addStudentOptionHint'].toLowerCase()).not.toContain('family');
    expect(am['people.addStudentOptionHint']).not.toContain('ቤተሰብ');
  });

  it('uses "My students" / "የእኔ ተማሪዎች" for the tab and screen title in both languages', () => {
    expect(translate('en', 'nav.people')).toBe('My students');
    expect(translate('en', 'people.title')).toBe('My students');
    expect(translate('am', 'nav.people')).toBe('የእኔ ተማሪዎች');
    expect(translate('am', 'people.title')).toBe('የእኔ ተማሪዎች');
    expect(translate('en', 'home.emptySubtitleNoDemo')).toContain('My students');
    expect(translate('am', 'home.emptySubtitleNoDemo')).toContain('የእኔ ተማሪዎች');
    expect(translate('en', 'nav.settings')).toBe('Settings');
    expect(translate('en', 'settings.title')).toBe('Settings');
    expect(translate('am', 'nav.settings')).toBe('ቅንብር');
    expect(translate('am', 'settings.title')).toBe('ቅንብር');
  });
});
