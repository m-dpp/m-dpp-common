import { useState } from "react";
import { attrs } from "../../i18n/bundles/attrs";
import { useT } from "../../i18n/translate";
import { NodeType, isHttpUrl, isRenderableImageSrc } from "./model";
import s from "./AttrsEditor.module.css";

/** The bundle key of a type's name — translated where it is rendered. */
export function typeKey<N extends NodeType>(type: N): `type_${N}` {
  return `type_${type}`;
}

function shorten(s: string, max = 80): string {
  return s.length > max ? `${s.slice(0, max - 3)}…` : s;
}

/** Small thumbnail for an image-link value; opens the full image in a new tab. Falls back
 *  to the URL as text when it cannot be loaded or is not a renderable source. */
export function ImageThumb({ url, size = "sm" }: { url: string; size?: "sm" | "md" }) {
  const t = useT(attrs);
  const [broken, setBroken] = useState(false);
  const src = url.trim();
  if (!isRenderableImageSrc(src) || broken) {
    return (
      <span className={s.imgBroken} title={broken ? t("imageBroken") : t("imageNotRenderable")}>
        {shorten(src)}
      </span>
    );
  }
  return (
    <a href={src} target="_blank" rel="noreferrer noopener" className={s.imgLink} title={src}>
      <img className={[s.thumb, size === "md" ? s.thumbMd : ""].join(" ")} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
    </a>
  );
}

/** A general link: the URL as an anchor that opens in a new tab. Only ever rendered for an
 *  http(s) URL (`isHttpUrl`), so no other scheme can become clickable. */
export function LinkAnchor({ url }: { url: string }) {
  const href = url.trim();
  if (!isHttpUrl(href)) return <span className={s.imgBroken}>{shorten(href)}</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer noopener" className={s.link} title={href}>
      {shorten(href.replace(/^https?:\/\//i, ""), 72)}
      <span className={s.ext} aria-hidden>↗</span>
    </a>
  );
}
