"use client";

import { memo, useEffect, useId, useRef, useState, type ReactNode, type TransitionEvent } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

function useMounted() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

let lockCount = 0;
function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    lockCount++;
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      lockCount--;
      if (lockCount === 0) document.documentElement.style.overflow = prev;
    };
  }, [active]);
}

function useOverlayBehaviour(open: boolean, onClose: () => void, panel: React.RefObject<HTMLElement | null>) {
  useScrollLock(open);
  // Read the latest onClose without re-running the effect: callers often pass
  // an inline function, and re-running would yank focus back to the panel on
  // every re-render (e.g. while dragging a slider inside the dialog).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCloseRef.current();
      }
      if (e.key === "Tab" && panel.current) {
        const focusables = panel.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const t = window.setTimeout(() => {
      const target = panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? panel.current;
      target?.focus({ preventScroll: true });
    }, 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      window.clearTimeout(t);
      previouslyFocused?.focus?.({ preventScroll: true });
    };
  }, [open, panel]);
}

/** A closed window is taken away when its slide ends, or after this long whatever happens. */
const LEAVE_MS = 700;

/**
 * Keeps a window on the page while it slides away after closing. "returning" is one opened again
 * before it was gone: it turns back from where it is instead of starting over. `visit` counts the
 * openings, so each one starts with fresh contents.
 */
function usePresence(open: boolean) {
  const [at, setAt] = useState<{ phase: "gone" | "opening" | "leaving" | "returning"; visit: number }>({ phase: "gone", visit: 0 });
  let now = at;
  if (open && (at.phase === "gone" || at.phase === "leaving")) now = { phase: at.phase === "gone" ? "opening" : "returning", visit: at.visit + 1 };
  else if (!open && (at.phase === "opening" || at.phase === "returning")) now = { phase: "leaving", visit: at.visit };
  if (now !== at) setAt(now);

  const gone = () => setAt((was) => (was.phase === "leaving" ? { phase: "gone", visit: was.visit } : was));
  const leaving = now.phase === "leaving";
  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(gone, LEAVE_MS);
    return () => window.clearTimeout(t);
  }, [leaving]);

  return {
    ...now,
    leaving,
    onTransitionEnd: (e: TransitionEvent) => {
      if (e.target === e.currentTarget && e.propertyName === "transform") gone();
    },
  };
}

/**
 * Lets a finger drag a full-height sheet down to close it. The sheet follows the finger; let go far
 * enough down, or with a flick, and it slides on out, otherwise it goes back up. Only a drag that
 * sets off downwards from the top of the contents counts, so anything longer than the screen still
 * scrolls, and sliders inside keep their own drag.
 */
function useDragToClose(active: boolean, onClose: () => void, panel: React.RefObject<HTMLElement | null>, shade: React.RefObject<HTMLElement | null>) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const el = panel.current;
    if (!active || !el) return;
    let drag: { id: number; x: number; y: number; moving: boolean; from: number; at: number; last: number; speed: number } | null = null;
    let frame = 0;

    const start = (e: TouchEvent) => {
      if (drag || e.touches.length > 1 || (e.target as Element).closest('[role="slider"], input, textarea, select')) return;
      const t = e.changedTouches[0];
      drag = { id: t.identifier, x: t.clientX, y: t.clientY, moving: false, from: 0, at: e.timeStamp, last: 0, speed: 0 };
    };
    const move = (e: TouchEvent) => {
      const t = drag && Array.from(e.changedTouches).find((c) => c.identifier === drag!.id);
      if (!drag || !t) return;
      if (!drag.moving) {
        const down = t.clientY - drag.y;
        const across = Math.abs(t.clientX - drag.x);
        if (Math.abs(down) < 4 && across < 4) return;
        if (down <= across || el.scrollTop > 0 || !e.cancelable) {
          drag = null;
          return;
        }
        // Taken over from wherever it is, also while it is still sliding in or back up.
        const from = new DOMMatrixReadOnly(getComputedStyle(el).transform).m42;
        el.getAnimations().forEach((a) => a.cancel());
        el.style.transition = "none";
        if (shade.current) shade.current.style.transition = "none";
        Object.assign(drag, { moving: true, from, last: from, y: t.clientY, at: e.timeStamp });
      }
      // Keeps the browser from scrolling or reloading the page with the same movement.
      e.preventDefault();
      const y = Math.max(0, drag.from + t.clientY - drag.y);
      const dt = e.timeStamp - drag.at;
      if (dt > 0) drag.speed = 0.7 * ((y - drag.last) / dt) + 0.3 * drag.speed;
      drag.last = y;
      drag.at = e.timeStamp;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.transform = `translateY(${y}px)`;
        if (shade.current) shade.current.style.opacity = String(1 - y / el.offsetHeight);
      });
    };
    const end = (e: TouchEvent) => {
      if (!drag || !Array.from(e.changedTouches).some((c) => c.identifier === drag!.id)) return;
      const { moving, last: y, at } = drag;
      const speed = e.timeStamp - at > 100 ? 0 : drag.speed; // px a millisecond
      drag = null;
      if (!moving) return;
      cancelAnimationFrame(frame);
      const height = el.offsetHeight;
      const leave = e.type === "touchend" && speed > -0.3 && (y > height * 0.22 || (speed > 0.45 && y > 24));
      // It carries on at about the speed the finger had, then slows down.
      const ms = leave ? Math.min(340, Math.max(180, (2.4 * (height - y)) / Math.max(speed, 0.1))) : 300;
      el.style.transform = `translateY(${y}px)`;
      void el.offsetHeight;
      el.style.transition = `transform ${Math.round(ms)}ms cubic-bezier(0.25, 0.6, 0.4, 1)`;
      if (shade.current) shade.current.style.transition = "";
      // With its own position gone, it moves to where its state puts it: out if it was closed, up if not.
      el.style.transform = "";
      if (shade.current) shade.current.style.opacity = "";
      if (leave) close.current();
    };

    // Back in place: from here on it moves at its usual pace again.
    const settled = (e: Event) => {
      if (e.target === el && !drag?.moving) el.style.transition = "";
    };

    el.addEventListener("transitionend", settled);
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("transitionend", settled);
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  }, [active, panel, shade]);
}

