"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Heart,
  Library,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  PlugZap,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Shuffle,
  Store,
  User,
  X,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "./logo";
import { SearchOverlay } from "./search-overlay";
import { CurrencySwitch } from "./currency-switch";
import { NotificationsButton } from "@/components/notifications/notifications-button";
import { Dropdown, MenuItem } from "@/components/ui/controls";
import { Sheet } from "@/components/ui/overlay";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { useAuth } from "@/components/providers/auth-provider";
import { useCart } from "@/stores/cart";
import { useFavorites } from "@/stores/favorites";
import { useMessages } from "@/stores/messages";
import { useNotifications } from "@/stores/notifications";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  /** Below 1600 px, just this icon (the label is still read out and shown on hover). */
  icon?: LucideIcon;
  /** What the top bar says below 1440 px, where the full labels don't all fit (tablets in landscape, small laptops). */
  short?: string;
  /** Only in the top bar from 1280 px (the menu always has it). */
  fromXl?: boolean;
  /** Pages without a link of their own that light this one up. */
  also?: readonly string[];
}

// From 1024 px every page is in the top bar; below that, in the menu.
const NAV: NavItem[] = [
  // The logo leads home too, so narrower bars leave this one out.
  { href: "/", label: "Home", fromXl: true },
  { href: "/quick-search", label: "Quick Search", icon: Shuffle },
  // Beat packs are part of Explore (its Beats | Beat packs switch), not a link of their own.
  { href: "/beats", label: "Explore Beats", short: "Beats", also: ["/packs"] },
  { href: "/producers", label: "Producers" },
  { href: "/sell", label: "Sell Beats" },
  { href: "/plugins", label: "Plugins" },
];

function isActive(pathname: string | null, href: string, also: readonly string[] = []) {
  if (!pathname) return false;
  return [href, ...also].some((h) => (h === "/" ? pathname === "/" : pathname === h || pathname.startsWith(`${h}/`)));
}

const newestAdd = (items: { addedAt: number }[]) => items.reduce((m, i) => Math.max(m, i.addedAt ?? 0), 0);

function CartButton() {
  const count = useCart((s) => s.items.length);
  const setOpen = useCart((s) => s.setOpen);
  // Something just went into the cart (not a cart restored from an earlier visit): the bag hops
  // and the count pops, so the eye goes to where it went.
  const [hop, setHop] = useState(0);
  useEffect(
    () =>
      useCart.subscribe((s, prev) => {
        const added = newestAdd(s.items);
        if (added > newestAdd(prev.items) && Date.now() - added < 2000) setHop((h) => h + 1);
      }),
    [],
  );
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="relative grid h-10 w-10 place-items-center rounded-full text-ink-100 transition hover:bg-white/[0.08] hover:text-white max-[379px]:w-9"
      aria-label={`Shopping cart, ${count} items`}
    >
      <ShoppingBag key={hop} className={cn("h-[19px] w-[19px]", hop > 0 && "cart-hop")} />
      {count > 0 && (
        <span
          key={`n${hop}`}
          className={cn(
            "absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-on-accent ring-2 ring-ink-950",
            hop > 0 && "cart-count-pop",
          )}
        >
          {count}
        </span>
      )}
    </button>
  );
}

/** The heart in the bar: pops with a small burst when a beat is favorited anywhere on the page. */
function FavoritesLink({ pathname }: { pathname: string | null }) {
  const [pop, setPop] = useState(0);
  useEffect(() => useFavorites.subscribe((s, prev) => s.added > prev.added && setPop((p) => p + 1)), []);
  return (
    <Link
      href="/favorites"
      className={cn(
        "relative hidden h-10 w-10 place-items-center rounded-full transition hover:bg-white/[0.08] sm:grid",
        pathname === "/favorites" ? "text-heart" : "text-ink-100 hover:text-white",
      )}
      aria-label="Favorites"
    >
      {pop > 0 && (
        <span key={`b${pop}`} className="pointer-events-none absolute inset-1.5" aria-hidden>
          <span className="heart-ring" />
          <span className="heart-sparks" />
        </span>
      )}
      <Heart key={`i${pop}`} className={cn("h-[19px] w-[19px]", pop > 0 && "heart-pop")} />
    </Link>
  );
}

const badgeText = (n: number) => (n > 9 ? "9+" : String(n));

