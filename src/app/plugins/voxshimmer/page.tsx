import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, AudioWaveform, Infinity, Layers, Moon, Sparkles, Spline } from "lucide-react";
import { getPluginDownloads, PLUGINS } from "@/lib/plugins";
import { PluginDownload } from "@/components/plugins/plugin-download";
import { Skeleton } from "@/components/ui/misc";

const plugin = PLUGINS.voxshimmer;

export const metadata: Metadata = {
  title: "VOXSHIMMER - free vocal shimmer plug-in (VST3, Audio Unit)",
  description:
    "VOXSHIMMER turns a voice into atmosphere: a shimmer reverb with nine spaces, a choir made from your own voice, reverse swells, grains and a freeze you can sing over. Free for members, for Windows and Mac.",
  openGraph: {
    title: "VOXSHIMMER - free vocal shimmer plug-in",
    description: "Shimmer reverb, octave choir, reverse swells, grains and freeze for vocals. Free for members.",
    images: [{ url: "/plugins/voxshimmer/share.jpg", width: 1200, height: 675, alt: "The VOXSHIMMER plug-in" }],
  },
};

const STATS = [
  { k: "8", v: "engines on one voice" },
  { k: "128", v: "presets, 6 categories" },
  { k: "Free", v: "for every member" },
];

const FEATURES = [
  {
    icon: Sparkles,
    title: "Nine spaces that shimmer",
    body: "From Large Hall and Cathedral to Cloud, Bloom and Frozen Atmosphere. Three pitched layers feed the tail back into itself, each with its own interval.",
  },
  {
    icon: Layers,
    title: "A choir from one voice",
    body: "Up to eight transposed copies of the singer, with the character of the voice kept: an octave up is the same singer, not a smaller one.",
  },
  {
    icon: Infinity,
    title: "Freeze, reverse and grains",
    body: "FREEZE holds the sound of the tail while you keep singing over it. Swells arrive before the note, and a granular cloud scatters the voice in seven modes.",
  },
  {
    icon: Moon,
    title: "One dial for the dream",
    body: "DREAM turns up the whole treatment at once. BLOOM lets the tail build into an endless texture, and Vocal to Pad fades the voice into a sustained pad.",
  },
  {
    icon: Spline,
    title: "Morph and Evolve",
    body: "An XY pad moves between four states of the whole plug-in. Draw a curve and eight things follow it in time with your song. Four LFOs go wherever you drag them.",
  },
  {
    icon: AudioWaveform,
    title: "Made for sessions",
    body: "128 presets with search and favourites, a resizable window, undo, redo and A/B, a description on every control, full automation, and no clicks when a control or a preset changes.",
  },
];

const GALLERY = [
  { src: "/plugins/voxshimmer/spectral.webp", alt: "The SPECTRAL page of VOXSHIMMER", caption: "SPECTRAL: hold, shift and dissolve the partials of a voice" },
  { src: "/plugins/voxshimmer/mod.webp", alt: "The MOD page of VOXSHIMMER", caption: "MOD: four LFOs and a matrix you drag onto" },
  { src: "/plugins/voxshimmer/presets.webp", alt: "The preset library of VOXSHIMMER", caption: "The preset library" },
];

const INSTALL = [
  {
    system: "Windows",
    needs: "Windows 10 or later, 64-bit",
    steps: [
      "Your browser may warn that the file is not commonly downloaded. Choose to keep it: in Chrome the button reads “Download suspicious file”, in Edge open the three-dot menu beside the file and choose Keep.",
      "Unzip the download and run the Setup file inside.",
      "Windows may show “Windows protected your PC”. Click More info, then Run anyway.",
      "Open your DAW and let it look for new plug-ins. In FL Studio: OPTIONS > Manage plugins > Find installed plugins.",
      "Open VOXSHIMMER on a track. The first time, it asks you to sign in with your VBEATS account: you do this once on each computer, and from then on it works offline too.",
    ],
  },
  {
    system: "Mac",
    needs: "macOS 11 or later, Apple Silicon and Intel",
    steps: [
      "If your browser warns that the file is not commonly downloaded, choose to keep it.",
      "Unzip the download and open the .pkg file inside.",
      "macOS says it could not verify the package. Open System Settings > Privacy & Security, scroll down and click Open Anyway.",
      "Open your DAW. Logic and GarageBand use the Audio Unit, Ableton Live and FL Studio the VST3.",
      "Open VOXSHIMMER on a track. The first time, it asks you to sign in with your VBEATS account: you do this once on each computer, and from then on it works offline too.",
    ],
  },
];

