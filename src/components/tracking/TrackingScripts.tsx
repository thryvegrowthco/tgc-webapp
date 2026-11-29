"use client";

import * as React from "react";
import { buildScripts } from "@/lib/tracking/scripts";
import { useConsent } from "@/lib/tracking/consent";
import type { TrackingPixel } from "@/types/database";

/**
 * Client gate that only injects pixel <Script> tags when the visitor has
 * accepted cookies. useConsent() listens for both the cross-tab `storage`
 * event and the custom `thryve:consent-change` event, so a click on the
 * consent banner in the same tab takes effect immediately without a reload.
 * It reads "unknown" on the server and during hydration, so no script is
 * ever in the server HTML.
 */
export function TrackingScripts({ pixels }: { pixels: TrackingPixel[] }) {
  const consent = useConsent();

  if (consent !== "accepted") return null;

  return (
    <>
      {pixels.map((pixel) => (
        <React.Fragment key={pixel.id}>{buildScripts(pixel)}</React.Fragment>
      ))}
    </>
  );
}
