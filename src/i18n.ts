/**
 * Localization strings, default settings, and OAKS settings schema for Fancy Tree.
 */

import type { SettingsSchema, SettingsValues } from '@oaksjs/plugin';

/** Localized UI strings (Polish when locale starts with `pl`, English otherwise). */
export const I18N = {
  en: {
    sectionTitle: 'Fancy Tree Options',
    descendantGens: 'Descendant Generations',
    colorScheme: 'Color Scheme',
    colorGen: 'By Generation',
    colorSex: 'By Sex',
    colorNone: 'Monochrome',
    fitView: 'Fit',
    resetRoot: 'Center on Selected',
    partialNotice: 'Showing a bounded neighborhood around the root person (remote data source).',
    empty: 'No family members to display.',
  },
  pl: {
    sectionTitle: 'Opcje ozdobnego drzewa',
    descendantGens: 'Pokolenia potomków',
    colorScheme: 'Kolorystyka',
    colorGen: 'Według pokoleń',
    colorSex: 'Według płci',
    colorNone: 'Monochromatyczna',
    fitView: 'Dopasuj',
    resetRoot: 'Ustaw jako korzeń',
    partialNotice: 'Wyświetlanie ograniczonego sąsiedztwa wokół osoby głównej (źródło zdalne).',
    empty: 'Brak osób do wyświetlenia.',
  },
} as const;

export type Strings = (typeof I18N)[keyof typeof I18N];

/** Returns localized UI strings for the given BCP-47 locale tag. */
export function tr(locale: string): Strings {
  return locale.startsWith('pl') ? I18N.pl : I18N.en;
}

/** Default plugin settings matching `buildSettingsSchema`. */
export const DEFAULT_SETTINGS: SettingsValues = {
  descendantGenerations: 4,
  colorScheme: 'generation',
};

/** Builds the OAKS settings panel schema localized for the active shell locale. */
export function buildSettingsSchema(locale: string): SettingsSchema {
  const s = tr(locale);
  return {
    sections: [
      {
        id: 'fancy',
        title: s.sectionTitle,
        fields: [
          {
            key: 'descendantGenerations',
            type: 'number',
            label: s.descendantGens,
            min: 1,
            max: 8,
            step: 1,
            default: 4,
          },
          {
            key: 'colorScheme',
            type: 'select',
            label: s.colorScheme,
            default: 'generation',
            options: [
              { value: 'generation', label: s.colorGen },
              { value: 'sex', label: s.colorSex },
              { value: 'none', label: s.colorNone },
            ],
          },
        ],
      },
    ],
  };
}
