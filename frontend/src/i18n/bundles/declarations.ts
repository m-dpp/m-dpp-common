import { bundle } from "../translate";

/** The Declarations screen, the "declare a composition" action and the composition editor. */
export const declarations = bundle({
  en: {
    title: "Declarations",
    versionHistoryFor: "version history for {path}",
    shownOfTotal: "{shown} shown · {total} total",
    newVersion: "New version",
    declareComposition: "Declare composition",
    declareCompositionHere: "Declare composition here",

    gs1Path: "GS1 path",
    gs1PathStartsWith: "GS1 path starts with",
    level: "Level",
    anyLevel: "Any level",
    declaredBy: "Declared by",
    anyOrganisation: "Any organisation",
    versions: "Versions",
    versionsCurrent: "Current only",
    versionsAll: "All versions",
    versionsWithdrawn: "All, including withdrawn",
    clearFilters: "Clear filters",

    declaredComposition: "Declared composition",
    version: "Version",
    current: "current",
    withdrawn: "withdrawn",
    withdraw: "Withdraw",
    withdrawing: "Withdrawing…",
    withdrawVersion: "Withdraw this version",
    withdrawCurrentVersion: "Withdraw this version — the previous one becomes current again",

    empty: "No declarations",
    emptyOnIdentifier: "Nothing on this identifier yet.",
    emptyUnscoped: "Declared compositions appear here once an operator records one.",

    // the levels of the GS1 hierarchy, as the API names them
    level_model: "model",
    level_variant: "variant",
    level_batch: "batch",
    level_item: "item",

    // why a version was recorded — short, for the list
    reason_initial: "initial",
    reason_correction: "correction",
    reason_spec_change: "spec change",
    reason_post_test: "post-test",
    // …and explained, for the picker
    reasonLong_initial: "Initial — the first declaration for this identifier",
    reasonLong_correction: "Correction — the previous version was wrong",
    reasonLong_spec_change: "Spec change — the product itself changed",
    reasonLong_post_test: "Post-test — revised after a laboratory result",

    newVersionTitle: "New declaration version",
    saving: "Saving…",
    createVersion: "Create version",
    neverEdited:
      "A declaration is never edited — this records a <b>new version</b> and makes it current. Earlier versions stay readable, and any test already taken is still compared against the version that was current when it was requested.",
    gs1PathHint: "The identifier this composition is declared for. A first declaration creates version 1.",
    declaringOrgNote: "the organisation you are acting for — switch organisation to declare as another",
    noDeclaringOrg:
      "You are not acting for an organisation, so there is nobody to declare this composition. Choose one in the “acting as” switcher.",
    reason: "Reason",

    // composition editor
    fibreN: "Fibre {n}",
    percentageN: "Percentage {n}",
    removeFibreN: "Remove fibre {n}",
    selectFibre: "Select a fibre…",
    legalNameSuffix: "(legal name)",
    addFibre: "Add fibre",
    total: "total",
  },
  nl: {
    title: "Declaraties",
    versionHistoryFor: "versiegeschiedenis van {path}",
    shownOfTotal: "{shown} getoond · {total} totaal",
    newVersion: "Nieuwe versie",
    declareComposition: "Samenstelling declareren",
    declareCompositionHere: "Samenstelling hier declareren",

    gs1Path: "GS1-pad",
    gs1PathStartsWith: "GS1-pad begint met",
    level: "Niveau",
    anyLevel: "Elk niveau",
    declaredBy: "Gedeclareerd door",
    anyOrganisation: "Elke organisatie",
    versions: "Versies",
    versionsCurrent: "Alleen huidige",
    versionsAll: "Alle versies",
    versionsWithdrawn: "Alle, ook ingetrokken",
    clearFilters: "Filters wissen",

    declaredComposition: "Gedeclareerde samenstelling",
    version: "Versie",
    current: "huidig",
    withdrawn: "ingetrokken",
    withdraw: "Intrekken",
    withdrawing: "Intrekken…",
    withdrawVersion: "Deze versie intrekken",
    withdrawCurrentVersion: "Deze versie intrekken — de vorige wordt weer de huidige",

    empty: "Geen declaraties",
    emptyOnIdentifier: "Nog niets op deze identificatie.",
    emptyUnscoped: "Gedeclareerde samenstellingen verschijnen hier zodra een marktdeelnemer er een vastlegt.",

    level_model: "model",
    level_variant: "variant",
    level_batch: "batch",
    level_item: "artikel",

    reason_initial: "eerste declaratie",
    reason_correction: "correctie",
    reason_spec_change: "specificatiewijziging",
    reason_post_test: "na test",
    reasonLong_initial: "Eerste declaratie — de eerste declaratie voor deze identificatie",
    reasonLong_correction: "Correctie — de vorige versie was onjuist",
    reasonLong_spec_change: "Specificatiewijziging — het product zelf is gewijzigd",
    reasonLong_post_test: "Na test — herzien na een laboratoriumresultaat",

    newVersionTitle: "Nieuwe versie van de declaratie",
    saving: "Opslaan…",
    createVersion: "Versie aanmaken",
    neverEdited:
      "Een declaratie wordt nooit bewerkt — hiermee legt u een <b>nieuwe versie</b> vast, die de huidige wordt. Eerdere versies blijven leesbaar, en een test die al is aangevraagd wordt nog steeds vergeleken met de versie die bij de aanvraag de huidige was.",
    gs1PathHint: "De identificatie waarvoor deze samenstelling wordt gedeclareerd. Een eerste declaratie maakt versie 1 aan.",
    declaringOrgNote: "de organisatie namens welke u handelt — wissel van organisatie om namens een andere te declareren",
    noDeclaringOrg:
      "U handelt niet namens een organisatie, dus er is niemand die deze samenstelling kan declareren. Kies er een in de schakelaar ‘namens’.",
    reason: "Reden",

    fibreN: "Vezel {n}",
    percentageN: "Percentage {n}",
    removeFibreN: "Vezel {n} verwijderen",
    selectFibre: "Kies een vezel…",
    legalNameSuffix: "(wettelijke naam)",
    addFibre: "Vezel toevoegen",
    total: "totaal",
  },
});
