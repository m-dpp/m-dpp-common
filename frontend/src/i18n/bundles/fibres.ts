import { bundle } from "../translate";

/** The fibre taxonomy screen. Fibre names themselves are data and are not translated. */
export const fibres = bundle({
  en: {
    title: "Fibre taxonomy",
    nodes_one: "{count} node",
    nodes_other: "{count} nodes",
    addFibre: "Add fibre",
    showRemoved: "Show removed nodes",
    serviceDown:
      "<b>The molecular service is not responding.</b> This app is configured to reach mdpp at <code>{url}</code>, but the request failed ({error}). The taxonomy cannot be shown until it is reachable again — nothing here is missing or deleted. Check that the mdpp stack is running.",
    loadFailed: "Could not load the taxonomy: {error}",
    empty: "No fibres yet",
    emptyDescription: "The taxonomy is what declarations and results are expressed in.",
    selectFibre: "Select a fibre",
    selectFibreDescription:
      "Pick a node to edit its label, where it sits in the tree, whether it is a legal fibre name, and its tolerance.",

    collapse: "Collapse",
    expand: "Expand",
    legalTag: "legal",
    legalTagTitle: "Legally-binding fibre name (EU 1007/2011)",
    toleranceInheritedTitle: "±{value} pp, inherited from {fibre}",
    toleranceOwnTitle: "±{value} pp, set on this fibre",

    removedNotice:
      "This fibre is removed. It stays readable so existing declarations and results that reference it still resolve.",
    label: "Label",
    parent: "Parent",
    rootFibre: "— a root fibre —",
    legalFibreName: "Legal fibre name",
    legalFibreNameHint:
      "A legally-binding name under EU 1007/2011. The official-fibre verdict resolves to the nearest ancestor-or-self carrying this flag.",
    legalReference: "Legal reference",
    attributes: "Attributes",
    attributesHint:
      "\"{key}\" (absolute percentage points) is what every quantity verdict is measured against, and is inherited by descendants that do not set their own.",
    officialFibreName: "Official fibre name",
    thisIsLegalName: "this fibre is a legal name",
    noneInBranch: "none in this branch",
    toleranceApplied: "Tolerance applied",
    tolerancePp: "±{value} pp",
    inheritedFrom: "inherited from {fibre}",
    setOnThisFibre: "set on this fibre",
    noTolerance: "none — quantity verdicts here read \"unknown\"",
    noAttributes: "No attributes on this fibre.",
    saving: "Saving…",
    goToParent: "Go to parent",
    restore: "Restore",

    addFibreTitle: "Add a fibre",
    adding: "Adding…",
    labelHint: "The slug is derived from this and must stay stable — labs reference fibres by slug.",
    legalFibreNameCreateHint: "Only for names that are legally binding under EU 1007/2011.",
    toleranceField: "Tolerance (percentage points)",
    tolerancePlaceholder: "leave empty to inherit",
    toleranceHint: "Leave empty and this fibre inherits the nearest ancestor's tolerance — usually what you want.",
  },
  nl: {
    title: "Vezeltaxonomie",
    nodes_one: "{count} knooppunt",
    nodes_other: "{count} knooppunten",
    addFibre: "Vezel toevoegen",
    showRemoved: "Verwijderde knooppunten tonen",
    serviceDown:
      "<b>De moleculaire dienst reageert niet.</b> Deze app is ingesteld om mdpp te bereiken op <code>{url}</code>, maar het verzoek is mislukt ({error}). De taxonomie kan pas worden getoond als de dienst weer bereikbaar is — er ontbreekt hier niets en er is niets verwijderd. Controleer of de mdpp-stack draait.",
    loadFailed: "De taxonomie kon niet worden geladen: {error}",
    empty: "Nog geen vezels",
    emptyDescription: "In de taxonomie worden declaraties en resultaten uitgedrukt.",
    selectFibre: "Kies een vezel",
    selectFibreDescription:
      "Kies een knooppunt om het label, de plaats in de boom, de status als wettelijke vezelnaam en de tolerantie te bewerken.",

    collapse: "Inklappen",
    expand: "Uitklappen",
    legalTag: "wettelijk",
    legalTagTitle: "Wettelijk bindende vezelnaam (EU 1007/2011)",
    toleranceInheritedTitle: "±{value} pp, overgenomen van {fibre}",
    toleranceOwnTitle: "±{value} pp, ingesteld op deze vezel",

    removedNotice:
      "Deze vezel is verwijderd. Hij blijft leesbaar, zodat bestaande declaraties en resultaten die ernaar verwijzen blijven kloppen.",
    label: "Label",
    parent: "Bovenliggende vezel",
    rootFibre: "— een hoofdvezel —",
    legalFibreName: "Wettelijke vezelnaam",
    legalFibreNameHint:
      "Een wettelijk bindende naam volgens EU 1007/2011. Het oordeel over de officiële vezel gaat uit van de dichtstbijzijnde vezel met deze markering: de vezel zelf of een bovenliggende.",
    legalReference: "Wettelijke verwijzing",
    attributes: "Kenmerken",
    attributesHint:
      "\"{key}\" (absolute procentpunten) is de maat voor elk oordeel over hoeveelheden en wordt overgenomen door onderliggende vezels die geen eigen waarde instellen.",
    officialFibreName: "Officiële vezelnaam",
    thisIsLegalName: "deze vezel is een wettelijke naam",
    noneInBranch: "geen in deze tak",
    toleranceApplied: "Toegepaste tolerantie",
    tolerancePp: "±{value} pp",
    inheritedFrom: "overgenomen van {fibre}",
    setOnThisFibre: "ingesteld op deze vezel",
    noTolerance: "geen — oordelen over hoeveelheden zijn hier \"onbekend\"",
    noAttributes: "Geen kenmerken op deze vezel.",
    saving: "Opslaan…",
    goToParent: "Naar bovenliggende vezel",
    restore: "Herstellen",

    addFibreTitle: "Een vezel toevoegen",
    adding: "Toevoegen…",
    labelHint: "De slug wordt hiervan afgeleid en moet stabiel blijven — laboratoria verwijzen naar vezels via de slug.",
    legalFibreNameCreateHint: "Alleen voor namen die wettelijk bindend zijn volgens EU 1007/2011.",
    toleranceField: "Tolerantie (procentpunten)",
    tolerancePlaceholder: "leeg laten om over te nemen",
    toleranceHint:
      "Laat dit leeg en de vezel neemt de tolerantie van de dichtstbijzijnde bovenliggende vezel over — meestal is dat wat u wilt.",
  },
});