function MessagesButton({ pathname }: { pathname: string | null }) {
  const { user } = useAuth();
  const unread = useMessages((s) => s.unread);
  if (!user) return null;
  const active = isActive(pathname, "/messages");
  return (
    <Link
      href="/messages"
      className={cn(
        "relative grid h-10 w-10 place-items-center rounded-full transition hover:bg-white/[0.08] max-[379px]:w-9",
        active ? "bg-white/[0.06] text-white" : "text-ink-100 hover:text-white",
      )}
      aria-label={unread > 0 ? `Messages, ${unread} unread` : "Messages"}
    >
      <MessageCircle className="h-[19px] w-[19px]" />
      {unread > 0 && (
        <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-on-accent ring-2 ring-ink-950">
          {badgeText(unread)}
        </span>
      )}
    </Link>
  );
}

/** Collaboration invites waiting for the signed-in producer (badge on the account menu). */
function useCollabInviteCount(userId: string | undefined, pathname: string | null) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    // Checked again on every page change, so answering an invite clears the badge.
    void getSupabaseBrowserClient()
      .from("beat_collaborations")
      .select("id", { count: "exact", head: true })
      .eq("collaborator_id", userId)
      .eq("status", "pending")
      .then(({ count: n, error }) => {
        if (!cancelled) setCount(error ? 0 : (n ?? 0));
      });
    return () => {
      cancelled = true;
    };
  }, [userId, pathname]);
  return userId ? count : 0;
}

