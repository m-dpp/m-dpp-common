import { Button } from "../../design/Button";
import { Modal } from "../../design/Modal";
import { attrs } from "../../i18n/bundles/attrs";
import { useT } from "../../i18n/translate";
import type { NodeType } from "./model";
import { typeKey } from "./values";

/** A change of type that would lose something: what is inside an object or list, or all
 *  but one text of a text per language. `count` is how much. */
export interface PendingType {
  id: string;
  to: NodeType;
  count: number;
}

/** Asks before a change of type that discards something. Open while `pending` is set. */
export function TypeChangeModal({ pending, onKeep, onChange }: { pending: PendingType | null; onKeep: () => void; onChange: (pending: PendingType) => void }) {
  const t = useT(attrs);
  const type = pending ? t(typeKey(pending.to)) : "";
  return (
    <Modal
      open={pending !== null}
      onClose={onKeep}
      title={t("discardTitle")}
      footer={
        <>
          <Button variant="ghost" onClick={onKeep}>
            {t("keepAsIs")}
          </Button>
          <Button variant="primary" onClick={() => (pending ? onChange(pending) : onKeep())}>
            {t("changeTo", { type })}
          </Button>
        </>
      }
    >
      <p>{t.n("discardBody", pending?.count ?? 0, { type })}</p>
    </Modal>
  );
}
