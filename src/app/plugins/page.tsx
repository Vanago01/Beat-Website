import type { Metadata } from "next";
import { PackagePlus } from "lucide-react";
import { PLUGIN_LIST } from "@/lib/plugin-catalog";
import { PluginCard } from "@/components/plugins/plugin-card";
import { getPluginPricing } from "@/lib/plugin-prices";

export const metadata: Metadata = {
  title: "Plugins",
  description: "Plug-ins for producers: effects for your DAW, for Windows and Mac. See what each one does, what it costs and how to get it.",
};

export default async function PluginsPage() {
  const pricing = await getPluginPricing();
  return (
    <div className="mx-auto max-w-[1400px] px-4 pb-10 pt-8 sm:px-6 md:pt-12 lg:px-8">
      <header className="mb-10 flex flex-col gap-3 md:mb-12">
        <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300">Tools for producers</p>
        <h1 className="font-display text-5xl font-extrabold tracking-[-0.045em] md:text-7xl">Plugins</h1>
        <p className="max-w-xl text-ink-300">Effects for your DAW, for Windows and Mac. Open one to see what it does and how to get it.</p>
      </header>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
        {PLUGIN_LIST.map((plugin, i) => (
          <PluginCard key={plugin.slug} plugin={plugin} pricing={pricing[plugin.slug]} eager={i < 3} />
        ))}
        {/* As tall as a card, so the row stays even. */}
        <div className="flex min-h-56 flex-col items-center justify-center rounded-[1.75rem] border border-dashed border-white/[0.12] p-8 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/[0.1] bg-white/[0.03] text-ink-300">
            <PackagePlus className="h-6 w-6" aria-hidden />
          </span>
          <p className="mt-4 font-display text-xl font-bold tracking-tight text-ink-100">More plugins on the way</p>
          <p className="mt-1 text-sm text-ink-400">New ones will show up here.</p>
        </div>
      </div>
    </div>
  );
}
