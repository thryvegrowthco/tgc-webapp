import * as React from "react";

// The visitor's cookie decision lives in localStorage. Both the consent banner
// and the tracking-script gate read it through `useConsent()`, a
// useSyncExternalStore subscription: the server snapshot (and the first client
// render during hydration) is "unknown", so neither component renders anything
// on the server and there is no hydration mismatch; React then re-renders with
// the stored value straight after hydrating.

const CONSENT_KEY = "cookie_consent";
const CONSENT_EVENT = "thryve:consent-change";

export type Decision = "accepted" | "rejected";

/**
 * - "accepted" / "rejected": a decision is stored.
 * - "none": nothing stored yet (the banner shows).
 * - "unavailable": localStorage is blocked, so treat as decided (no banner) and
 *   keep tracking off.
 * - "unknown": server render and hydration, before the browser is read.
 */
export type ConsentSnapshot = Decision | "none" | "unavailable" | "unknown";

function getSnapshot(): ConsentSnapshot {
  try {
    const stored = window.localStorage.getItem(CONSENT_KEY);
    return stored === "accepted" || stored === "rejected" ? stored : "none";
  } catch {
    return "unavailable";
  }
}

function getServerSnapshot(): ConsentSnapshot {
  return "unknown";
}

// `storage` covers a decision made in another tab, CONSENT_EVENT a click on the
// banner in this one.
function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(CONSENT_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CONSENT_EVENT, onChange);
  };
}

export function useConsent(): ConsentSnapshot {
  return React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function persistConsent(decision: Decision): void {
  try {
    window.localStorage.setItem(CONSENT_KEY, decision);
    window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: decision }));
  } catch {
    // localStorage may be blocked in private/strict-cookie modes — silently
    // fall back to "no consent recorded" which keeps tracking off.
  }
}
