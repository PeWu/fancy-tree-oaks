import { describe, expect, it } from 'vitest';
import manifest from '../../manifest.json';
import {
  buildSettingsSchema,
  clampDescendantGenerations,
  DEFAULT_SETTINGS,
  I18N,
  normalizeTreeStyle,
  resolveLocale,
  SUPPORTED_LOCALES,
  tr,
} from '../i18n.js';

const PLACEHOLDER_RE = /\{\{?[^}]+\}?\}/g;
const EXPECTED_LOCALES = [
  'bg',
  'cs',
  'de',
  'en',
  'es',
  'fi',
  'fr',
  'hu',
  'it',
  'nl',
  'pl',
  'pt',
  'ru',
  'sv',
  'uk',
] as const;

describe('i18n and manifest parity', () => {
  it('supports all 15 expected locales', () => {
    expect([...SUPPORTED_LOCALES].sort()).toEqual([...EXPECTED_LOCALES]);
    expect(Object.keys(I18N).sort()).toEqual([...EXPECTED_LOCALES]);
  });

  it('has exact key parity, non-empty strings, and matching placeholders with en', () => {
    const enKeys = Object.keys(I18N.en).sort();
    for (const locale of SUPPORTED_LOCALES) {
      const strings = I18N[locale];
      expect(Object.keys(strings).sort()).toEqual(enKeys);
      for (const key of enKeys as Array<keyof typeof I18N.en>) {
        expect(strings[key].trim().length, `${locale}.${key} should be non-empty`).toBeGreaterThan(
          0,
        );
        const enPlaceholders = I18N.en[key].match(PLACEHOLDER_RE)?.sort() ?? [];
        const localePlaceholders = strings[key].match(PLACEHOLDER_RE)?.sort() ?? [];
        expect(localePlaceholders, `${locale}.${key} placeholders`).toEqual(enPlaceholders);
      }
    }
  });

  it('matches titles and field limits in manifest.json for every locale', () => {
    expect(I18N.en.chartAriaLabel).toBe(manifest.title);
    expect(I18N.en.printTitle).toBe(manifest.title);
    expect(manifest.title.length).toBeLessThanOrEqual(120);
    expect(manifest.description.length).toBeLessThanOrEqual(500);

    const locales = manifest.locales as Record<string, { title: string; description: string }>;
    for (const locale of SUPPORTED_LOCALES) {
      if (locale === 'en') continue;
      const entry = locales[locale];
      expect(entry, `manifest.locales.${locale} missing`).toBeDefined();
      expect(entry.title.length).toBeGreaterThan(0);
      expect(entry.title.length).toBeLessThanOrEqual(120);
      expect(entry.description.length).toBeGreaterThan(0);
      expect(entry.description.length).toBeLessThanOrEqual(500);
      expect('readme' in entry).toBe(false);
      expect(I18N[locale].chartAriaLabel).toBe(entry.title);
      expect(I18N[locale].printTitle).toBe(entry.title);
    }
  });

  it('resolves all 15 locales cleanly by primary subtag and falls back to English otherwise', () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(resolveLocale(locale)).toBe(locale);
      expect(resolveLocale(locale.toUpperCase())).toBe(locale);
      expect(resolveLocale(` ${locale}-XX `)).toBe(locale);
      expect(resolveLocale(`${locale}_XX.UTF-8`)).toBe(locale);
      expect(resolveLocale(`${locale}@variant`)).toBe(locale);
      expect(tr(locale)).toBe(I18N[locale]);
      expect(tr(`${locale.toUpperCase()}-region`)).toBe(I18N[locale]);
    }

    expect(resolveLocale(undefined)).toBe('en');
    expect(resolveLocale('')).toBe('en');
    expect(resolveLocale('   ')).toBe('en');
    expect(resolveLocale('ja-JP')).toBe('en');
    expect(resolveLocale('zh_CN')).toBe('en');
    expect(resolveLocale('toString')).toBe('en');
    expect(resolveLocale('constructor')).toBe('en');
    expect(tr('ja-JP')).toBe(I18N.en);
  });

  it('clamps descendantGenerations to [1, 8] with fallback 4', () => {
    expect(clampDescendantGenerations(undefined)).toBe(4);
    expect(clampDescendantGenerations('invalid')).toBe(4);
    expect(clampDescendantGenerations(Number.NaN)).toBe(4);
    expect(clampDescendantGenerations(Number.POSITIVE_INFINITY)).toBe(4);
    expect(clampDescendantGenerations(0)).toBe(1);
    expect(clampDescendantGenerations(-3)).toBe(1);
    expect(clampDescendantGenerations(12)).toBe(8);
    expect(clampDescendantGenerations(5.6)).toBe(6);
    expect(clampDescendantGenerations(3)).toBe(3);
  });

  it('provides N.N. fallback label for unnamed people in all locales', () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(I18N[locale].unknownPerson).toBe('N.N.');
    }
  });

  it('normalizes treeStyle to classic or botanical with fallback classic', () => {
    expect(normalizeTreeStyle('botanical')).toBe('botanical');
    expect(normalizeTreeStyle('classic')).toBe('classic');
    expect(normalizeTreeStyle(undefined)).toBe('classic');
    expect(normalizeTreeStyle('unknown')).toBe('classic');
  });

  it('keeps buildSettingsSchema defaults aligned with DEFAULT_SETTINGS', () => {
    const schema = buildSettingsSchema('en');
    const fields = schema.sections.flatMap((s) => s.fields);
    const byKey = new Map(fields.map((f) => [f.key, f]));

    expect(fields[0]?.key).toBe('treeStyle');
    expect(byKey.get('treeStyle')?.default).toBe(DEFAULT_SETTINGS.treeStyle);
    expect(byKey.get('descendantGenerations')?.default).toBe(
      DEFAULT_SETTINGS.descendantGenerations,
    );
    expect(byKey.get('colorScheme')?.default).toBe(DEFAULT_SETTINGS.colorScheme);
  });
});
