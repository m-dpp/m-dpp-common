import { bundle } from "../translate";

/**
 * The project-information banner: its headings, and the descriptive prose of
 * the shared `MDPP_PROJECT` config (`components/ProjectBanner/config.ts` takes
 * its English text from here, and the banner shows the same key in the
 * reader's language). Names of organisations, people, standards and
 * technologies are not in here — they are the same in every language.
 */
export const banner = bundle({
  en: {
    youAreHere: "you are here",
    partnersTitle: "Consortium partners",
    standardsTitle: "Standards referenced",
    fundingTitle: "Funding",
    contactTitle: "Contact",
    contributorsTitle: "Contributors",
    linksTitle: "Documentation & API",

    tagline: "A verifiable textile DPP: what a manufacturer declares, checked against what a laboratory measures.",
    description:
      "The mDPP project builds a Digital Product Passport for textiles in which the fibre composition an economic operator declares is compared with what a laboratory molecularly analyses. The gap between the declared and the evidenced composition is the contribution.",

    dppRole: "Reference DPP",
    dppDescription:
      "Product identity, the model → variant → batch → item hierarchy, and free-form attributes with inheritance. Agnostic of composition. One Product entity; the level is derived from the GS1 path.",
    mdppRole: "Molecular extension",
    mdppDescription:
      "Declarations and laboratory tests/results, flat and hierarchy-agnostic, keyed by GS1 path so it attaches to any DPP. Comparisons between declared and tested composition are computed here.",
    passportRole: "Concentrator / viewer",
    passportDescription:
      "Merges DPP and mDPP data, applies the hierarchy when one exists, and presents declared versus tested composition across levels.",

    partnerHvaRole: "Responsible AI Lab and Fashion Technology",
    partnerHanRole: "Laboratory (BioCentre)",

    fundingText:
      "Funded by Regieorgaan SIA (part of NWO, the Dutch Research Council) under the call \"Digitale productpaspoorten: toepassing in de praktijk\" (Digital product passports: application in practice), co-financed by Topsector ICT. The programme supports practice-oriented research by universities of applied sciences into the adoption of digital product passports across supply chains, in the run-up to the EU Ecodesign for Sustainable Products Regulation (ESPR).",

    stdGs1Name: "GS1 Digital Link & identifiers",
    stdGs1Detail: "GTIN (AI 01), lot (AI 10), serial (AI 21), GMN (AI 8013), GLN",
    stdGs1VocDetail: "Product and organisation terms",
    stdCirpassName: "CIRPASS-2 DPP vocabulary",
    stdCirpassDetail: "Core DPP terms (dpp:)",
    stdJsonLdDetail: "Serialisation at the API boundary",
    stdFibreNamesName: "EU 1007/2011 textile fibre names",
    stdFibreNamesDetail: "The legal fibre names a declaration is checked against",
    stdOidcDetail: "Sign-in, through Keycloak",

    linkOpenApiInteractive: "OpenAPI (interactive)",
    linkOpenApiInteractiveDescription: "Try the API in the browser",
    linkSharedLibrary: "Shared library",
    linkSharedLibraryDescription: "m-dpp-common: organisation, RBAC, auth seam, admin UI",
  },
  nl: {
    youAreHere: "u bent hier",
    partnersTitle: "Consortiumpartners",
    standardsTitle: "Gebruikte standaarden",
    fundingTitle: "Financiering",
    contactTitle: "Contact",
    contributorsTitle: "Medewerkers",
    linksTitle: "Documentatie & API",

    tagline: "Een verifieerbaar DPP voor textiel: wat een fabrikant declareert, getoetst aan wat een laboratorium meet.",
    description:
      "Het mDPP-project bouwt een digitaal productpaspoort voor textiel waarin de vezelsamenstelling die een marktdeelnemer declareert, wordt vergeleken met wat een laboratorium moleculair analyseert. Het verschil tussen de gedeclareerde en de aangetoonde samenstelling is de bijdrage van het project.",

    dppRole: "Referentie-DPP",
    dppDescription:
      "Productidentiteit, de hiërarchie model → variant → batch → artikel, en vrije kenmerken met overname. Weet niets van samenstelling. Eén entiteit Product; het niveau volgt uit het GS1-pad.",
    mdppRole: "Moleculaire uitbreiding",
    mdppDescription:
      "Declaraties en laboratoriumtests en -resultaten, plat en los van de hiërarchie, met het GS1-pad als sleutel, zodat het op elk DPP aansluit. Vergelijkingen tussen gedeclareerde en geteste samenstelling worden hier berekend.",
    passportRole: "Samenvoeger / viewer",
    passportDescription:
      "Voegt DPP- en mDPP-gegevens samen, past de hiërarchie toe als die er is, en toont gedeclareerde tegenover geteste samenstelling over de niveaus heen.",

    partnerHvaRole: "Responsible AI Lab en Fashion Technology",
    partnerHanRole: "Laboratorium (BioCentre)",

    fundingText:
      "Gefinancierd door Regieorgaan SIA (onderdeel van NWO, de Nederlandse Organisatie voor Wetenschappelijk Onderzoek) binnen de call \"Digitale productpaspoorten: toepassing in de praktijk\", met cofinanciering van Topsector ICT. Het programma ondersteunt praktijkgericht onderzoek van hogescholen naar de invoering van digitale productpaspoorten in ketens, in de aanloop naar de Europese Ecodesign-verordening voor duurzame producten (ESPR).",

    stdGs1Name: "GS1 Digital Link & identificaties",
    stdGs1Detail: "GTIN (AI 01), batch (AI 10), serienummer (AI 21), GMN (AI 8013), GLN",
    stdGs1VocDetail: "Termen voor product en organisatie",
    stdCirpassName: "CIRPASS-2 DPP-vocabulaire",
    stdCirpassDetail: "Kerntermen voor het DPP (dpp:)",
    stdJsonLdDetail: "Serialisatie aan de API-grens",
    stdFibreNamesName: "EU 1007/2011 textielvezelbenamingen",
    stdFibreNamesDetail: "De wettelijke vezelbenamingen waaraan een declaratie wordt getoetst",
    stdOidcDetail: "Aanmelden, via Keycloak",

    linkOpenApiInteractive: "OpenAPI (interactief)",
    linkOpenApiInteractiveDescription: "Probeer de API uit in de browser",
    linkSharedLibrary: "Gedeelde bibliotheek",
    linkSharedLibraryDescription: "m-dpp-common: organisatie, RBAC, koppeling met aanmelden, beheerschermen",
  },
});
