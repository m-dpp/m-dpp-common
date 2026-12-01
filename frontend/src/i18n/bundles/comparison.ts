import { bundle } from "../translate";

/** The shared test-versus-declaration comparison (components/Comparison). */
export const comparison = bundle({
  en: {
    rel_same: "at declared depth",
    rel_tested_is_descendant: "more specific than declared",
    rel_tested_is_ancestor: "less specific than declared",
    rel_same_official_other_branch: "same legal fibre, different branch",
    rel_unrelated: "unrelated",

    complies: "complies",
    off: "off",

    noTolerance: "no tolerance set",
    within: "within",
    outside: "outside",
    toleranceInherited: "tolerance ±{tolerance} pp · inherited from {from}",
    toleranceOwn: "tolerance ±{tolerance} pp · set on this fibre",

    notDeclared: "not declared",
    notFound: "not found",

    nothingDeclared: "Nothing has been declared on this identifier, so there is no claim to compare against.",
    comparedAgainst: "Compared against <b>version {version}</b>",
    comparedAgainstOn: "Compared against <b>version {version}</b> declared on <code>{path}</code>",
    inheritedClaim: "inherited claim",
    basisSelected: "a version you selected, not the one current at test time",
    basisCurrent: "the claim as it stands now — an inherited specification is read current, not as it stood at test time",
    basisDeclaredAfterTest: "declared AFTER this test was requested — nothing was claimed when the sample was sent",
    basisAtTestTime: "the version current when this test was requested",
    declaredOn: "declared {date}",
    declaredAfterTest: "declared after the test",
    withdrawnSince: "withdrawn since",

    hideLegend: "Hide legend",
    showLegend: "What do these three columns mean?",
    legendOfficial:
      "Whether the tested fibre carries the same legally-binding fibre name (EU 1007/2011) as the declared one. Merino and rambouillet are both \"wool\" in law, so either confirms a wool claim.",
    legendSpecificity:
      "Whether the test reached the depth that was claimed. A test may be more specific than the declaration, less specific, or land on a neighbouring fibre under the same legal name.",
    legendQuantity:
      "Tested minus declared, in percentage points, against the tolerance for the declared fibre. A tolerance set on a broad family is inherited by everything beneath it.",

    verified: "verified",
    unverified: "unverified",
    inLoco: "in-loco analysis",
    clientSubmitted: "client-submitted data",

    metaMethod: "method <b>{value}</b>",
    metaRequestedBy: "requested by <b>{value}</b>",
    metaLab: "lab <b>{value}</b>",
    metaTicket: "ticket <b>{value}</b>",
    metaAnalysed: "analysed <b>{value}</b>",

    colDeclaredFibre: "Declared fibre",
    colDeclared: "Declared",
    colTestedFibre: "Tested fibre",
    colTested: "Tested",
    colOfficial: "Official fibre",
    colSpecificity: "Specificity",
    colQuantity: "Quantity",
    colConfidence: "Confidence",
  },
  nl: {
    rel_same: "op gedeclareerde diepte",
    rel_tested_is_descendant: "specifieker dan gedeclareerd",
    rel_tested_is_ancestor: "minder specifiek dan gedeclareerd",
    rel_same_official_other_branch: "zelfde wettelijke vezel, andere tak",
    rel_unrelated: "niet verwant",

    complies: "voldoet",
    off: "wijkt af",

    noTolerance: "geen tolerantie ingesteld",
    within: "binnen",
    outside: "buiten",
    toleranceInherited: "tolerantie ±{tolerance} pp · overgenomen van {from}",
    toleranceOwn: "tolerantie ±{tolerance} pp · ingesteld op deze vezel",

    notDeclared: "niet gedeclareerd",
    notFound: "niet gevonden",

    nothingDeclared: "Op deze identificatie is niets gedeclareerd, dus er is geen claim om mee te vergelijken.",
    comparedAgainst: "Vergeleken met <b>versie {version}</b>",
    comparedAgainstOn: "Vergeleken met <b>versie {version}</b>, gedeclareerd op <code>{path}</code>",
    inheritedClaim: "overgenomen claim",
    basisSelected: "een door u gekozen versie, niet de versie die gold op het moment van de test",
    basisCurrent: "de claim zoals die nu geldt — een overgenomen specificatie wordt actueel gelezen, niet zoals die gold op het moment van de test",
    basisDeclaredAfterTest: "gedeclareerd NADAT deze test was aangevraagd — er was niets geclaimd toen het monster werd verstuurd",
    basisAtTestTime: "de versie die gold toen deze test werd aangevraagd",
    declaredOn: "gedeclareerd op {date}",
    declaredAfterTest: "gedeclareerd na de test",
    withdrawnSince: "sindsdien ingetrokken",

    hideLegend: "Legenda verbergen",
    showLegend: "Wat betekenen deze drie kolommen?",
    legendOfficial:
      "Of de geteste vezel dezelfde wettelijk bindende vezelnaam (EU 1007/2011) draagt als de gedeclareerde. Merino en rambouillet zijn wettelijk allebei \"wol\", dus beide bevestigen een wolclaim.",
    legendSpecificity:
      "Of de test de geclaimde diepte heeft bereikt. Een test kan specifieker zijn dan de declaratie, minder specifiek, of uitkomen op een verwante vezel onder dezelfde wettelijke naam.",
    legendQuantity:
      "Getest min gedeclareerd, in procentpunten, afgezet tegen de tolerantie voor de gedeclareerde vezel. Een tolerantie op een brede familie wordt overgenomen door alles wat eronder valt.",

    verified: "geverifieerd",
    unverified: "niet geverifieerd",
    inLoco: "analyse in-loco",
    clientSubmitted: "door klant aangeleverde gegevens",

    metaMethod: "methode <b>{value}</b>",
    metaRequestedBy: "aangevraagd door <b>{value}</b>",
    metaLab: "laboratorium <b>{value}</b>",
    metaTicket: "ticket <b>{value}</b>",
    metaAnalysed: "geanalyseerd <b>{value}</b>",

    colDeclaredFibre: "Gedeclareerde vezel",
    colDeclared: "Gedeclareerd",
    colTestedFibre: "Geteste vezel",
    colTested: "Getest",
    colOfficial: "Officiële vezel",
    colSpecificity: "Specificiteit",
    colQuantity: "Hoeveelheid",
    colConfidence: "Betrouwbaarheid",
  },
});
