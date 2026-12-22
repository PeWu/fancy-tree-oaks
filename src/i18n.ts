/**
 * Localization strings, default settings, and OAKS settings schema for Fancy Tree.
 */

import type { SettingsSchema, SettingsValues } from '@oaksjs/plugin';

/** Localized UI strings (Polish when locale starts with `pl`, English otherwise). */
export const I18N = {
  en: {
    sectionTitle: 'Fancy Tree options',
    descendantGens: 'Descendant generations',
    colorScheme: 'Color scheme',
    colorGen: 'By generation',
    colorSex: 'By sex',
    colorNone: 'Monochrome',
    fitView: 'Fit',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    resetRoot: 'Show chart for this person',
    selectedPerson: 'Selected person',
    chartAriaLabel: 'Fancy Tree',
    printTitle: 'Fancy Tree',
    loading: 'Loading family tree…',
    chartLimit: 'Some branches were omitted at the chart limit. Reduce generations in settings.',
    notReady: 'No chart is available to export.',
    partialNotice: 'Only part of this tree was loaded. Double-click a person to load more.',
    empty: 'No people to display.',
    loadError: 'Could not load family tree data.',
    dismiss: 'Dismiss',
    unknownPerson: 'N.N.',
  },
  pl: {
    sectionTitle: 'Opcje ozdobnego drzewa',
    descendantGens: 'Pokolenia potomków',
    colorScheme: 'Kolorystyka',
    colorGen: 'Według pokoleń',
    colorSex: 'Według płci',
    colorNone: 'Monochromatyczna',
    fitView: 'Dopasuj',
    zoomIn: 'Powiększ',
    zoomOut: 'Pomniejsz',
    resetRoot: 'Ustaw jako osobę główną',
    selectedPerson: 'Wybrana osoba',
    chartAriaLabel: 'Ozdobne drzewo',
    printTitle: 'Ozdobne drzewo',
    loading: 'Wczytywanie drzewa…',
    chartLimit:
      'Pominięto część gałęzi z powodu limitu wykresu. Zmniejsz liczbę pokoleń w ustawieniach.',
    notReady: 'Brak wykresu do wyeksportowania.',
    partialNotice: 'Wczytano tylko część drzewa. Kliknij dwukrotnie osobę, aby wczytać więcej.',
    empty: 'Brak osób do wyświetlenia.',
    loadError: 'Nie udało się wczytać danych drzewa.',
    dismiss: 'Zamknij',
    unknownPerson: 'N.N.',
  },
} as const;

export type Strings = (typeof I18N)[keyof typeof I18N];

/** Returns localized UI strings for the given BCP-47 locale tag. */
export function tr(locale: string): Strings {
  return locale.toLowerCase().startsWith('pl') ? I18N.pl : I18N.en;
}

/** Clamps `descendantGenerations` to `[1, 8]` with a fallback of `4`. */
export function clampDescendantGenerations(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 4;
  return Math.min(8, Math.max(1, Math.round(n)));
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
