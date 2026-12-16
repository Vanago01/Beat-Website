"use client";

import { BeatCard } from "@/components/beats/beat-card";
import { Card } from "@/components/ui/misc";
import type { BeatCard as BeatCardType } from "@/lib/types";

/** The producer as buyers see them on a beat card. */
export interface PreviewProducer {
  username: string;
  name: string;
  verified: boolean;
}

/**
 * The beat as it will appear in the marketplace, built from what's in the upload form so far and
 * updated as it changes. It is only a picture of the card: nothing in it can be clicked.
 */
export function BeatPreview({ beat, coverSrc }: { beat: BeatCardType; coverSrc?: string | null }) {
  return (
    <Card className="p-5">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-ink-400">Preview</p>
      <p className="mt-2 text-sm text-ink-200">How buyers will see your beat on the website.</p>
      <div inert className="mx-auto mt-4 w-full max-w-[240px] select-none" data-testid="beat-preview">
        <BeatCard beat={beat} coverSrc={coverSrc} prefetch={false} />
      </div>
    </Card>
  );
}
