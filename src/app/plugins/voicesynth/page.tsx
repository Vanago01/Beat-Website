import type { Metadata } from "next";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Cable, HeartPulse, LibraryBig, MicVocal, PencilRuler, Spline } from "lucide-react";
import { getPluginDownloads, PLUGINS } from "@/lib/plugins";
import { getPluginPricing } from "@/lib/plugin-prices";
import { PluginPurchase } from "@/components/plugins/plugin-purchase";
import { SaleLabel } from "@/components/plugins/sale-label";
import { Skeleton } from "@/components/ui/misc";

const plugin = PLUGINS.voicesynth;

export const metadata: Metadata = {
  title: "VoiceSynth - sing into a microphone, hear a synthesizer (VST3, Audio Unit)",
  description:
    "VoiceSynth turns a sung voice into a synthesizer: it follows your pitch, your slides and your vibrato and plays them on a lead, a bass or a pad. 123 sounds, notes you can edit, MIDI out. For Windows and Mac.",
  openGraph: {
    title: "VoiceSynth - sing into a microphone, hear a synthesizer",
    description: "Your voice plays a lead, a bass or a pad. 123 sounds, notes you can edit, MIDI out.",
    images: [{ url: "/plugins/voicesynth/share.jpg", width: 1200, height: 675, alt: "The VoiceSynth plug-in" }],
  },
};

const STATS = [
  { k: "123", v: "sounds: leads, basses, synths" },
  { k: "MIDI", v: "out: your voice plays any instrument" },
  { k: "5 min", v: "takes, recorded inside the plug-in" },
];

const FEATURES = [
  {
    icon: MicVocal,
    title: "Your voice plays the synthesizer",
    body: "VoiceSynth follows the pitch of what you sing and plays it on a synthesizer of its own, with your timing and your loudness. Your voice itself passes through without delay.",
  },
  {
    icon: HeartPulse,
    title: "ALIVE: it does what the voice does",
    body: "It keeps your vibrato and the slides between notes, closes with the consonants, opens with the vowels and breathes where you breathe. A line sounds sung, not held down on a key.",
  },
  {
    icon: PencilRuler,
    title: "NOTES: sing it in, then edit it",
    body: "Record a take inside the plug-in and what you sang is there as notes. Select, draw, cut, delete, stretch and slide them with the tools of a piano roll, then play it back with any sound.",
  },
  {
    icon: Spline,
    title: "DESIGN: the sound, drawn",
    body: "Live pictures of the oscillators, the filter, the envelope, the modulation and the effects. Take hold of a picture and drag it to shape the sound.",
  },
  {
    icon: LibraryBig,
    title: "123 sounds",
    body: "40 leads, 40 basses and 43 other synths: analog leads, 808s and Reese basses, pads, keys, bells and arpeggios. Save your own next to them.",
  },
  {
    icon: Cable,
    title: "MIDI out and export",
    body: "Every note leaves on a MIDI output, so your voice can play any other instrument too. EXPORT writes a take as a WAV file with a MIDI file beside it.",
  },
];

// Three to a row, then the other two families of sounds, two to a row (`wide`): the
// picture at the top of the page is a lead, and each family has a colour of its own.
const GALLERY = [
  { src: "/plugins/voicesynth/notes.webp", alt: "The NOTES view of VoiceSynth", caption: "NOTES: what you sang, as notes you can edit", wide: false },
  { src: "/plugins/voicesynth/design.webp", alt: "The DESIGN view of VoiceSynth", caption: "DESIGN: drag the pictures to shape the sound", wide: false },
  { src: "/plugins/voicesynth/sounds.webp", alt: "The list of sounds of VoiceSynth", caption: "123 sounds in three families", wide: false },
  {
    src: "/plugins/voicesynth/bass.webp",
    alt: "VoiceSynth playing a bass, Wobble Bass, in the orange of the basses",
    caption: "BASS: 40 basses, from 808s to wobbles (here Wobble Bass)",
    wide: true,
  },
  {
    src: "/plugins/voicesynth/synth.webp",
    alt: "VoiceSynth playing a pad, Pad Synth, in the blue of the synths, holding the notes that were sung",
    caption: "SYNTH: 43 pads, keys, bells and arpeggios (here Pad Synth)",
    wide: true,
  },
];

