import { bundle } from "../translate";

/** Menu entries and page titles — shared, so the two applications name the
 *  same screen the same way in both languages. */
export const navText = bundle({
  en: {
    groupPassport: "Passport",
    groupMolecular: "Molecular",
    groupMolecularMdpp: "Molecular · mdpp",
    groupAdministration: "Administration",
    overview: "Overview",
    products: "Products",
    declarations: "Declarations",
    tests: "Tests & results",
    fibres: "Fibre taxonomy",
    organisations: "Organisations",
    users: "Users & links",
    members: "Members",
    access: "Access (RBAC)",
    accessTitle: "Access control",
    about: "About this installation",
    dppSubtitle: "reference DPP · mDPP",
    mdppSubtitle: "molecular extension · mDPP",
  },
  nl: {
    groupPassport: "Paspoort",
    groupMolecular: "Moleculair",
    groupMolecularMdpp: "Moleculair · mdpp",
    groupAdministration: "Beheer",
    overview: "Overzicht",
    products: "Producten",
    declarations: "Declaraties",
    tests: "Tests & resultaten",
    fibres: "Vezeltaxonomie",
    organisations: "Organisaties",
    users: "Gebruikers & koppelingen",
    members: "Leden",
    access: "Toegang (RBAC)",
    accessTitle: "Toegangsbeheer",
    about: "Over deze installatie",
    dppSubtitle: "referentie-DPP · mDPP",
    mdppSubtitle: "moleculaire uitbreiding · mDPP",
  },
});
export type NavTextKey = keyof typeof navText.en;
