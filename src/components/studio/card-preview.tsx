"use client";

import type { ReactNode } from "react";
import { BeatCard } from "@/components/beats/beat-card";
import { PackCard } from "@/components/packs/pack-card";
import { Card } from "@/components/ui/misc";
import type { BeatCard as BeatCardType } from "@/lib/types";
import type { PackCardRow } from "@/lib/packs";

/** The producer as buyers see them on a card. */
export interface PreviewProducer {
  username: string;
  name: string;
  verified: boolean;
}

/**
 * A beat or pack as it will appear in the marketplace, built from what's in the upload form so far
 * and updated as it changes. It is only a picture of the card: nothing in it can be clicked.
 */
function CardPreview({ what, children }: { what: "beat" | "pack"; children: ReactNode }) {
  return (
    <Card className="p-5">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-400">Preview</p>
      <p className="mt-2 text-sm text-ink-200">How buyers will see your {what} on the website.</p>
      <div inert className="mx-auto mt-4 w-full max-w-[240px] select-none" data-testid={`${what}-preview`}>
        {children}
      </div>
    </Card>
  );
}

export function BeatPreview({ beat, coverSrc }: { beat: BeatCardType; coverSrc?: string | null }) {
  return (
    <CardPreview what="beat">
      <BeatCard beat={beat} coverSrc={coverSrc} prefetch={false} />
    </CardPreview>
  );
}

export function PackPreview({ pack, coverSrc }: { pack: PackCardRow; coverSrc?: string | null }) {
  return (
    <CardPreview what="pack">
      {/* Room for the stack of cards peeking out above the cover. */}
      <div className="pt-2">
        <PackCard pack={pack} coverSrc={coverSrc} prefetch={false} />
      </div>
    </CardPreview>
  );
}
