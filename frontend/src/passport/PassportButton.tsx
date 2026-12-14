import { useState } from "react";
import { Button, type ButtonProps } from "../design";
import { bundle, useLang, useT } from "../i18n/translate";
import { openPassport } from "./open";

export const passportText = bundle({
  en: {
    passport: "Passport ↗",
    hint: "Open this product's passport in a new window. A draft is shown to you as a preview; the public cannot open it.",
  },
  nl: {
    passport: "Paspoort ↗",
    hint: "Open het paspoort van dit product in een nieuw venster. Een concept ziet u als voorbeeld; het publiek kan het niet openen.",
  },
});

export interface PassportButtonProps extends Omit<ButtonProps, "onClick" | "children"> {
  gs1Path: string;
}

/** Opens the product's passport in passport-app — the public page when it is
 *  public, a preview for its owner when it is not. See `./open`. */
export function PassportButton({ gs1Path, size = "sm", variant = "outline", ...rest }: PassportButtonProps) {
  const t = useT(passportText);
  const lang = useLang();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size={size}
      variant={variant}
      title={t("hint")}
      disabled={busy}
      {...rest}
      onClick={async (e) => {
        // in a table row, the row's own click (select, expand) is not meant
        e.stopPropagation();
        setBusy(true);
        try {
          await openPassport(gs1Path, lang);
        } finally {
          setBusy(false);
        }
      }}
    >
      {t("passport")}
    </Button>
  );
}
