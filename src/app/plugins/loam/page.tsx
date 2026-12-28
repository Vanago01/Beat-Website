import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, GripVertical, ListMusic, Map as MapIcon, PencilLine, Repeat2, WifiOff } from "lucide-react";
import { getPluginDownloads, PLUGINS } from "@/lib/plugins";
import { getPluginPricing } from "@/lib/plugin-prices";
import { PluginPurchase } from "@/components/plugins/plugin-purchase";
import { SaleLabel } from "@/components/plugins/sale-label";
import { Skeleton } from "@/components/ui/misc";

const plugin = PLUGINS.loam;

export const metadata: Metadata = {
  title: "Loam - chords, basslines and melodies as MIDI (VST3 for Windows)",
  description:
    "Loam writes MIDI for your track: chords, bass, lead, top line, arp and counter-melody that fit each other. Pick a mood, lock what you like, drag the parts into your DAW. It also builds on a melody of yours. VST3 for Windows.",
  openGraph: {
    title: "Loam - pick a mood, get the MIDI",
    description: "Six parts that fit each other, each in its own piano roll. Drag them into your DAW, or let Loam build on a melody of yours.",
    images: [{ url: "/plugins/loam/share.jpg", width: 1200, height: 675, alt: "The Loam plug-in" }],
  },
};

const STATS = [
  { k: "6", v: "parts, each in its own piano roll" },
  { k: "8", v: "moods, and every blend between them" },
  { k: "4", v: "versions of any idea you bring in" },
];

const FEATURES = [
  {
    icon: MapIcon,
    title: "Moods on a map",
    body: "Aggressive, dark, sad, tense, epic, happy, chill and dreamy lie on one map. Drag the point: near a name you get that mood, between two you get a blend. Intensity decides how far it goes.",
  },
  {
    icon: ListMusic,
    title: "Six parts that belong together",
    body: "Chords, bass, lead, top line, arp and counter-melody share one progression, up to 16 bars long. The bass walks into the next chord, and the counter-melody speaks where the melody rests.",
  },
  {
    icon: PencilLine,
    title: "Melodies with a hook",
    body: "A melody starts from a few notes, brings them back over the next chord, moves on to something new and finds its way home. Loam writes several of each and keeps the one that holds together best.",
  },
  {
    icon: Repeat2,
    title: "Build on mine",
    body: "Drop in a MIDI file or record a melody, a bass or chords. Loam finds the key, then continues it, answers it, varies it or adds the other parts: four versions at a time.",
  },
  {
    icon: GripVertical,
    title: "Drag it into your DAW",
    body: "Take one part or all of them straight from the window, or export .mid files. From there it is ordinary MIDI on your own instruments.",
  },
  {
    icon: WifiOff,
    title: "Works offline",
    body: "Everything is written on your computer. Loam needs no connection, asks for no sign-in and sends nothing anywhere.",
  },
];

const NOTES = [
  {
    title: "Keep what works, rewrite the rest",
    body: "Lock a part and press Generate again: it stays while the others are written to fit it. You can also rewrite a single part, draw, move and resize notes yourself, undo any step, or go back to one of the last 20 results.",
  },
  {
    title: "The sound is yours",
    body: "Loam has a simple sound of its own so you hear what it wrote. It is there for listening, not for the finished track: the notes are the product, and your own synths, keys and basses play them.",
  },
];

const GALLERY = [
  { src: "/plugins/loam/moods.webp", alt: "Loam between the moods Dreamy and Chill, with the bass opened", caption: "Between two moods: half Dreamy, half Chill" },
  { src: "/plugins/loam/continue.webp", alt: "Loam continuing a melody in four versions", caption: "Build on mine: four ways to continue a melody" },
  { src: "/plugins/loam/accompany.webp", alt: "Loam adding chords and a bass to a melody in four versions", caption: "Or chords and a bass written under it" },
];

const INSTALL = [
  "Your browser may warn that the file is not commonly downloaded. Choose to keep it: in Chrome the button reads “Download suspicious file”, in Edge open the three-dot menu beside the file and choose Keep.",
  "Unzip the download and run the Setup file inside.",
  "Windows may show “Windows protected your PC”. Click More info, then Run anyway.",
  "Open your DAW and let it look for new plug-ins. In FL Studio: OPTIONS > Manage plugins > Find installed plugins. Loam is among the generators, not the effects.",
];

const FIRST_STEPS = [
  "Drag the point on the mood map and press Generate.",
  "Press the play button next to it, or start your DAW: Loam plays along.",
  "Lock the parts you like and press Generate again. Arp and counter-melody are off at first: click the circle beside their names.",
  "Drag a part into your project. In FL Studio, drop it on a channel in the channel rack: the playlist does not take MIDI files.",
];

// The pictures are Loam's own window, 1100 x 700 points.
function Screenshot({ src, alt, preload = false, sizes }: { src: string; alt: string; preload?: boolean; sizes: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-900 shadow-[0_40px_120px_-50px_color-mix(in_oklab,var(--color-accent)_70%,transparent)] md:rounded-3xl">
      <Image src={src} alt={alt} width={1920} height={1222} sizes={sizes} preload={preload} className="h-auto w-full" />
    </div>
  );
}

