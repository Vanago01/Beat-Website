"use client";

import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Currency } from "@/lib/constants";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { CartItem } from "@/lib/types";

/** The item's price in the chosen currency (undefined until known). */
export function itemPrice(item: CartItem, currency: Currency) {
  return currency === "pln" ? item.pricePln : currency === "usd" ? item.priceUsd : item.priceEur;
}

interface CartState {
  items: CartItem[];
  open: boolean;
  add: (item: Omit<CartItem, "addedAt">) => void;
  remove: (beatId: string) => void;
  clear: () => void;
  setOpen: (open: boolean) => void;
  /** Reloads current prices (they may have changed, or USD was added after the item). */
  refreshPrices: () => Promise<void>;
}

/** Display-only cart (prices are re-computed on the server at checkout). */
export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      open: false,
      // One license per beat: adding replaces any previous choice for that beat.
      add: (item) =>
        set((s) => ({
          items: [...s.items.filter((i) => i.beatId !== item.beatId), { ...item, addedAt: Date.now() }],
        })),
      remove: (beatId) => set((s) => ({ items: s.items.filter((i) => i.beatId !== beatId) })),
      clear: () => set({ items: [] }),
      setOpen: (open) => set({ open }),
      refreshPrices: async () => {
        const items = get().items;
        const beatIds = items.filter((i) => i.kind !== "pack").map((i) => i.licenseId);
        const packIds = items.filter((i) => i.kind === "pack").map((i) => i.licenseId);
        if (!beatIds.length && !packIds.length) return;
        const client = getSupabaseBrowserClient();
        const [beats, packs] = await Promise.all([
          beatIds.length ? client.from("beat_licenses").select("id, price_eur, price_pln, price_usd").in("id", beatIds) : null,
          packIds.length ? client.from("beat_pack_licenses").select("id, price_eur, price_pln, price_usd").in("id", packIds) : null,
        ]);
        const data = [...(beats?.data ?? []), ...(packs?.data ?? [])];
        if (!data.length) return;
        const prices = new Map(data.map((l) => [l.id, l]));
        set((s) => ({
          items: s.items.map((i) => {
            const p = prices.get(i.licenseId);
            return p ? { ...i, priceEur: p.price_eur, pricePln: p.price_pln, priceUsd: p.price_usd } : i;
          }),
        }));
      },
    }),
    {
      name: "nw-cart",
      version: 1,
      skipHydration: true,
      partialize: (s) => ({ items: s.items }),
    },
  ),
);

/** Goes up by one each time this beat (or pack) is put in the cart, but not when a cart from an
 *  earlier visit is restored, so a button can replay a reaction just then. */
export function useJustAdded(beatId: string) {
  const [count, setCount] = useState(0);
  useEffect(
    () =>
      useCart.subscribe((s, prev) => {
        const now = s.items.find((i) => i.beatId === beatId)?.addedAt ?? 0;
        const before = prev.items.find((i) => i.beatId === beatId)?.addedAt ?? 0;
        if (now > before && Date.now() - now < 2000) setCount((n) => n + 1);
      }),
    [beatId],
  );
  return count;
}
