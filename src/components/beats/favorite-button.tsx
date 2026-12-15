"use client";

import { Heart } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { useFavorites } from "@/stores/favorites";
import { useAuth } from "@/components/providers/auth-provider";
import { cn } from "@/lib/utils";

export function FavoriteButton({
  beatId,
  className,
  size = "md",
  variant = "glass",
}: {
  beatId: string;
  className?: string;
  size?: "sm" | "md";
  variant?: "glass" | "plain";
}) {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const active = useFavorites((s) => s.ids.has(beatId));
  const toggle = useFavorites((s) => s.toggle);
  // Each tap replays the heart's reaction: a squash, a pop past full size and a settle, plus a
  // ring and sparks when it is saved (a lighter dip when it is taken back out).
  const [pop, setPop] = useState<{ n: number; on: boolean }>({ n: 0, on: false });

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? "Remove from favorites" : "Add to favorites"}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!user) {
          toast("Sign in to save favorites", {
            action: { label: "Sign in", onClick: () => router.push(`/login?next=${encodeURIComponent(pathname)}`) },
          });
          return;
        }
        setPop((p) => ({ n: p.n + 1, on: !active }));
        const result = await toggle(beatId);
        if (result === true) toast.success("Saved to favorites");
      }}
      className={cn(
        "hit-area relative grid shrink-0 place-items-center rounded-full transition-all duration-200 active:scale-90",
        size === "md" ? "h-9 w-9" : "h-8 w-8",
        variant === "glass" ? "glass hover:bg-white/15" : "hover:bg-white/[0.07]",
        active ? "text-heart" : "text-ink-100 hover:text-white",
        className,
      )}
    >
      {pop.n > 0 && pop.on && (
        <span key={`b${pop.n}`} className="pointer-events-none absolute inset-0" aria-hidden>
          <span className="heart-ring" />
          <span className="heart-sparks" />
        </span>
      )}
      <Heart
        key={pop.n}
        className={cn(
          size === "md" ? "h-4 w-4" : "h-[15px] w-[15px]",
          active && "fill-current",
          pop.n > 0 && (pop.on ? "heart-pop" : "heart-dip"),
        )}
      />
    </button>
  );
}