function Steps({ title, aside, steps }: { title: string; aside?: string; steps: string[] }) {
  return (
    <div className="glass rounded-3xl p-6 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-display text-2xl font-bold">{title}</h3>
        {aside && <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-400">{aside}</p>}
      </div>
      <ol className="mt-5 grid gap-4">
        {steps.map((step, i) => (
          <li key={step} className="grid grid-cols-[2rem_1fr] gap-3 border-t border-white/10 pt-4">
            <span className="font-mono text-xs text-accent-300">{String(i + 1).padStart(2, "0")}</span>
            <span className="text-sm leading-relaxed text-ink-200">{step}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export default async function LoamPage() {
  const [files, pricing] = await Promise.all([getPluginDownloads("loam"), getPluginPricing()]);
  // set in Admin → Plug-ins (the catalog's price until then)
  const { price, listPrice, saleEndsAt } = pricing.loam;

  return (
    <div className="relative isolate overflow-hidden">
      <div
        className="absolute inset-x-0 top-0 -z-10 h-[760px] opacity-60 [background:radial-gradient(50%_60%_at_72%_8%,color-mix(in_oklab,var(--color-accent)_38%,transparent),transparent_70%)]"
        aria-hidden
      />

      <div className="mx-auto grid max-w-[1400px] gap-12 px-4 pb-4 pt-10 sm:px-6 md:pt-16 lg:grid-cols-[1.2fr_0.8fr] lg:gap-14 lg:px-8">
        <div>
          <Link href="/plugins" className="mb-6 inline-flex items-center gap-1.5 text-sm text-ink-300 transition-colors hover:text-white">
            <ArrowLeft className="h-4 w-4" aria-hidden /> All plugins
          </Link>
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300">Chords and melodies · VST3 · Windows</p>
          {/* sized so the second line stays on one line on every screen */}
          <h1 className="mt-4 font-display text-[clamp(2.1rem,5.6vw,5rem)] font-extrabold leading-[0.92] tracking-[-0.05em]">
            Loam.
            <br />
            <span className="text-accent-gradient">Moods into MIDI.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-200">
            Pick a mood and Loam writes the parts: chords, a bass, a lead, a top line, an arp and a counter-melody that fit each other.
            Keep what you like, rewrite the rest and drag the MIDI into your DAW.
          </p>
          <dl className="mt-10 grid max-w-xl grid-cols-3 gap-4">
            {STATS.map((s) => (
              <div key={s.v} className="glass rounded-2xl p-4">
                <dt className="text-3xl font-semibold tracking-[-0.03em]">{s.k}</dt>
                <dd className="mt-1 text-xs text-ink-300">{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <aside id="download" className="scroll-mt-24 lg:pt-6" aria-labelledby="download-heading">
          <div className="glass-strong rounded-3xl p-6 sm:p-8">
            <SaleLabel price={price} listPrice={listPrice} fallback="Plug-in" className="block font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300" />
            <h2 id="download-heading" className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em]">
              Get {plugin.name}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-300">
              One payment, by card. Then {plugin.name} is in your account: download it for Windows whenever you need it.
            </p>
            <div className="mt-6">
              <Suspense
                fallback={
                  <div className="grid gap-3" aria-busy>
                    <Skeleton className="h-12 w-40 rounded-2xl" />
                    <Skeleton className="mt-3 h-14 rounded-full" />
                  </div>
                }
              >
                {price && <PluginPurchase plugin="loam" name={plugin.name} price={price} listPrice={listPrice} saleEndsAt={saleEndsAt} files={files} />}
              </Suspense>
            </div>
            <ul className="mt-6 space-y-1.5 border-t border-white/[0.07] pt-5 text-xs leading-relaxed text-ink-400">
              <li>Windows 10 or later, 64-bit. There is no Mac version.</li>
              <li>VST3 and a standalone app</li>
            </ul>
          </div>
        </aside>
      </div>

      <section className="mx-auto mt-12 max-w-[1400px] px-4 sm:px-6 lg:px-8" aria-label="Loam">
        <Screenshot
          src="/plugins/loam/main.webp"
          alt="Loam playing a happy piece: the mood map on the left, and chords, bass, lead, top line, arp and counter-melody in piano rolls of their own"
          preload
          sizes="(min-width: 1400px) 1336px, 100vw"
        />
      </section>

      <section className="mx-auto mt-20 max-w-[1400px] px-4 sm:px-6 lg:px-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300">What is inside</p>
        <h2 className="mt-3 max-w-2xl font-display text-3xl font-extrabold tracking-[-0.03em] md:text-5xl">A start for the track, or the part it still needs.</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="glass rounded-3xl p-6">
              <f.icon className="h-6 w-6 text-accent-300" aria-hidden />
              <p className="mt-4 font-display text-lg font-bold">{f.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-300">{f.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {NOTES.map((n) => (
            <div key={n.title} className="rounded-3xl border border-white/[0.08] p-6">
              <p className="font-display text-lg font-bold">{n.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-300">{n.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-[1400px] px-4 sm:px-6 lg:px-8" aria-label="More of Loam">
        <div className="grid gap-6 md:grid-cols-3">
          {GALLERY.map((shot) => (
            <figure key={shot.src}>
              <Screenshot src={shot.src} alt={shot.alt} sizes="(min-width: 768px) 33vw, 100vw" />
              <figcaption className="mt-3 text-sm text-ink-300">{shot.caption}</figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-[1400px] px-4 sm:px-6 lg:px-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300">After the download</p>
        <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em] md:text-5xl">How to install it.</h2>
        <p className="mt-4 max-w-3xl text-sm leading-relaxed text-ink-300">
          {plugin.name} is new and is not signed with a paid certificate. Because of that your browser and Windows each ask once whether you
          really want it. That is expected for a new program - the steps show what to click.
        </p>
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <Steps title="Windows" aside="Windows 10 or later, 64-bit" steps={INSTALL} />
          <Steps title="First steps" steps={FIRST_STEPS} />
        </div>
        <p className="mt-8 max-w-3xl text-sm leading-relaxed text-ink-400">
          The music you make with {plugin.name} is yours, for money or not, with no credit owed. Once a part is in your project, turn off
          Play with host in {plugin.name} so you don&apos;t hear it twice.
        </p>
      </section>
    </div>
  );
}
