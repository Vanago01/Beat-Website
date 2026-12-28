"use client";

import { Suspense, useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";

type Tab = "beats" | "packs";
const TABS: { key: Tab; label: string }[] = [
  { key: "beats", label: "Beats" },
  { key: "packs", label: "Beat packs" },
];

interface ProducerTabsProps {
  beats: ReactNode;
  beatsCount: number;
  packs: ReactNode;
  packsCount: number;
}

function TabsView({ tab, onSelect, ...props }: ProducerTabsProps & { tab: Tab; onSelect?: (tab: Tab) => void }) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const counts = { beats: props.beatsCount, packs: props.packsCount };

  // Left and right arrows move between the tabs, as screen readers and keyboards expect.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next = tab === "beats" ? "packs" : "beats";
    onSelect?.(next);
    list.current?.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
  };

  return (
    <div>
      <div ref={list} role="tablist" aria-label="Beats and beat packs" onKeyDown={onKeyDown} className="mb-6 flex gap-7 border-b border-white/[0.08]">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`${id}-${t.key}-tab`}
            data-tab={t.key}
            aria-selected={tab === t.key}
            aria-controls={`${id}-${t.key}`}
            tabIndex={tab === t.key ? 0 : -1}
            onClick={() => onSelect?.(t.key)}
            className={cn(
              "-mb-px flex items-baseline gap-2 border-b-2 pb-3 pt-1 font-display text-xl font-bold tracking-tight transition-colors sm:text-2xl",
              tab === t.key ? "border-white text-white" : "border-transparent text-ink-400 hover:text-ink-100",
            )}
          >
            {t.label}
            <span className="font-sans text-sm font-medium tracking-normal text-ink-400">{counts[t.key]}</span>
          </button>
        ))}
      </div>
      {/* Both stay on the page, so the sorting and "Load more" of the beats survive a look at the packs. */}
      {TABS.map((t) => (
        <div key={t.key} role="tabpanel" id={`${id}-${t.key}`} aria-labelledby={`${id}-${t.key}-tab`} hidden={tab !== t.key}>
          {props[t.key]}
        </div>
      ))}
    </div>
  );
}

/** The open tab is in the address (?tab=packs), so going back from a pack returns to the packs. */
function TabsFromAddress(props: ProducerTabsProps) {
  const tab: Tab = useSearchParams().get("tab") === "packs" ? "packs" : "beats";
  const select = (next: Tab) => {
    const url = new URL(window.location.href);
    if (next === "packs") url.searchParams.set("tab", "packs");
    else url.searchParams.delete("tab");
    window.history.replaceState(null, "", url);
  };
  return <TabsView {...props} tab={tab} onSelect={select} />;
}

/** A producer's beats and beat packs, one tab each. */
export function ProducerTabs(props: ProducerTabsProps) {
  return (
    <Suspense fallback={<TabsView {...props} tab="beats" />}>
      <TabsFromAddress {...props} />
    </Suspense>
  );
}
