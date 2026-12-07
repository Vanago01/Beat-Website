-- =============================================================================
-- VBEATS — plug-in prices and sales, set in Admin → Plug-ins
--
-- * One row per plug-in: its regular price in each currency and, while it is
--   on sale, the sale price in each currency (shown with the regular price
--   crossed out), optionally until a set time. Also the small label on its
--   card ("New").
-- * Amounts are in cents / grosze, like everywhere on the site.
-- * Everyone may read the prices: the shop shows them. Only the site's server
--   writes them (service role), after checking that the admin signed in with
--   two-factor authentication.
-- * A plug-in without a row keeps the price written in the site's code
--   (src/lib/plugin-catalog.ts). Whether a plug-in is free or sold doesn't
--   change here: that takes a new build of the plug-in.
--
-- Run after files 1–22. Safe to run more than once.
-- =============================================================================

create table if not exists public.plugin_prices (
  plugin text primary key check (plugin ~ '^[a-z0-9-]{1,40}$'),
  -- The regular price. Empty for a free plug-in.
  price_eur integer check (price_eur between 50 and 100000000),
  price_pln integer check (price_pln between 200 and 100000000),
  price_usd integer check (price_usd between 50 and 100000000),
  -- The sale price, while there is a sale. Empty: no sale.
  sale_eur integer check (sale_eur >= 50),
  sale_pln integer check (sale_pln >= 200),
  sale_usd integer check (sale_usd >= 50),
  -- When the sale ends by itself. Empty: when an admin ends it.
  sale_ends_at timestamptz,
  -- The label on its card. Empty: none (during a sale, the card shows how much is taken off).
  badge text check (badge is null or char_length(badge) between 1 and 24),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  -- All three prices or none.
  check ((price_eur is null) = (price_pln is null) and (price_pln is null) = (price_usd is null)),
  -- A sale is in all three currencies, cheaper than the regular price, and only for a plug-in with a price.
  check ((sale_eur is null) = (sale_pln is null) and (sale_pln is null) = (sale_usd is null)),
  check (sale_eur is null or (price_eur is not null and sale_eur < price_eur and sale_pln < price_pln and sale_usd < price_usd)),
  check (sale_ends_at is null or sale_eur is not null)
);

alter table public.plugin_prices enable row level security;

drop policy if exists "everyone reads plug-in prices" on public.plugin_prices;
create policy "everyone reads plug-in prices"
  on public.plugin_prices for select
  to anon, authenticated
  using (true);

revoke all on public.plugin_prices from anon, authenticated;
grant select on public.plugin_prices to anon, authenticated;
grant all on public.plugin_prices to service_role;

-- What the site charged until now: VoiceSynth on sale, $25 instead of $99.
insert into public.plugin_prices (plugin, price_eur, price_pln, price_usd, sale_eur, sale_pln, sale_usd)
values ('voicesynth', 8700, 37500, 9900, 2200, 9500, 2500)
on conflict (plugin) do nothing;

insert into public.plugin_prices (plugin, badge)
values ('voxshimmer', 'New')
on conflict (plugin) do nothing;

-- Let the API see the new table straight away.
notify pgrst, 'reload schema';