/** Shows its children, and once the window is closing, keeps showing the last ones it had. */
const Held = memo(
  function Held({ children }: { live: boolean; children: ReactNode }) {
    return children;
  },
  (_, next) => !next.live,
);

// On phones the panels are solid and nothing behind them is blurred: blurring the whole screen
// again on every frame is what makes a slide stutter there.
const PANEL = "glass-strong max-sm:bg-ink-850 max-sm:[-webkit-backdrop-filter:none] max-sm:[backdrop-filter:none]";

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const mounted = useMounted();
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useOverlayBehaviour(open, onClose, panel);
  const { phase, visit, leaving, onTransitionEnd } = usePresence(open);
  if (!mounted || phase === "gone") return null;

  const widths = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-6" inert={leaving || undefined}>
      <div className="overlay-shade absolute inset-0 bg-black/70 sm:backdrop-blur-sm" data-phase={phase} onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        data-side="window"
        data-phase={phase}
        onTransitionEnd={onTransitionEnd}
        className={cn(
          PANEL,
          "overlay-panel relative flex max-h-[92svh] w-full flex-col overflow-hidden rounded-t-3xl shadow-2xl outline-none sm:rounded-3xl",
          widths[size],
          className,
        )}
      >
        <Held key={visit} live={open}>
        {(title || description) && (
          <div className="flex items-start justify-between gap-4 border-b border-white/[0.06] px-6 pb-4 pt-5">
            <div>
              {title && (
                <h2 id={titleId} className="font-display text-xl font-bold tracking-tight">
                  {title}
                </h2>
              )}
              {description && <p className={cn("mt-1 text-sm text-ink-300", typeof description === "string" && /^[“"‘]/.test(description) && "hang-quote")}>{description}</p>}
            </div>
            <button
              onClick={onClose}
              className="-mr-2 grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-300 transition hover:bg-white/10 hover:text-white"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="border-t border-white/[0.06] px-6 py-4">{footer}</div>}
        </Held>
      </div>
    </div>,
    document.body,
  );
}

export function Sheet({
  open,
  onClose,
  side = "right",
  children,
  className,
  label,
  dragToClose = false,
}: {
  open: boolean;
  onClose: () => void;
  side?: "right" | "left" | "bottom";
  children: ReactNode;
  className?: string;
  label: string;
  /** A finger can drag it down to close it (for a sheet from the bottom). */
  dragToClose?: boolean;
}) {
  const mounted = useMounted();
  const panel = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  useOverlayBehaviour(open, onClose, panel);
  useDragToClose(open && dragToClose, onClose, panel, shade);
  const { phase, visit, leaving, onTransitionEnd } = usePresence(open);
  if (!mounted || phase === "gone") return null;

  const position = {
    right: "inset-y-0 right-0 h-full w-[min(26rem,100vw)] border-l",
    left: "inset-y-0 left-0 h-full w-[min(22rem,100vw)] border-r",
    bottom: "inset-x-0 bottom-0 max-h-[90svh] w-full rounded-t-3xl border-t",
  }[side];

  return createPortal(
    <div className="fixed inset-0 z-[100]" inert={leaving || undefined}>
      <div ref={shade} className="overlay-shade absolute inset-0 bg-black/65 sm:backdrop-blur-sm" data-phase={phase} onClick={onClose} aria-hidden />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        data-side={side}
        data-phase={phase}
        onTransitionEnd={onTransitionEnd}
        className={cn(PANEL, "overlay-panel absolute flex flex-col overflow-y-auto border-white/[0.08] outline-none", position, className)}
      >
        {dragToClose && <span className="pointer-events-none absolute left-1/2 top-[calc(5px+env(safe-area-inset-top))] h-1 w-9 -translate-x-1/2 rounded-full bg-white/20" aria-hidden />}
        <Held key={visit} live={open}>
          {children}
        </Held>
      </div>
    </div>,
    document.body,
  );
}
