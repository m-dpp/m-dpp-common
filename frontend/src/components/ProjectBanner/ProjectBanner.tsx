import { ReactNode } from "react";
import { Card, CardBody, CardHeader, Chip } from "../../design";
import { banner } from "../../i18n/bundles/banner";
import { useT } from "../../i18n/translate";
import { MDPP_PROJECT, type ProjectConfig } from "./config";
import s from "./ProjectBanner.module.css";

export interface ProjectBannerProps {
  /** Defaults to the shared `MDPP_PROJECT`. */
  config?: ProjectConfig;
  /** `services[].key` of the app showing this — gets a "you are here" chip. */
  currentService?: string;
  /** The ONE app-specific line, under the description. Keep it to a sentence. */
  appNote?: ReactNode;
}

type BannerKey = keyof typeof banner.en;

/** English sentence → its key in the bundle. The config holds English text;
 *  this is how the banner finds the same sentence in the reader's language. */
const KEY_OF_TEXT = new Map<string, BannerKey>(
  (Object.keys(banner.en) as BannerKey[]).map((k) => [banner.en[k], k]),
);

/**
 * The project-information banner, shared by every mDPP front-end so the
 * description, partners, funding and contacts are written once. Presentation
 * only — it fetches nothing.
 */
export function ProjectBanner({ config = MDPP_PROJECT, currentService, appNote }: ProjectBannerProps) {
  const t = useT(banner);
  // Prose that is in the bundle is shown in the reader's language; anything
  // else (a name, or text of a config an app wrote itself) is shown as given.
  const tx = (text: string): string => {
    const key = KEY_OF_TEXT.get(text);
    return key ? t(key) : text;
  };
  return (
    <>
      <Card>
        <div className={s.hero}>
          <span className="mdpp-row">
            <Chip tone="accent">{config.name}</Chip>
            <span className="mdpp-muted mdpp-sm">{config.fullName}</span>
          </span>
          <h1>{tx(config.tagline)}</h1>
          <p className={s.desc}>{tx(config.description)}</p>
          {appNote && <p className={s.appNote}>{appNote}</p>}
        </div>
      </Card>

      <div className={s.grid3}>
        {config.services.map((svc) => (
          <Card key={svc.key}>
            <CardBody className={s.service}>
              <div className={s.serviceHead}>
                <strong>{svc.name}</strong>
                {svc.key === currentService && <Chip tone="ok" dot>{t("youAreHere")}</Chip>}
              </div>
              <span className={s.serviceRole}>{tx(svc.role)}</span>
              <p className="mdpp-sm mdpp-text-2">{tx(svc.description)}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <div className={s.grid2}>
        <Card>
          <CardHeader title={t("partnersTitle")} />
          <CardBody className={s.list}>
            {config.partners.map((p) => (
              <div key={p.name} className={s.li}>
                <span>{p.name}</span>
                <span className={s.liSub}>{tx(p.role)}</span>
              </div>
            ))}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("standardsTitle")} />
          <CardBody className={s.list}>
            {config.standards.map((st) => (
              <div key={st.name} className={s.li}>
                <a href={st.url} target="_blank" rel="noreferrer">{tx(st.name)}</a>
                <span className={s.liSub}>{tx(st.detail)}</span>
              </div>
            ))}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("fundingTitle")} />
          <CardBody className={s.list}>
            <p>{tx(config.funding.text)}</p>
            {config.funding.note && <span className={s.note}>{config.funding.note}</span>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("contactTitle")} />
          <CardBody className={s.list}>
            <p>{config.contact.text}</p>
            {config.contact.people.map((c) => (
              <div key={c.email} className={s.li}>
                <span>{c.name}</span>
                <a className={s.liSub} href={`mailto:${c.email}`}>{c.email}</a>
              </div>
            ))}
            {config.contact.note && <span className={s.note}>{config.contact.note}</span>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("contributorsTitle")} subtitle={`${config.contributors.length}`} />
          <CardBody className={s.list}>
            {config.contributors.map((c) => (
              <div key={c.name} className={s.li}>
                <span className="mdpp-row" style={{ gap: 6 }}>
                  <span>{c.name}</span>
                  {c.email && <a className={s.liSub} href={`mailto:${c.email}`}>{c.email}</a>}
                </span>
                <span className={s.liSub}>{c.role}</span>
              </div>
            ))}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t("linksTitle")} />
          <CardBody className={[s.list, s.links].join(" ")}>
            {config.links.map((l) => (
              <div key={l.href} className={s.li}>
                <a href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{tx(l.label)}</a>
                {l.description && <span className={s.liSub}>{tx(l.description)}</span>}
              </div>
            ))}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
