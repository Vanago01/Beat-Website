-- =============================================================================
-- VBEATS — plug-ins that cost money
--
-- * A plug-in with a price in the site's catalog (src/lib/plugin-catalog.ts) is
--   bought with one payment. Every purchase is a row here, like an order: a
--   purchase number, the member (and their email at the time), which plug-in,
--   what was paid and what it cost before the discount, and the Stripe payment.
-- * Only a paid purchase unlocks the download, and a member owns a plug-in
--   once: a second payment for the same one can't be recorded as paid (the
--   site's server refunds it).
-- * Members read their own purchases, admins all of them (Admin → Orders →
--   Plug-in sales). They're written by the site's server only (service role):
--   nobody can add, change or delete one from a browser.
-- * Deleting an account keeps its purchases, without the account (like orders).
--
-- Run after files 1–21. Safe to run more than once.
-- =============================================================================

create table if not exists public.plugin_purchases (
  id uuid primary key default gen_random_uuid(),
  purchase_number bigint generated always as identity (start with 5001) unique,
  buyer_id uuid references public.profiles (id) on delete set null,
  buyer_email text not null check (char_length(buyer_email) <= 320),
  plugin text not null check (plugin ~ '^[a-z0-9-]{1,40}$'),
  status text not null default 'pending' check (status in ('pending', 'paid', 'refunded', 'failed', 'canceled')),
  currency public.currency_code not null,
  -- What was paid, in cents / grosze. 0: given by hand, without a payment.
  amount integer not null check (amount >= 0),
  -- The price before the discount, when there was one.
  list_amount integer,
  refunded_amount integer not null default 0 check (refunded_amount >= 0),
  stripe_checkout_session_id text unique,
  stripe_payment_intent_id text unique,
  confirmation_sent_at timestamptz,
  paid_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  check (list_amount is null or list_amount >= amount),
  check (refunded_amount <= amount)
);

create index if not exists plugin_purchases_created_idx on public.plugin_purchases (created_at desc);
create index if not exists plugin_purchases_buyer_idx on public.plugin_purchases (buyer_id, created_at desc);
-- A member owns a plug-in once.
create unique index if not exists plugin_purchases_owned_idx on public.plugin_purchases (buyer_id, plugin) where status = 'paid';

alter table public.plugin_purchases enable row level security;

drop policy if exists "buyers read their own plug-in purchases, admins all" on public.plugin_purchases;
create policy "buyers read their own plug-in purchases, admins all"
  on public.plugin_purchases for select
  to authenticated
  using (buyer_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists require_two_factor on public.plugin_purchases;
create policy require_two_factor on public.plugin_purchases as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));

revoke all on public.plugin_purchases from anon, authenticated;
grant select on public.plugin_purchases to authenticated;
grant all on public.plugin_purchases to service_role;

-- Totals per plug-in and currency for the admin list: how many were sold and
-- what came in, refunds taken off. Runs with the caller's rights, so anyone but
-- an admin only gets the count of what they bought themselves.
create or replace function public.plugin_sales_stats()
returns table (plugin text, currency public.currency_code, sales bigint, revenue bigint)
language sql
stable
set search_path = ''
as $$
  select p.plugin, p.currency, count(*), sum(p.amount - p.refunded_amount)
  from public.plugin_purchases p
  where p.status = 'paid'
  group by p.plugin, p.currency
  order by p.plugin, p.currency;
$$;

revoke all on function public.plugin_sales_stats() from public, anon;
grant execute on function public.plugin_sales_stats() to authenticated, service_role;

-- Let the API see the new table straight away.
notify pgrst, 'reload schema';
