import { describe, expect, it } from 'vitest';
import manifest from '../../manifest.json';
import {
  buildSettingsSchema,
  clampDescendantGenerations,
  DEFAULT_SETTINGS,
  I18N,
  tr,
} from '../i18n.js';

describe('i18n and manifest parity', () => {
  it('matches English and Polish titles in manifest.json', () => {
    expect(I18N.en.chartAriaLabel).toBe(manifest.title);
    expect(I18N.en.printTitle).toBe(manifest.title);
    expect(I18N.pl.chartAriaLabel).toBe(manifest.locales.pl.title);
    expect(I18N.pl.printTitle).toBe(manifest.locales.pl.title);
  });

  it('selects Polish case-insensitively for pl* locales and falls back to English otherwise', () => {
    expect(tr('pl')).toBe(I18N.pl);
    expect(tr('pl-PL')).toBe(I18N.pl);
    expect(tr('PL-pl')).toBe(I18N.pl);
    expect(tr('Pl')).toBe(I18N.pl);
    expect(tr('en')).toBe(I18N.en);
    expect(tr('de-DE')).toBe(I18N.en);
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
    expect(I18N.en.unknownPerson).toBe('N.N.');
    expect(I18N.pl.unknownPerson).toBe('N.N.');
  });

  it('keeps buildSettingsSchema defaults aligned with DEFAULT_SETTINGS', () => {
    const schema = buildSettingsSchema('en');
    const fields = schema.sections.flatMap((s) => s.fields);
    const byKey = new Map(fields.map((f) => [f.key, f]));

    expect(byKey.get('descendantGenerations')?.default).toBe(
      DEFAULT_SETTINGS.descendantGenerations,
    );
    expect(byKey.get('colorScheme')?.default).toBe(DEFAULT_SETTINGS.colorScheme);
  });
});
