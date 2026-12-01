import { banner } from "../../i18n/bundles/banner";

/**
 * The project-information config the Overview banner renders.
 *
 * The *shape* is the contract; `MDPP_PROJECT` below is the shared content, kept
 * here so the three apps cannot drift. An app passes the config (normally the
 * default) and adds at most one app-specific line of its own — see
 * `ProjectBannerProps.appNote`.
 *
 * The descriptive prose is written in the `banner` text bundle, in English and
 * Dutch. This config holds the ENGLISH text (so its shape, and what importers
 * read from it, is unchanged); `ProjectBanner` shows the same sentence in the
 * reader's language. Names — organisations, people, technologies — and URLs
 * are written here and are the same in every language.
 */
const en = banner.en;

export interface ProjectService {
  /** Stable key, also used to mark which service the reader is looking at. */
  key: string;
  name: string;
  role: string;
  description: string;
}

export interface ProjectPartner {
  name: string;
  role: string;
}

export interface ProjectPerson {
  name: string;
  role: string;
  email?: string;
}

export interface ProjectLink {
  label: string;
  href: string;
  description?: string;
}

export interface ProjectStandard {
  name: string;
  detail: string;
  url: string;
}

export interface ProjectConfig {
  name: string;
  fullName: string;
  tagline: string;
  description: string;
  services: ProjectService[];
  partners: ProjectPartner[];
  funding: { text: string; note?: string };
  contact: { text: string; people: { name: string; email: string }[]; note?: string };
  contributors: ProjectPerson[];
  standards: ProjectStandard[];
  links: ProjectLink[];
}

/** The mDPP project as every app describes it. Edit here, not per app. */
export const MDPP_PROJECT: ProjectConfig = {
  name: "mDPP",
  fullName: "Molecular Digital Product Passport",
  tagline: en.tagline,
  description: en.description,
  services: [
    {
      key: "dpp-app",
      name: "dpp-app",
      role: en.dppRole,
      description: en.dppDescription,
    },
    {
      key: "mdpp-app",
      name: "mdpp-app",
      role: en.mdppRole,
      description: en.mdppDescription,
    },
    {
      key: "passport-app",
      name: "passport-app",
      role: en.passportRole,
      description: en.passportDescription,
    },
  ],
  partners: [
    { name: "Amsterdam University of Applied Sciences (HvA)", role: en.partnerHvaRole },
    { name: "HAN University of Applied Sciences", role: en.partnerHanRole },
  ],
  funding: {
    text: en.fundingText,
    note: "keywords: SIA, NWO, Topsector ICT, Regieorgaan SIA, Digitale productpaspoorten, Digital product passports, Ecodesign for Sustainable Products Regulation, ESPR",
  },
  contact: {
    text: "HvA Responsible AI Lab — project mDPP",
    people: [
      { name: "Marcio Fückner", email: "marcio.fuckner@hva.nl" },
      { name: "Martijn de Bruin", email: "m.j.de.bruin@hva.nl" },
    ],
    note: "",
  },
  contributors: [
    // Hogeschool van Amsterdam
    { name: "Marcio Fückner", role: "Senior Researcher Responsible IT HvA", email: "marcio.fuckner@hva.nl" },
    { name: "Martijn de Bruin", role: "Researcher Responsible IT & HvA", email: "m.j.de.bruin@hva.nl" },
    { name: "Troy Nachtigall", role: "Lector Fashion Technology HvA, CoE Creative Innovation" },
    { name: "Pascal Wiggers", role: "Lector Responsible IT HvA" },
    { name: "Francesco Sollitto", role: "Research Analyst, Data and Sustainability HvA" },
    { name: "Marco Mossinkoff", role: "Senior Researcher, Textile Value Chain HvA" },
    { name: "Lyske Gais de Bildt", role: "Researcher HvA" },
    { name: "Gwen Parry", role: "Project Manager", email: "g.b.parry@hva.nl" },

    // HAN University of Applied Sciences
    { name: "Christof Francke", role: "Lector Biobased Innovations · HAN, CoE HAN BioCentre" },
    { name: "Douwe van der Leest", role: "Lector Bioinformatics · HAN" },
    { name: "Tilman Todt", role: "Project Leader Applied Data Science · HAN" },

    // Industry partners
    { name: "Mijke van Ballegooijen", role: "CEO · BYBORRE" },
    { name: "Robert Pans", role: "Finance Controller · BYBORRE" },
    { name: "Ellen Albers", role: "Initiator and Chairwoman · New Order of Fashion" },
    { name: "Dina Beganovic", role: "Marketing & Events · New Order of Fashion" },
    { name: "Mila Svechtarova", role: "Marketing & Events · New Order of Fashion" },
    { name: "Lex Raijmakers", role: "Co-Founder · Candour.Digital" },
    { name: "Thijs Verhaar", role: "CEO · KNITWEAR LAB" },
    { name: "Tonka Oštrić", role: "Microfactory Production Technician · KNITWEAR LAB" },
    { name: "Claire Teurlings", role: "Ketenregisseur Circulair Textiel · Textielregie" },
  ],
  standards: [
    { name: en.stdGs1Name, detail: en.stdGs1Detail, url: "https://ref.gs1.org/standards/digital-link/" },
    { name: "GS1 Web Vocabulary", detail: en.stdGs1VocDetail, url: "https://ref.gs1.org/voc/" },
    { name: en.stdCirpassName, detail: en.stdCirpassDetail, url: "https://cirpass2.eu/" },
    { name: "schema.org", detail: "Organization, Product", url: "https://schema.org/" },
    { name: "JSON-LD 1.1", detail: en.stdJsonLdDetail, url: "https://www.w3.org/TR/json-ld11/" },
    { name: en.stdFibreNamesName, detail: en.stdFibreNamesDetail, url: "https://eur-lex.europa.eu/eli/reg/2011/1007/oj" },
    { name: "OpenID Connect", detail: en.stdOidcDetail, url: "https://openid.net/connect/" },
  ],
  links: [
    { label: en.linkOpenApiInteractive, href: "/docs", description: en.linkOpenApiInteractiveDescription },
    { label: "OpenAPI (JSON)", href: "/openapi.json" },
    { label: en.linkSharedLibrary, href: "https://github.com/m-dpp/m-dpp-common", description: en.linkSharedLibraryDescription },
  ],
};
