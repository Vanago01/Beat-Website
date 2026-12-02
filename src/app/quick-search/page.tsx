import type { Metadata } from "next";
import { QuickSearch } from "@/components/quick-search/quick-search";

export const metadata: Metadata = {
  title: "Quick Search",
  description: "Swipe through beats picked for you. Each one plays from its best part: like it or skip it, and the picks learn your taste.",
};

export default function QuickSearchPage() {
  return (
    // Clipped sideways: a card flying off mustn't widen the page (phones would then shift the top bar).
    <div className="mx-auto max-w-[1200px] overflow-x-clip px-4 pb-16 pt-4 sm:px-6 md:pt-8 lg:px-8 lg:pt-10">
      <QuickSearch
        intro={
          <header>
            <p className="hidden font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300 lg:block">Quick Search</p>
            <h1 className="font-display text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl lg:mt-2 lg:text-6xl">
              <span className="lg:hidden">Quick Search</span>
              <span className="hidden lg:inline">Find your sound, fast</span>
            </h1>
            <p className="mt-1 max-w-xl text-sm text-ink-300 lg:mt-3 lg:text-base">
              Beats play from their best part. Like or skip, and the picks learn your taste.
            </p>
          </header>
        }
      />
    </div>
  );
}
