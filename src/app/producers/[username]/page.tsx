import type { Metadata } from "next";
import { Suspense } from "react";
import { SafeImage } from "@/components/ui/safe-image";
import { notFound } from "next/navigation";
import { BadgeCheck, CalendarDays, MapPin } from "lucide-react";
import { getPublicProducer, getPublishedPacks, searchBeatsCached } from "@/lib/data/catalog";
import { PackCard } from "@/components/packs/pack-card";
import { Avatar } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/misc";
import { SocialIcon } from "@/components/layout/social-icon";
import { ProducerBeats } from "@/components/home/producer-beats";
import { ProducerTabs } from "@/components/home/producer-tabs";
import { OwnProfileLink } from "@/components/home/own-profile-link";
import { MessageButton } from "@/components/messages/message-button";
import { FollowButton, FollowStats } from "@/components/profile/follow";
import { avatarUrl } from "@/lib/storage";
import { formatCompact } from "@/lib/format";
import { SOCIAL_FIELDS, type SocialKey } from "@/lib/constants";
import { hashString } from "@/lib/utils";
import { isSellerRole } from "@/lib/auth";
import { SHARE_IMAGE } from "@/lib/share-image";
import { easedFade } from "@/lib/eased-gradient";
import { LocalTime } from "@/components/ui/local-time";

// The banner eases into the page colour at the bottom.
const BANNER_SHADE = easedFade("to top", "var(--color-ink-950)");

export async function generateMetadata({ params }: PageProps<"/producers/[username]">): Promise<Metadata> {
  const { username } = await params;
  const data = await getPublicProducer(username);
  if (!data) return { title: "Producer" };
  const p = data.profile;
  const name = p.producer_name || p.display_name || p.username;
  const image = avatarUrl(p.avatar_path);
  // Members who don't sell beats have a public page too, but it isn't for search engines.
  if (!isSellerRole(p.role)) {
    return { title: name, description: p.bio?.slice(0, 160) ?? `${name} on VBEATS.`, robots: { index: false } };
  }
  return {
    title: `${name} — Beats & Instrumentals`,
    description: p.bio?.slice(0, 160) ?? `License beats by ${name}.`,
    openGraph: { images: [image ?? SHARE_IMAGE] },
  };
}

function safeUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