function AccountMenu({ pathname, invites = 0 }: { pathname: string | null; invites?: number }) {
  const { user, profile, loading, isSeller, isAdmin, signOut } = useAuth();
  const unread = useMessages((s) => s.unread);
  const router = useRouter();

  if (loading) return <span className="skeleton h-10 w-10 rounded-full" aria-hidden />;

  if (!user) {
    return (
      <div className="hidden items-center gap-1.5 lg:flex">
        <Link href={pathname && pathname !== "/" ? `/login?next=${encodeURIComponent(pathname)}` : "/login"} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          Sign in
        </Link>
        <Link href="/register" className={buttonVariants({ variant: "primary", size: "sm" })}>
          Join free
        </Link>
      </div>
    );
  }

  const name = profile?.producer_name || profile?.display_name || profile?.username || user.email || "Account";
  const go = (href: string, close: () => void) => {
    close();
    router.push(href);
  };

  return (
    <Dropdown
      trigger={({ toggle, open }) => (
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label={invites > 0 ? `Account menu, ${invites} collaboration invite${invites === 1 ? "" : "s"}` : "Account menu"}
          className={cn("relative rounded-full ring-2 transition", open ? "ring-accent/60" : "ring-transparent hover:ring-white/20")}
        >
          <Avatar path={profile?.avatar_path} name={name} size={38} />
          {invites > 0 && <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-ink-950 bg-accent" aria-hidden />}
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="flex items-center gap-3 px-3 pb-3 pt-2">
            <Avatar path={profile?.avatar_path} name={name} size={40} />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="truncate text-xs text-ink-400">{profile ? `@${profile.username}` : user.email}</p>
            </div>
          </div>
          <div className="my-1 h-px bg-white/[0.07]" />
          <MenuItem onClick={() => go("/account", close)}>
            <User className="h-4 w-4 text-ink-300" /> My profile
          </MenuItem>
          <MenuItem onClick={() => go("/messages", close)}>
            <MessageCircle className="h-4 w-4 text-ink-300" /> Messages
            {unread > 0 && (
              <span className="ml-auto rounded-full bg-accent px-1.5 text-[11px] font-bold leading-5 text-on-accent">{badgeText(unread)}</span>
            )}
          </MenuItem>
          <MenuItem onClick={() => go("/account/library", close)}>
            <Library className="h-4 w-4 text-ink-300" /> Purchased beats
          </MenuItem>
          <MenuItem onClick={() => go("/account/plugins", close)}>
            <PlugZap className="h-4 w-4 text-ink-300" /> My plug-ins
          </MenuItem>
          <MenuItem onClick={() => go("/account/orders", close)}>
            <Receipt className="h-4 w-4 text-ink-300" /> Order history
          </MenuItem>
          <MenuItem onClick={() => go("/favorites", close)}>
            <Heart className="h-4 w-4 text-ink-300" /> Favorites
          </MenuItem>
          <div className="my-1 h-px bg-white/[0.07]" />
          {isSeller ? (
            <MenuItem onClick={() => go("/dashboard", close)}>
              <LayoutDashboard className="h-4 w-4 text-ink-300" /> Producer studio
              {invites > 0 && (
                <span className="ml-auto rounded-full bg-accent px-1.5 text-[11px] font-bold leading-5 text-on-accent" title="Collaboration invites">
                  {badgeText(invites)}
                </span>
              )}
            </MenuItem>
          ) : (
            <MenuItem onClick={() => go("/sell", close)}>
              <Store className="h-4 w-4 text-ink-300" /> Become a seller
            </MenuItem>
          )}
          {isAdmin && (
            <MenuItem onClick={() => go("/admin", close)} className="text-accent-300">
              <ShieldCheck className="h-4 w-4" /> Admin dashboard
            </MenuItem>
          )}
          <MenuItem onClick={() => go("/account/security", close)}>
            <Settings className="h-4 w-4 text-ink-300" /> Account settings
          </MenuItem>
          <div className="my-1 h-px bg-white/[0.07]" />
          <MenuItem
            danger
            onClick={() => {
              close();
              signOut();
            }}
          >
            <LogOut className="h-4 w-4" /> Sign out
          </MenuItem>
        </>
      )}
    </Dropdown>
  );
}

function NavbarView({ pathname }: { pathname: string | null }) {
  const { user, isSeller, isAdmin, signOut } = useAuth();
  const unread = useMessages((s) => s.unread);
  const notices = useNotifications((s) => (s.available ? s.unread : 0));
  const hasNotifications = useNotifications((s) => s.available === true);
  const invites = useCollabInviteCount(isSeller ? user?.id : undefined, pathname);
  const [scrolled, setScrolled] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeSearch = useCallback(() => setSearchOpen(false), []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      // "/" opens search too, as on YouTube and GitHub, unless the person is typing somewhere.
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      setSearchOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => setMenuOpen(false), [pathname]);

  return (
    <>
      <header
        className={cn(
          "fixed inset-x-0 top-0 z-40 transition-all duration-500",
          scrolled ? "border-b border-white/[0.06] bg-ink-950/75 backdrop-blur-2xl" : "border-b border-transparent",
        )}
      >
        {/* Spacing a little tighter from 1024 to 1279 px, so a 1024 px bar fits the sign-in buttons too. */}
        {/* Narrow phones (under 380 px) get tighter spacing, so every icon fits. */}
        <div className="mx-auto flex h-[68px] max-w-[1400px] items-center gap-6 px-4 max-[379px]:gap-3 max-[379px]:px-3 sm:px-6 lg:gap-4 lg:px-8 xl:gap-6">
          {/* Signed in, phones and small tablets need the room for the account icons (messages,
              notifications, picture) and the menu button: show just the mark. */}
          <Logo wordmarkClassName={user ? "max-[719px]:hidden" : undefined} />

          <nav className="hidden flex-1 items-center justify-center gap-0.5 lg:flex xl:gap-1" aria-label="Main">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.short || item.icon ? item.label : undefined}
                title={item.icon ? item.label : undefined}
                className={cn(
                  "relative whitespace-nowrap rounded-full px-1.5 py-2 text-[13.5px] font-medium transition-colors xl:px-2.5 min-[1440px]:px-4",
                  item.fromXl && "hidden xl:inline-block",
                  isActive(pathname, item.href, item.also) ? "text-white" : "text-ink-300 hover:text-white",
                )}
              >
                {item.icon ? (
                  <>
                    <item.icon className="inline h-4 w-4 align-[-3px] min-[1600px]:hidden" aria-hidden />
                    <span className="hidden min-[1600px]:inline">{item.label}</span>
                  </>
                ) : item.short ? (
                  <>
                    <span className="min-[1440px]:hidden">{item.short}</span>
                    <span className="hidden min-[1440px]:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
                )}
                {isActive(pathname, item.href, item.also) && (
                  <span className="absolute inset-x-1.5 -bottom-[1px] h-px bg-gradient-to-r from-transparent via-white to-transparent xl:inset-x-2.5 min-[1440px]:inset-x-4" />
                )}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1 max-[379px]:gap-0 lg:ml-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden h-10 items-center gap-2.5 rounded-full border border-white/[0.08] bg-white/[0.03] pl-3.5 pr-2 text-[13px] text-ink-300 transition hover:border-white/20 hover:text-white min-[880px]:flex lg:hidden xl:flex"
              aria-label="Search"
            >
              <Search className="h-4 w-4" />
              <span className="pr-6">Search</span>
              <kbd className="rounded-md border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-ink-400" title="Press / or Ctrl+K (⌘K on a Mac)">/</kbd>
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="grid h-10 w-10 place-items-center rounded-full text-ink-100 hover:bg-white/[0.08] max-[379px]:w-9 min-[880px]:hidden lg:grid xl:hidden"
              aria-label="Search"
            >
              <Search className="h-[19px] w-[19px]" />
            </button>
            <CurrencySwitch className="mx-1 hidden sm:inline-flex" />
            <MessagesButton pathname={pathname} />
            <NotificationsButton pathname={pathname} />
            <FavoritesLink pathname={pathname} />
            <CartButton />
            <div className="ml-1">
              <AccountMenu pathname={pathname} invites={invites} />
            </div>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="ml-1 grid h-10 w-10 place-items-center rounded-full bg-white/[0.08] text-white ring-1 ring-white/15 transition hover:bg-white/[0.14] max-[379px]:ml-0.5 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>
      <div aria-hidden className="h-[68px]" />

      <SearchOverlay open={searchOpen} onClose={closeSearch} />

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} side="right" label="Menu">
        <div className="flex items-center justify-between px-6 py-5">
          <Logo />
          <button onClick={() => setMenuOpen(false)} className="grid h-9 w-9 place-items-center rounded-full hover:bg-white/10" aria-label="Close menu">
            <X className="h-4 w-4" />
          </button>
        </div>
        {/* Link text lines up with the logo; the active highlight reaches out past it. */}
        <nav className="flex flex-col px-2" aria-label="Mobile">
          {[
            ...NAV,
            ...(user ? [{ href: "/messages", label: "Messages" }] : []),
            ...(user && hasNotifications ? [{ href: "/notifications", label: "Notifications" }] : []),
            { href: "/favorites", label: "Favorites" },
            { href: "/cart", label: "Shopping Cart" },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center justify-between rounded-2xl px-4 py-3.5 font-display text-2xl font-bold tracking-tight transition",
                isActive(pathname, item.href, item.also) ? "bg-white/[0.06] text-white" : "text-ink-200 hover:bg-white/[0.04]",
              )}
            >
              {item.label}
              {item.href === "/messages" && unread > 0 && (
                <span className="rounded-full bg-accent px-2.5 font-sans text-sm leading-7 text-on-accent">{badgeText(unread)}</span>
              )}
              {item.href === "/notifications" && notices > 0 && (
                <span className="rounded-full bg-accent px-2.5 font-sans text-sm leading-7 text-on-accent">{badgeText(notices)}</span>
              )}
            </Link>
          ))}
        </nav>
        <div className="mt-6 border-t border-white/[0.07] px-6 py-6">
          <div className="mb-5 flex items-center justify-between">
            <span className="text-sm text-ink-300">Currency</span>
            <CurrencySwitch />
          </div>
          {user ? (
            <div className="grid gap-2">
              <Link href="/account" className={buttonVariants({ variant: "secondary", className: "w-full" })}>
                My profile
              </Link>
              <Link href="/account/library" className={buttonVariants({ variant: "ghost", className: "w-full" })}>
                Purchased beats
              </Link>
              <Link href="/account/plugins" className={buttonVariants({ variant: "ghost", className: "w-full" })}>
                My plug-ins
              </Link>
              {isSeller && (
                <Link href="/dashboard" className={buttonVariants({ variant: "ghost", className: "w-full" })}>
                  Producer studio
                  {invites > 0 && (
                    <span className="rounded-full bg-accent px-1.5 text-[11px] font-bold leading-5 text-on-accent" title="Collaboration invites">
                      {badgeText(invites)}
                    </span>
                  )}
                </Link>
              )}
              {isAdmin && (
                <Link href="/admin" className={buttonVariants({ variant: "ghost", className: "w-full text-accent-300" })}>
                  Admin dashboard
                </Link>
              )}
              <button onClick={() => signOut()} className={buttonVariants({ variant: "ghost", className: "w-full text-danger" })}>
                Sign out
              </button>
            </div>
          ) : (
            <div className="grid gap-2">
              <Link href="/register" className={buttonVariants({ className: "w-full" })}>
                Create free account
              </Link>
              <Link href="/login" className={buttonVariants({ variant: "secondary", className: "w-full" })}>
                Sign in
              </Link>
            </div>
          )}
        </div>
      </Sheet>
    </>
  );
}

function NavbarWithPathname() {
  const pathname = usePathname();
  // On Vercel the home page's streamed part is rendered as "/index" on the
  // server while the browser sees "/": treat them as the same page, or the
  // "Home" link's active state differs and React re-renders the whole bar.
  return <NavbarView pathname={pathname === "/index" ? "/" : pathname} />;
}

/**
 * The prerendered shell shows the navbar without route-specific state; the
 * pathname-aware version streams in (required for dynamic routes with Cache Components).
 */
export function Navbar() {
  return (
    <Suspense fallback={<NavbarView pathname={null} />}>
      <NavbarWithPathname />
    </Suspense>
  );
}
