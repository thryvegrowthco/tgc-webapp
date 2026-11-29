"use client";

import * as React from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { persistConsent, useConsent, type Decision } from "@/lib/tracking/consent";

/**
 * Bottom-anchored cookie consent bar. Renders only when no decision has been
 * recorded. Accept → tracking pixels fire. Reject → they stay off.
 *
 * Height is the design: on a phone this sits over the bottom of every page until
 * the visitor chooses, so it is one line of copy and two equal buttons (about
 * 129px at 390px wide), not a card. It is welded to the bottom edge so anything
 * the browser floats there overlaps padding rather than a control, and it sits
 * below the mobile nav drawer (z-40) rather than over it.
 *
 * The copy stays purpose-generic on purpose: /privacy enumerates the live
 * providers with per-provider opt-outs, and that list changes when Rachel toggles
 * one in /admin/integrations, while this sentence does not have to.
 *
 * Hydration-safe: useConsent() reports "unknown" on the server and during
 * hydration, so the server emits nothing and the client decides right after.
 * Shows only when nothing is stored ("none"); blocked localStorage counts as
 * decided so the visitor isn't pestered.
 */
export function CookieConsent() {
  const consent = useConsent();
  // Hides the bar on click even when localStorage refuses the write.
  const [dismissed, setDismissed] = React.useState(false);

  if (consent !== "none" || dismissed) return null;

  function decide(decision: Decision) {
    persistConsent(decision);
    setDismissed(true);
  }

  function handleAccept() {
    decide("accepted");
  }

  function handleReject() {
    decide("rejected");
  }

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-muted pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] shadow-[0_-2px_12px_rgba(14,29,25,0.08)] print:hidden"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6 lg:px-8">
        <p className="pr-11 text-sm text-neutral-700 sm:pr-0">
          Cookies help us see how this site is used. The site works either way.{" "}
          <Link
            href="/privacy"
            className="-my-3 inline-block whitespace-nowrap py-3 font-medium text-brand-700 underline underline-offset-2 hover:text-brand-800"
          >
            Learn more
          </Link>
        </p>

        <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-3">
          <Button onClick={handleAccept} className="w-full sm:w-auto">
            Accept
          </Button>
          <Button variant="outline" onClick={handleReject} className="w-full sm:w-auto">
            Reject
          </Button>
          {/* Same decision as Reject, in the corner where a banner's close control
              belongs. Absolute on a phone so it never steals width from the copy. */}
          <button
            type="button"
            onClick={handleReject}
            aria-label="Dismiss and decline cookies"
            className="absolute right-1 top-1 flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-neutral-500 transition-colors hover:text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 sm:static"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
