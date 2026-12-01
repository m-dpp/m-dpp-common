import { bundle } from "../translate";

/** The Tests & results screen and the "register a test" action. */
export const testsText = bundle({
  en: {
    title: "Tests & results",
    onPath: "on {path}",
    shownOfTotal: "{shown} shown · {total} total",
    registerTestHere: "Register test here",
    registerATest: "Register a test",

    gs1Path: "GS1 path",
    gs1PathStartsWith: "GS1 path starts with",
    level: "Level",
    anyLevel: "Any level",
    status: "Status",
    anyStatus: "Any status",
    requestedBy: "Requested by",
    anyOrganisation: "Any organisation",
    laboratory: "Laboratory",
    anyLaboratory: "Any laboratory",
    testType: "Test type",
    anyType: "Any type",
    typeFilter_in_loco: "in-loco",
    typeFilter_submitted_data: "client-submitted",
    withdrawnFilter: "Withdrawn",
    hideWithdrawn: "Hide withdrawn",
    showWithdrawn: "Show withdrawn",
    sortBy: "Sort by",
    sortRequestedNewest: "Requested, newest",
    sortRequestedOldest: "Requested, oldest",
    sortResultNewest: "Result, newest",
    sortResultOldest: "Result, oldest",
    clearFilters: "Clear filters",

    type: "Type",
    ticket: "Ticket",
    requested: "Requested",
    result: "Result",

    empty: "No tests",
    emptyOnIdentifier: "No laboratory test has been registered on this identifier yet.",
    emptyUnscoped: "Registered laboratory tests appear here.",

    // the levels of the GS1 hierarchy, as the API names them
    level_model: "model",
    level_variant: "variant",
    level_batch: "batch",
    level_item: "item",

    // a test's state, as the API names it
    status_requested: "requested",
    status_in_progress: "in progress",
    status_completed: "completed",
    status_error: "error",

    // whether the laboratory confirmed the identifier
    verification_verified: "verified",
    verification_mismatch: "mismatch",
    verification_unverified: "unverified",

    // how the sample reached the laboratory
    type_in_loco: "in-loco",
    type_submitted_data: "submitted",

    withdrawn: "withdrawn",
    withdrawnReason: "“{reason}”",
    noReasonGiven: "no reason given",

    hideResults: "Hide results",
    seeResults: "See results",
    refresh: "Refresh",
    refreshing: "Refreshing…",
    withdraw: "Withdraw",
    withdrawThisTest: "Withdraw this test",

    loadingComparison: "Loading the comparison…",
    notCompared:
      "This result reports identifier <b>{path}</b> as <b>{verification}</b>, so it is not compared against the declaration — it is evidence about a different identifier.",
    noDeclaration: "There is no declaration on this identifier to compare this result against.",

    withdrawing: "Withdrawing…",
    withdrawTest: "Withdraw test",
    withdrawKept:
      "The test and any result it pulled are <b>kept</b> — they stop counting as evidence and disappear from comparisons, but the record that a test was registered remains. A withdrawn test can be explained; a deleted one cannot.",
    atLaboratory: "at {laboratory}",
    reason: "Reason",
    reasonPlaceholder: "wrong ticket",
    reasonHint: "Optional, and worth writing: “wrong ticket” and “sample lost” are different facts.",

    registering: "Registering…",
    registerTest: "Register test",
    registerInfo:
      "Registering a test records <b>which lab holds which ticket</b> for this identifier. Results are never entered here — they are pulled from the laboratory with that ticket, which is what makes them evidence rather than a claim.",
    gs1PathHint: "The identifier the laboratory analysed.",
    selectLaboratory: "Select a laboratory…",
    ticketHint: "The lab's own reference. Unique per lab, not globally.",
  },
  nl: {
    title: "Tests & resultaten",
    onPath: "op {path}",
    shownOfTotal: "{shown} getoond · {total} totaal",
    registerTestHere: "Test hier registreren",
    registerATest: "Een test registreren",

    gs1Path: "GS1-pad",
    gs1PathStartsWith: "GS1-pad begint met",
    level: "Niveau",
    anyLevel: "Elk niveau",
    status: "Status",
    anyStatus: "Elke status",
    requestedBy: "Aangevraagd door",
    anyOrganisation: "Elke organisatie",
    laboratory: "Laboratorium",
    anyLaboratory: "Elk laboratorium",
    testType: "Testtype",
    anyType: "Elk type",
    typeFilter_in_loco: "in-loco",
    typeFilter_submitted_data: "door klant aangeleverd",
    withdrawnFilter: "Ingetrokken",
    hideWithdrawn: "Ingetrokken verbergen",
    showWithdrawn: "Ingetrokken tonen",
    sortBy: "Sorteren op",
    sortRequestedNewest: "Aangevraagd, nieuwste",
    sortRequestedOldest: "Aangevraagd, oudste",
    sortResultNewest: "Resultaat, nieuwste",
    sortResultOldest: "Resultaat, oudste",
    clearFilters: "Filters wissen",

    type: "Type",
    ticket: "Ticket",
    requested: "Aangevraagd",
    result: "Resultaat",

    empty: "Geen tests",
    emptyOnIdentifier: "Op deze identificatie is nog geen laboratoriumtest geregistreerd.",
    emptyUnscoped: "Geregistreerde laboratoriumtests verschijnen hier.",

    level_model: "model",
    level_variant: "variant",
    level_batch: "batch",
    level_item: "artikel",

    status_requested: "aangevraagd",
    status_in_progress: "in behandeling",
    status_completed: "afgerond",
    status_error: "fout",

    verification_verified: "geverifieerd",
    verification_mismatch: "komt niet overeen",
    verification_unverified: "niet geverifieerd",

    type_in_loco: "in-loco",
    type_submitted_data: "aangeleverd",

    withdrawn: "ingetrokken",
    withdrawnReason: "“{reason}”",
    noReasonGiven: "geen reden opgegeven",

    hideResults: "Resultaten verbergen",
    seeResults: "Resultaten bekijken",
    refresh: "Vernieuwen",
    refreshing: "Vernieuwen…",
    withdraw: "Intrekken",
    withdrawThisTest: "Deze test intrekken",

    loadingComparison: "Vergelijking laden…",
    notCompared:
      "Dit resultaat meldt identificatie <b>{path}</b> als <b>{verification}</b> en wordt daarom niet met de declaratie vergeleken — het is bewijs over een andere identificatie.",
    noDeclaration: "Er is op deze identificatie geen declaratie om dit resultaat mee te vergelijken.",

    withdrawing: "Intrekken…",
    withdrawTest: "Test intrekken",
    withdrawKept:
      "De test en elk opgehaald resultaat blijven <b>bewaard</b> — ze tellen niet meer als bewijs en verdwijnen uit vergelijkingen, maar het blijft vastgelegd dat er een test is geregistreerd. Een ingetrokken test kan worden toegelicht; een verwijderde niet.",
    atLaboratory: "bij {laboratory}",
    reason: "Reden",
    reasonPlaceholder: "verkeerd ticket",
    reasonHint: "Optioneel, maar het vermelden waard: ‘verkeerd ticket’ en ‘monster zoekgeraakt’ zijn verschillende feiten.",

    registering: "Registreren…",
    registerTest: "Test registreren",
    registerInfo:
      "Het registreren van een test legt vast <b>welk laboratorium welk ticket heeft</b> voor deze identificatie. Resultaten worden hier nooit ingevoerd — ze worden met dat ticket bij het laboratorium opgehaald, en dat maakt ze tot bewijs in plaats van een claim.",
    gs1PathHint: "De identificatie die het laboratorium heeft geanalyseerd.",
    selectLaboratory: "Kies een laboratorium…",
    ticketHint: "De eigen referentie van het laboratorium. Uniek per laboratorium, niet wereldwijd.",
  },
});
