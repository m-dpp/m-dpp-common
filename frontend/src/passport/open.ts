/**
 * Opening a product's passport in passport-app, from either application.
 *
 * Always as a PREVIEW request: a form posted to passport-app with the session's
 * access token in the body. passport-app then decides — a product that is
 * already public is answered with a redirect to its public address (and shown
 * as everybody sees it); a draft is shown to its owner with a banner saying so.
 * The caller therefore needs to know nothing about the product's status, which
 * matters for mdpp-app: it holds identifiers, not products.
 *
 * A POST, not a link, so that the token is never part of an address. It is the
 * same token every API call already sends, to one more service of the same
 * installation, which passes it on and keeps nothing.
 */

import { identityStore } from "../api/identity";
import { authStore } from "../auth/store";

/** Where passport-app is. `VITE_PASSPORT_BASE` when set; otherwise the same
 *  installation: `dpp.<domain>` and `mdpp.<domain>` have `passport.<domain>`
 *  beside them, and a laptop without the front door has it on port 3004. */
export function passportBase(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const set = env?.VITE_PASSPORT_BASE?.trim();
  if (set) return set.replace(/\/+$/, "");
  const { protocol, hostname, port } = window.location;
  const m = /^(?:dpp|mdpp)\.(.+)$/.exec(hostname);
  if (m) return `${protocol}//passport.${m[1]}${port ? `:${port}` : ""}`;
  return `${protocol}//${hostname}:3004`;
}

/** The public address of a passport — what a QR code holds. */
export function passportUrl(gs1Path: string): string {
  return `${passportBase()}/${gs1Path.split("/").map(encodeURIComponent).join("/")}`;
}

export async function openPassport(gs1Path: string, lang?: string): Promise<void> {
  // The window is opened NOW, inside the click, and the form is aimed at it
  // afterwards: renewing a token takes a moment, and a browser blocks a window
  // opened after one as a pop-up.
  const name = `mdpp-passport-${Date.now()}`;
  const opened = window.open("", name);

  if (authStore.getAccessToken() === null && authStore.getTokens() !== null) await authStore.renew();
  const token = authStore.getAccessToken();
  const base = passportBase();
  const path = gs1Path.split("/").map(encodeURIComponent).join("/");

  if (!token) {
    // nobody signed in: there is only the public passport to show
    const url = `${base}/${path}`;
    if (opened) opened.location.href = url;
    else window.open(url, "_blank");
    return;
  }

  const form = document.createElement("form");
  form.method = "post";
  form.action = `${base}/preview/${path}`;
  form.target = opened ? name : "_blank";
  form.style.display = "none";
  const fields: Record<string, string | null | undefined> = {
    access_token: token,
    acting_org: identityStore.getOrganisation(),
    lang,
  };
  for (const [key, value] of Object.entries(fields)) {
    if (!value) continue;
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = key;
    input.value = value;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
  form.remove();
}
