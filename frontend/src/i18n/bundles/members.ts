import { bundle } from "../translate";

export const members = bundle({
  en: {
    yourOrganisation: "your organisation",
    title: "Members of {org}",
    subtitle: "The people who may act for this organisation",
    addMember: "＋ Add a member",
    empty: "No members yet",
    who: "Who",
    administrator: "Administrator",
    administratorHint: "May manage this organisation's members and its record",
    self: "This is the access you are using — ask another administrator.",
    deactivated: "deactivated",
    deactivatedHint: "Switched off by a platform administrator",
    notSignedInYet: "not signed in yet",
    removeFrom: "Remove from {org}",
    confirmRemove:
      "Remove {who} from {org}?\n\nThey can no longer act for {org}. Their account, and any other organisation they work for, is untouched.",
    addTitle: "Add a member to {org}",
    addSubmit: "Add member",
    addInfo:
      "The person must already have access to the platform. Someone new first chooses <b>Request access</b> and is accepted by a platform administrator; after that you can add them here.",
    email: "Email address",
    emailPlaceholder: "name@organisation.example",
    mayAdminister: "May administer this organisation",
  },
  nl: {
    yourOrganisation: "uw organisatie",
    title: "Leden van {org}",
    subtitle: "De mensen die namens deze organisatie mogen handelen",
    addMember: "＋ Lid toevoegen",
    empty: "Nog geen leden",
    who: "Wie",
    administrator: "Beheerder",
    administratorHint: "Mag de leden en de gegevens van deze organisatie beheren",
    self: "Dit is de toegang die u zelf gebruikt — vraag het een andere beheerder.",
    deactivated: "gedeactiveerd",
    deactivatedHint: "Uitgeschakeld door een platformbeheerder",
    notSignedInYet: "nog niet aangemeld",
    removeFrom: "Verwijderen uit {org}",
    confirmRemove:
      "{who} verwijderen uit {org}?\n\nDeze persoon kan dan niet meer namens {org} handelen. Het account en eventuele andere organisaties blijven ongemoeid.",
    addTitle: "Lid toevoegen aan {org}",
    addSubmit: "Lid toevoegen",
    addInfo:
      "De persoon moet al toegang tot het platform hebben. Een nieuw iemand kiest eerst <b>Toegang aanvragen</b> en wordt door een platformbeheerder goedgekeurd; daarna kunt u die persoon hier toevoegen.",
    email: "E-mailadres",
    emailPlaceholder: "naam@organisatie.example",
    mayAdminister: "Mag deze organisatie beheren",
  },
});