const INSTALL = [
  {
    system: "Windows",
    needs: "Windows 10 or later, 64-bit",
    steps: [
      "Your browser may warn that the file is not commonly downloaded. Choose to keep it: in Chrome the button reads “Download suspicious file”, in Edge open the three-dot menu beside the file and choose Keep.",
      "Unzip the download and run the Setup file inside.",
      "Windows may show “Windows protected your PC”. Click More info, then Run anyway.",
      "Open your DAW and let it look for new plug-ins. In FL Studio: OPTIONS > Manage plugins > Find installed plugins. VoiceSynth is among the effects.",
      "Open VoiceSynth on a track. The first time, it asks you to sign in with the VBEATS account you bought it with: you do this once on each computer, and from then on it works offline too.",
    ],
  },
  {
    system: "Mac",
    needs: "macOS 11 or later, Apple Silicon and Intel",
    steps: [
      "If your browser warns that the file is not commonly downloaded, choose to keep it.",
      "Unzip the download and open the .pkg file inside.",
      "macOS says it could not verify the package. Open System Settings > Privacy & Security, scroll down and click Open Anyway.",
      "Open your DAW. Logic and GarageBand use the Audio Unit, other DAWs the VST3. VoiceSynth is among the effects.",
      "Open VoiceSynth on a track. The first time, it asks you to sign in with the VBEATS account you bought it with: you do this once on each computer, and from then on it works offline too.",
    ],
  },
];

// The window of the plug-in, whole (64 : 41).
function Screenshot({ src, alt, priority = false, sizes }: { src: string; alt: string; priority?: boolean; sizes: string }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-900 shadow-[0_40px_120px_-50px_color-mix(in_oklab,var(--color-accent)_70%,transparent)] md:rounded-3xl">
      <Image src={src} alt={alt} width={1600} height={1025} sizes={sizes} priority={priority} className="h-auto w-full" />
    </div>
  );
}

export default async function VoiceSynthPage() {
  const [files, pricing] = await Promise.all([getPluginDownloads("voicesynth"), getPluginPricing()]);
  // set in Admin → Plug-ins (the catalog's price until then)
  const { price, listPrice, saleEndsAt } = pricing.voicesynth;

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
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300">Voice to instrument · VST3 · Audio Unit</p>
          {/* a longer name than DLAY's: a size smaller, so it stays on one line on every screen */}
          <h1 className="mt-4 font-display text-[clamp(2.5rem,7vw,5.6rem)] font-extrabold leading-[0.92] tracking-[-0.05em]">
            VoiceSynth.
            <br />
            <span className="text-accent-gradient">Sing a synth.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-200">
            Sing into a microphone and hear a synthesizer. VoiceSynth follows the pitch of your voice and plays it on a lead, a bass or a
            pad of its own, with your timing, your slides and your vibrato.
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
              One payment, by card. Then {plugin.name} is in your account: download it for Windows or Mac whenever you need it.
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
                {price && <PluginPurchase plugin="voicesynth" name={plugin.name} price={price} listPrice={listPrice} saleEndsAt={saleEndsAt} files={files} />}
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

      <section className="mx-auto mt-12 max-w-[1400px] px-4 sm:px-6 lg:px-8" aria-label="VoiceSynth">
        <Screenshot
          src="/plugins/voicesynth/main.webp"
          alt="VoiceSynth: the voice and the synthesizer following it, the keyboard and the six modules of the sound"
          priority
          sizes="(min-width: 1400px) 1336px, 100vw"
        />
      </section>

      <section className="mx-auto mt-20 max-w-[1400px] px-4 sm:px-6 lg:px-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-accent-300">What is inside</p>
        <h2 className="mt-3 max-w-2xl font-display text-3xl font-extrabold tracking-[-0.03em] md:text-5xl">An instrument you play by singing.</h2>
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

      <section className="mx-auto mt-20 max-w-[1400px] px-4 sm:px-6 lg:px-8" aria-label="More of VoiceSynth">
        <div className="grid gap-6 md:grid-cols-6">
          {GALLERY.map((shot) => (
            <figure key={shot.src} className={shot.wide ? "md:col-span-3" : "md:col-span-2"}>
              <Screenshot src={shot.src} alt={shot.alt} sizes={shot.wide ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 768px) 33vw, 100vw"} />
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
          {plugin.name} is an effect: it goes on the track your microphone is on, like a reverb. Use headphones while you sing - if the
          synthesizer comes out of loudspeakers, the microphone hears it too.
        </p>
      </section>
    </div>
  );
}