function Screenshot({ src, alt, priority = false, sizes }: { src: string; alt: string; priority?: boolean; sizes: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-900 shadow-[0_40px_120px_-50px_color-mix(in_oklab,var(--color-accent)_70%,transparent)] md:rounded-3xl">
      <Image src={src} alt={alt} width={1920} height={1080} sizes={sizes} priority={priority} className="h-auto w-full" />
    </div>
  );
}

export default async function VoxshimmerPage() {
  const files = await getPluginDownloads("voxshimmer");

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
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300">Free plug-in · VST3 · Audio Unit</p>
          {/* a longer name than DLAY's: a size smaller, so it stays on one line on every screen */}
          <h1 className="mt-4 font-display text-[clamp(2.5rem,7vw,5.6rem)] font-extrabold leading-[0.92] tracking-[-0.05em]">
            VOXSHIMMER.
            <br />
            <span className="text-accent-gradient">Sing into space.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-200">
            An ethereal vocal designer: a shimmer reverb with nine spaces, a choir made from your own voice, swells that arrive before the
            note, and a freeze that holds the moment while you keep singing.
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
            <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300">Members only</p>
            <h2 id="download-heading" className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em]">
              Free download
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-300">
              VOXSHIMMER is free for everyone with an account. Signing up takes a minute and costs nothing.
            </p>
            <div className="mt-6">
              <Suspense
                fallback={
                  <div className="grid gap-3" aria-busy>
                    <Skeleton className="h-14 rounded-full" />
                    <Skeleton className="h-14 rounded-full" />
                  </div>
                }
              >
                <PluginDownload plugin="voxshimmer" files={files} />
              </Suspense>
            </div>
            <ul className="mt-6 space-y-1.5 border-t border-white/[0.07] pt-5 text-xs leading-relaxed text-ink-400">
              <li>Windows 10 or later, 64-bit</li>
              <li>macOS 11 or later, Apple Silicon and Intel</li>
              <li>VST3, Audio Unit and a standalone app</li>
            </ul>
          </div>
        </aside>
      </div>

      <section className="mx-auto mt-12 max-w-[1400px] px-4 sm:px-6 lg:px-8" aria-label="VOXSHIMMER">
        <Screenshot
          src="/plugins/voxshimmer/main.webp"
          alt="VOXSHIMMER: the ten main controls, the display and the shimmer reverb page, with FREEZE held"
          priority
          sizes="(min-width: 1400px) 1336px, 100vw"
        />
      </section>

      <section className="mx-auto mt-20 max-w-[1400px] px-4 sm:px-6 lg:px-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300">What is inside</p>
        <h2 className="mt-3 max-w-2xl font-display text-3xl font-extrabold tracking-[-0.03em] md:text-5xl">One voice in, a whole sky out.</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="glass rounded-3xl p-6">
              <f.icon className="h-6 w-6 text-accent-300" aria-hidden />
              <p className="mt-4 font-display text-lg font-bold">{f.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-300">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-20 max-w-[1400px] px-4 sm:px-6 lg:px-8" aria-label="More of VOXSHIMMER">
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
          {plugin.name} is new and is not signed with a paid certificate. Because of that your browser and your system each ask once
          whether you really want it. That is expected for a new program - the steps show what to click.
        </p>
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          {INSTALL.map((guide) => (
            <div key={guide.system} className="glass rounded-3xl p-6 sm:p-8">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 className="font-display text-2xl font-bold">{guide.system}</h3>
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-ink-400">{guide.needs}</p>
              </div>
              <ol className="mt-5 grid gap-4">
                {guide.steps.map((step, i) => (
                  <li key={step} className="grid grid-cols-[2rem_1fr] gap-3 border-t border-white/10 pt-4">
                    <span className="font-mono text-xs text-accent-300">{String(i + 1).padStart(2, "0")}</span>
                    <span className="text-sm leading-relaxed text-ink-200">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
        <p className="mt-8 max-w-3xl text-sm leading-relaxed text-ink-400">
          {plugin.name} is free with any VBEATS account: you sign in once in the plug-in on each computer, on as many computers as you like.
          Using it places no conditions on the music you make with it.
        </p>
      </section>
    </div>
  );
}
