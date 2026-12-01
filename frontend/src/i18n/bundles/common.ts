import { bundle } from "../translate";

/** Words used everywhere. A screen's own text lives in that screen's bundle. */
export const common = bundle({
  en: {
    cancel: "Cancel",
    save: "Save",
    close: "Close",
    remove: "Remove",
    add: "Add",
    edit: "Edit",
    yes: "Yes",
    no: "No",
    none: "none",
    loading: "Loading…",
    signOut: "Sign out",
    apiDocs: "API docs",
    language: "Language",
  },
  nl: {
    cancel: "Annuleren",
    save: "Opslaan",
    close: "Sluiten",
    remove: "Verwijderen",
    add: "Toevoegen",
    edit: "Bewerken",
    yes: "Ja",
    no: "Nee",
    none: "geen",
    loading: "Laden…",
    signOut: "Afmelden",
    apiDocs: "API-documentatie",
    language: "Taal",
  },
});
