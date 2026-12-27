/**
 * Localization strings, default settings, and OAKS settings schema for Fancy Tree.
 */

import type { SettingsSchema, SettingsValues } from '@oaksjs/plugin';

const en = {
  sectionTitle: 'Fancy Tree options',
  treeStyle: 'Tree style',
  styleClassic: 'Classic',
  styleBotanical: 'Botanical',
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
} as const;

export type Strings = Readonly<Record<keyof typeof en, string>>;

/** Supported UI locales (alphabetical). */
export const SUPPORTED_LOCALES = [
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

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

/** Localized UI strings for all supported locales. */
export const I18N: Readonly<Record<SupportedLocale, Strings>> = {
  bg: {
    sectionTitle: 'Опции за декоративно дърво',
    treeStyle: 'Стил на дървото',
    styleClassic: 'Класически',
    styleBotanical: 'Ботанически',
    descendantGens: 'Поколения потомци',
    colorScheme: 'Цветова схема',
    colorGen: 'По поколения',
    colorSex: 'По пол',
    colorNone: 'Монохромна',
    fitView: 'Побери',
    zoomIn: 'Увеличи',
    zoomOut: 'Намали',
    resetRoot: 'Покажи диаграмата за това лице',
    selectedPerson: 'Избрано лице',
    chartAriaLabel: 'Декоративно дърво',
    printTitle: 'Декоративно дърво',
    loading: 'Зареждане на родословното дърво…',
    chartLimit:
      'Някои клонове бяха пропуснати поради ограничението на диаграмата. Намалете поколенията в настройките.',
    notReady: 'Няма налична диаграма за експортиране.',
    partialNotice:
      'Заредена е само част от това дърво. Щракнете двукратно върху лице, за да заредите още.',
    empty: 'Няма лица за показване.',
    loadError: 'Неуспешно зареждане на данните за родословното дърво.',
    dismiss: 'Затвори',
    unknownPerson: 'N.N.',
  },
  cs: {
    sectionTitle: 'Možnosti ozdobného stromu',
    treeStyle: 'Styl stromu',
    styleClassic: 'Klasický',
    styleBotanical: 'Botanický',
    descendantGens: 'Generace potomků',
    colorScheme: 'Barevné schéma',
    colorGen: 'Podle generace',
    colorSex: 'Podle pohlaví',
    colorNone: 'Monochromatické',
    fitView: 'Přizpůsobit',
    zoomIn: 'Přiblížit',
    zoomOut: 'Oddálit',
    resetRoot: 'Zobrazit strom pro tuto osobu',
    selectedPerson: 'Vybraná osoba',
    chartAriaLabel: 'Ozdobný strom',
    printTitle: 'Ozdobný strom',
    loading: 'Načítání rodokmenu…',
    chartLimit:
      'Některé větve byly vynechány kvůli limitu grafu. Snižte počet generací v nastavení.',
    notReady: 'K exportu není k dispozici žádný graf.',
    partialNotice:
      'Byla načtena pouze část tohoto stromu. Dvojitým kliknutím na osobu načtete další.',
    empty: 'Žádné osoby k zobrazení.',
    loadError: 'Nepodařilo se načíst data rodokmenu.',
    dismiss: 'Zavřít',
    unknownPerson: 'N.N.',
  },
  de: {
    sectionTitle: 'Zierbaum-Optionen',
    treeStyle: 'Baumstil',
    styleClassic: 'Klassisch',
    styleBotanical: 'Botanisch',
    descendantGens: 'Nachkommengenerationen',
    colorScheme: 'Farbschema',
    colorGen: 'Je Generation',
    colorSex: 'Nach Geschlecht',
    colorNone: 'Monochrom',
    fitView: 'Einpassen',
    zoomIn: 'Vergrößern',
    zoomOut: 'Verkleinern',
    resetRoot: 'Diagramm für diese Person anzeigen',
    selectedPerson: 'Ausgewählte Person',
    chartAriaLabel: 'Zierbaum',
    printTitle: 'Zierbaum',
    loading: 'Stammbaum wird geladen…',
    chartLimit:
      'Einige Zweige wurden aufgrund des Diagrammlimits ausgelassen. Verringern Sie die Generationen in den Einstellungen.',
    notReady: 'Kein Diagramm zum Exportieren verfügbar.',
    partialNotice:
      'Nur ein Teil dieses Baums wurde geladen. Doppelklicken Sie auf eine Person, um mehr zu laden.',
    empty: 'Keine Personen zum Anzeigen.',
    loadError: 'Stammbaumdaten konnten nicht geladen werden.',
    dismiss: 'Schließen',
    unknownPerson: 'N.N.',
  },
  en,
  es: {
    sectionTitle: 'Opciones de árbol decorativo',
    treeStyle: 'Estilo del árbol',
    styleClassic: 'Clásico',
    styleBotanical: 'Botánico',
    descendantGens: 'Generaciones de descendientes',
    colorScheme: 'Esquema de colores',
    colorGen: 'Por generación',
    colorSex: 'Por sexo',
    colorNone: 'Monocromo',
    fitView: 'Ajustar',
    zoomIn: 'Acercar',
    zoomOut: 'Alejar',
    resetRoot: 'Mostrar gráfico para esta persona',
    selectedPerson: 'Persona seleccionada',
    chartAriaLabel: 'Árbol decorativo',
    printTitle: 'Árbol decorativo',
    loading: 'Cargando árbol genealógico…',
    chartLimit:
      'Se omitieron algunas ramas al alcanzar el límite del gráfico. Reduce las generaciones en la configuración.',
    notReady: 'No hay ningún gráfico disponible para exportar.',
    partialNotice:
      'Solo se cargó una parte de este árbol. Haz doble clic en una persona para cargar más.',
    empty: 'No hay personas para mostrar.',
    loadError: 'No se pudieron cargar los datos del árbol genealógico.',
    dismiss: 'Cerrar',
    unknownPerson: 'N.N.',
  },
  fi: {
    sectionTitle: 'Koristellun sukupuun asetukset',
    treeStyle: 'Puun tyyli',
    styleClassic: 'Klassinen',
    styleBotanical: 'Kasvitieteellinen',
    descendantGens: 'Jälkeläissukupolvet',
    colorScheme: 'Väriteema',
    colorGen: 'Sukupolven mukaan',
    colorSex: 'Sukupuolen mukaan',
    colorNone: 'Yksivärinen',
    fitView: 'Sovita',
    zoomIn: 'Lähennä',
    zoomOut: 'Loitonna',
    resetRoot: 'Näytä kaavio tälle henkilölle',
    selectedPerson: 'Valittu henkilö',
    chartAriaLabel: 'Koristeltu sukupuu',
    printTitle: 'Koristeltu sukupuu',
    loading: 'Ladataan sukupuuta…',
    chartLimit: 'Osa haaroista jätettiin pois kaaviorajan vuoksi. Vähennä sukupolvia asetuksissa.',
    notReady: 'Vietävää kaaviota ei ole saatavilla.',
    partialNotice: 'Vain osa tästä puusta ladattiin. Kaksoisnapsauta henkilöä ladataksesi lisää.',
    empty: 'Ei näytettäviä henkilöitä.',
    loadError: 'Sukupuun tietoja ei voitu ladata.',
    dismiss: 'Sulje',
    unknownPerson: 'N.N.',
  },
  fr: {
    sectionTitle: 'Options de l’arbre ornemental',
    treeStyle: 'Style d’arbre',
    styleClassic: 'Classique',
    styleBotanical: 'Botanique',
    descendantGens: 'Générations de descendants',
    colorScheme: 'Jeu de couleurs',
    colorGen: 'Par génération',
    colorSex: 'Par sexe',
    colorNone: 'Monochrome',
    fitView: 'Ajuster',
    zoomIn: 'Agrandir',
    zoomOut: 'Réduire',
    resetRoot: 'Afficher l’arbre pour cette personne',
    selectedPerson: 'Personne sélectionnée',
    chartAriaLabel: 'Arbre ornemental',
    printTitle: 'Arbre ornemental',
    loading: 'Chargement de l’arbre généalogique…',
    chartLimit:
      'Certaines branches ont été omises à la limite du graphique. Réduisez le nombre de générations dans les paramètres.',
    notReady: 'Aucun graphique n’est disponible pour l’exportation.',
    partialNotice:
      'Seule une partie de cet arbre a été chargée. Double-cliquez sur une personne pour en charger davantage.',
    empty: 'Aucune personne à afficher.',
    loadError: 'Impossible de charger les données de l’arbre généalogique.',
    dismiss: 'Fermer',
    unknownPerson: 'N.N.',
  },
  hu: {
    sectionTitle: 'Díszes családfa beállításai',
    treeStyle: 'Fa stílusa',
    styleClassic: 'Klasszikus',
    styleBotanical: 'Botanikai',
    descendantGens: 'Leszármazotti generációk',
    colorScheme: 'Színséma',
    colorGen: 'Generáció szerint',
    colorSex: 'Nem szerint',
    colorNone: 'Monokróm',
    fitView: 'Illesztés',
    zoomIn: 'Nagyítás',
    zoomOut: 'Kicsinyítés',
    resetRoot: 'Diagram megjelenítése ehhez a személyhez',
    selectedPerson: 'Kiválasztott személy',
    chartAriaLabel: 'Díszes családfa',
    printTitle: 'Díszes családfa',
    loading: 'Családfa betöltése…',
    chartLimit:
      'Néhány ág kimaradt a diagram korlátja miatt. Csökkentse a generációk számát a beállításokban.',
    notReady: 'Nincs exportálható diagram.',
    partialNotice:
      'Ennek a fának csak egy része töltődött be. Továbbiak betöltéséhez kattintson duplán egy személyre.',
    empty: 'Nincs megjeleníthető személy.',
    loadError: 'Nem sikerült betölteni a családfa adatait.',
    dismiss: 'Bezárás',
    unknownPerson: 'N.N.',
  },
  it: {
    sectionTitle: 'Opzioni albero ornamentale',
    treeStyle: 'Stile dell’albero',
    styleClassic: 'Classico',
    styleBotanical: 'Botanico',
    descendantGens: 'Generazioni di discendenti',
    colorScheme: 'Schema colori',
    colorGen: 'Per generazione',
    colorSex: 'Per sesso',
    colorNone: 'Monocromatico',
    fitView: 'Adatta',
    zoomIn: 'Ingrandisci',
    zoomOut: 'Riduci',
    resetRoot: 'Mostra grafico per questa persona',
    selectedPerson: 'Persona selezionata',
    chartAriaLabel: 'Albero ornamentale',
    printTitle: 'Albero ornamentale',
    loading: 'Caricamento albero genealogico…',
    chartLimit:
      'Alcuni rami sono stati omessi per il limite del grafico. Riduci le generazioni nelle impostazioni.',
    notReady: 'Nessun grafico disponibile per l’esportazione.',
    partialNotice:
      'È stata caricata solo una parte di questo albero. Fai doppio clic su una persona per caricare altro.',
    empty: 'Nessuna persona da visualizzare.',
    loadError: 'Impossibile caricare i dati dell’albero genealogico.',
    dismiss: 'Chiudi',
    unknownPerson: 'N.N.',
  },
  nl: {
    sectionTitle: 'Opties voor sierboom',
    treeStyle: 'Boomstijl',
    styleClassic: 'Klassiek',
    styleBotanical: 'Botanisch',
    descendantGens: 'Generaties nakomelingen',
    colorScheme: 'Kleurenschema',
    colorGen: 'Op generatie',
    colorSex: 'Op geslacht',
    colorNone: 'Monochroom',
    fitView: 'Passend',
    zoomIn: 'Inzoomen',
    zoomOut: 'Uitzoomen',
    resetRoot: 'Diagram voor deze persoon tonen',
    selectedPerson: 'Geselecteerde persoon',
    chartAriaLabel: 'Sierboom',
    printTitle: 'Sierboom',
    loading: 'Stamboom laden…',
    chartLimit:
      'Sommige takken zijn weggelaten vanwege de diagramlimiet. Verlaag het aantal generaties in de instellingen.',
    notReady: 'Er is geen diagram beschikbaar om te exporteren.',
    partialNotice:
      'Slechts een deel van deze boom is geladen. Dubbelklik op een persoon om meer te laden.',
    empty: 'Geen personen om weer te geven.',
    loadError: 'Kan stamboomgegevens niet laden.',
    dismiss: 'Sluiten',
    unknownPerson: 'N.N.',
  },
  pl: {
    sectionTitle: 'Opcje ozdobnego drzewa',
    treeStyle: 'Styl drzewa',
    styleClassic: 'Klasyczny',
    styleBotanical: 'Botaniczny',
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
  pt: {
    sectionTitle: 'Opções da árvore decorativa',
    treeStyle: 'Estilo da árvore',
    styleClassic: 'Clássico',
    styleBotanical: 'Botânico',
    descendantGens: 'Gerações de descendentes',
    colorScheme: 'Esquema de cores',
    colorGen: 'Por geração',
    colorSex: 'Por sexo',
    colorNone: 'Monocromático',
    fitView: 'Ajustar',
    zoomIn: 'Ampliar',
    zoomOut: 'Reduzir',
    resetRoot: 'Mostrar gráfico para esta pessoa',
    selectedPerson: 'Pessoa selecionada',
    chartAriaLabel: 'Árvore decorativa',
    printTitle: 'Árvore decorativa',
    loading: 'Carregando árvore genealógica…',
    chartLimit:
      'Alguns ramos foram omitidos ao atingir o limite do gráfico. Reduza as gerações nas configurações.',
    notReady: 'Nenhum gráfico disponível para exportar.',
    partialNotice:
      'Apenas parte desta árvore foi carregada. Clique duas vezes em uma pessoa para carregar mais.',
    empty: 'Nenhuma pessoa para exibir.',
    loadError: 'Não foi possível carregar os dados da árvore genealógica.',
    dismiss: 'Dispensar',
    unknownPerson: 'N.N.',
  },
  ru: {
    sectionTitle: 'Настройки декоративного дерева',
    treeStyle: 'Стиль дерева',
    styleClassic: 'Классический',
    styleBotanical: 'Ботанический',
    descendantGens: 'Поколения потомков',
    colorScheme: 'Цветовая схема',
    colorGen: 'По поколениям',
    colorSex: 'По полу',
    colorNone: 'Монохромная',
    fitView: 'Вместить',
    zoomIn: 'Увеличить',
    zoomOut: 'Уменьшить',
    resetRoot: 'Показать диаграмму для этого человека',
    selectedPerson: 'Выбранный человек',
    chartAriaLabel: 'Декоративное дерево',
    printTitle: 'Декоративное дерево',
    loading: 'Загрузка семейного дерева…',
    chartLimit:
      'Некоторые ветви были скрыты из-за ограничения диаграммы. Уменьшите число поколений в настройках.',
    notReady: 'Нет диаграммы для экспорта.',
    partialNotice:
      'Загружена только часть этого дерева. Дважды нажмите на человека, чтобы загрузить больше.',
    empty: 'Нет людей для отображения.',
    loadError: 'Не удалось загрузить данные семейного дерева.',
    dismiss: 'Закрыть',
    unknownPerson: 'N.N.',
  },
  sv: {
    sectionTitle: 'Alternativ för prydnadsträd',
    treeStyle: 'Trädstil',
    styleClassic: 'Klassisk',
    styleBotanical: 'Botanisk',
    descendantGens: 'Ättlingagenerationer',
    colorScheme: 'Färgschema',
    colorGen: 'Per generation',
    colorSex: 'Efter kön',
    colorNone: 'Monokrom',
    fitView: 'Anpassa',
    zoomIn: 'Zooma in',
    zoomOut: 'Zooma ut',
    resetRoot: 'Visa diagram för denna person',
    selectedPerson: 'Vald person',
    chartAriaLabel: 'Prydnadsträd',
    printTitle: 'Prydnadsträd',
    loading: 'Läser in släktträd…',
    chartLimit:
      'Vissa grenar utelämnades vid diagramgränsen. Minska generationer i inställningarna.',
    notReady: 'Inget diagram är tillgängligt att exportera.',
    partialNotice:
      'Endast en del av trädet lästes in. Dubbelklicka på en person för att läsa in mer.',
    empty: 'Inga personer att visa.',
    loadError: 'Det gick inte att läsa in släktträdsdata.',
    dismiss: 'Stäng',
    unknownPerson: 'N.N.',
  },
  uk: {
    sectionTitle: 'Параметри декоративного дерева',
    treeStyle: 'Стиль дерева',
    styleClassic: 'Класичний',
    styleBotanical: 'Ботанічний',
    descendantGens: 'Покоління нащадків',
    colorScheme: 'Колірна схема',
    colorGen: 'За поколінням',
    colorSex: 'За статтю',
    colorNone: 'Монохромна',
    fitView: 'Вмістити',
    zoomIn: 'Збільшити',
    zoomOut: 'Зменшити',
    resetRoot: 'Показати діаграму для цієї особи',
    selectedPerson: 'Вибрана особа',
    chartAriaLabel: 'Декоративне дерево',
    printTitle: 'Декоративне дерево',
    loading: 'Завантаження родинного дерева…',
    chartLimit:
      'Деякі гілки пропущено через обмеження діаграми. Зменште кількість поколінь у налаштуваннях.',
    notReady: 'Немає діаграми для експорту.',
    partialNotice:
      'Завантажено лише частину цього дерева. Двічі клацніть особу, щоб завантажити більше.',
    empty: 'Немає осіб для відображення.',
    loadError: 'Не вдалося завантажити дані родинного дерева.',
    dismiss: 'Закрити',
    unknownPerson: 'N.N.',
  },
};

export type TreeStyle = 'classic' | 'botanical';

/** Resolves a BCP-47 or POSIX locale tag to its supported primary language subtag, falling back to `'en'`. */
export function resolveLocale(locale?: string): SupportedLocale {
  const primary = locale
    ?.trim()
    .split(/[-_.@]/)[0]
    ?.toLowerCase();
  if (primary && Object.hasOwn(I18N, primary)) {
    return primary as SupportedLocale;
  }
  return 'en';
}

/** Returns localized UI strings for the given locale tag. */
export function tr(locale?: string): Strings {
  return I18N[resolveLocale(locale)];
}

/** Normalizes `treeStyle` to `'classic'` or `'botanical'` with a fallback of `'classic'`. */
export function normalizeTreeStyle(value: unknown): TreeStyle {
  return value === 'botanical' ? 'botanical' : 'classic';
}

/** Clamps `descendantGenerations` to `[1, 8]` with a fallback of `4`. */
export function clampDescendantGenerations(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 4;
  return Math.min(8, Math.max(1, Math.round(n)));
}

/** Default plugin settings matching `buildSettingsSchema`. */
export const DEFAULT_SETTINGS: SettingsValues = {
  treeStyle: 'classic',
  descendantGenerations: 4,
  colorScheme: 'generation',
};

/** Builds the OAKS settings panel schema localized for the active shell locale. */
export function buildSettingsSchema(locale?: string): SettingsSchema {
  const s = tr(locale);
  return {
    sections: [
      {
        id: 'fancy',
        title: s.sectionTitle,
        fields: [
          {
            key: 'treeStyle',
            type: 'select',
            label: s.treeStyle,
            default: 'classic',
            options: [
              { value: 'classic', label: s.styleClassic },
              { value: 'botanical', label: s.styleBotanical },
            ],
          },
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