async function Producer({ params }: { params: PageProps<"/producers/[username]">["params"] }) {
  const { username } = await params;
  const data = await getPublicProducer(username);
  if (!data) notFound();
  const { profile: p, stats } = data;
  const name = p.producer_name || p.display_name || p.username;
  const producer = isSellerRole(p.role);
  const [beats, packs] = producer
    ? await Promise.all([searchBeatsCached({ p_producer_id: p.id, p_sort: "newest", p_limit: 24 }), getPublishedPacks(60, p.id)])
    : [null, []];
  const socials = (p.social_links ?? {}) as Record<string, unknown>;
  const links = SOCIAL_FIELDS.map((f) => ({ ...f, url: safeUrl(socials[f.key]) })).filter((l) => l.url);
  const banner = p.banner_path ? avatarUrl(p.banner_path) : null;
  const hue = hashString(p.username) % 360;
  const bannerArt = (
    <div
      className="absolute inset-0"
      style={{ background: `radial-gradient(80% 120% at 20% 0%, hsl(${hue} 70% 50% / 0.55), transparent 60%), radial-gradient(70% 100% at 90% 100%, hsl(${(hue + 70) % 360} 70% 45% / 0.45), transparent 60%), var(--color-ink-900)` }}
    />
  );

  const beatsList = beats && <ProducerBeats producerId={p.id} initial={beats} showTotal={packs.length === 0} />;
  const packsList = (
    <div className="grid grid-cols-2 gap-x-4 gap-y-10 pt-2 sm:grid-cols-3 xl:grid-cols-4">
      {packs.map((pk) => (
        <PackCard key={pk.id} pack={pk} />
      ))}
    </div>
  );

  return (
    <>
      <div className="relative h-56 overflow-hidden md:h-72">
        {banner ? (
          <SafeImage src={banner} alt="" fill priority sizes="100vw" className="object-cover" fallback={bannerArt} />
        ) : (
          bannerArt
        )}
        <div className="absolute inset-0" style={{ backgroundImage: BANNER_SHADE }} />
      </div>
      <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8">
        <div className="relative -mt-20 flex flex-col gap-6 md:-mt-24 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-5 md:flex-row md:items-end">
            <Avatar path={p.avatar_path} name={name} size={144} className="ring-[6px] ring-ink-950" />
            <div className="pb-1">
              <h1 className="flex items-center gap-2.5 font-display text-4xl font-extrabold tracking-[-0.04em] md:text-6xl">
                {name}
                {p.is_verified && <BadgeCheck className="h-7 w-7 text-accent-400 md:h-9 md:w-9" />}
              </h1>
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-300">
                <span>@{p.username}</span>
                {p.location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {p.location}
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" /> Joined <LocalTime value={p.created_at} />
                </span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 pb-1">
            {links.map((l) => (
              <a key={l.key} href={l.url!} target="_blank" rel="noopener noreferrer nofollow" className="glass grid h-10 w-10 place-items-center rounded-full text-ink-100 transition hover:bg-white/15 hover:text-white" aria-label={l.label}>
                <SocialIcon name={l.key as SocialKey} />
              </a>
            ))}
            <OwnProfileLink profileId={p.id} />
            {typeof stats.followers === "number" && <FollowButton profileId={p.id} returnTo={`/producers/${p.username}`} />}
            <MessageButton profileId={p.id} returnTo={`/producers/${p.username}`} variant={typeof stats.followers === "number" ? "secondary" : "primary"} />
          </div>
        </div>

        <div className={producer ? "mt-10 grid gap-10 lg:grid-cols-[320px_minmax(0,1fr)]" : "mt-10 max-w-[320px]"}>
          <aside className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {typeof stats.followers === "number" && <FollowStats profileId={p.id} followers={stats.followers} following={stats.following ?? 0} />}
              {producer && [
                { label: "Beats", value: stats.beats },
                { label: "Plays", value: stats.plays },
                { label: "Sales", value: stats.sales },
                { label: "Favorites", value: stats.favorites },
              ].map((s) => (
                <div key={s.label} className="rounded-2xl bg-white/[0.04] px-4 py-3.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-400">{s.label}</p>
                  <p className="mt-1 text-2xl font-semibold tracking-tight">{formatCompact(s.value)}</p>
                </div>
              ))}
            </div>
            {p.bio && (
              <div className="glass rounded-3xl p-5">
                <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-400">About</p>
                <p className="whitespace-pre-line text-sm leading-relaxed text-ink-200">{p.bio}</p>
              </div>
            )}
          </aside>
          {beats && (
            <div className="min-w-0">
              {packs.length === 0 ? (
                beatsList
              ) : beats.total === 0 ? (
                // Beats in a pack on sale are only shown inside the pack.
                <section>
                  <h2 className="mb-5 font-display text-2xl font-bold tracking-tight">Beat packs</h2>
                  {packsList}
                </section>
              ) : (
                <ProducerTabs beats={beatsList} beatsCount={beats.total} packs={packsList} packsCount={packs.length} />
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

export default function ProducerPage({ params }: PageProps<"/producers/[username]">) {
  return (
    <Suspense
      fallback={
        <div>
          <Skeleton className="h-56 rounded-none md:h-72" />
          <div className="mx-auto max-w-[1400px] px-4 sm:px-6 lg:px-8">
            <Skeleton className="-mt-20 h-36 w-36 rounded-full" />
            <Skeleton className="mt-6 h-12 w-80" />
          </div>
        </div>
      }
    >
      <Producer params={params} />
    </Suspense>
  );
}
