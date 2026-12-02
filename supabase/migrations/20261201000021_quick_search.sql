-- =============================================================================
-- 21. Quick Search: swipe through beats picked for you.
-- Run after files 1–20. Safe to run more than once.
--
-- * beat_skips: the beats someone skipped (and how long they listened first).
--   Private: only they can see or change their own. Liking a beat later
--   forgets the skip.
-- * quick_search_deck(): the next beats to hear. It learns from what you've
--   liked (your favorites) and skipped: genres, moods, tempo, key and
--   producers you go for or pass on. New listeners get a varied mix of
--   popular beats; every few cards there's something different to try.
--   Signed out, the browser sends its own likes and skips instead.
-- =============================================================================

-- ------------------------------------------------------------------ skips ---
create table if not exists public.beat_skips (
  user_id uuid not null references public.profiles (id) on delete cascade,
  beat_id uuid not null references public.beats (id) on delete cascade,
  -- Seconds listened before skipping: a quick skip says more than a long listen.
  listened_seconds integer not null default 0 check (listened_seconds between 0 and 3600),
  created_at timestamptz not null default now(),
  primary key (user_id, beat_id)
);

create index if not exists beat_skips_user_idx on public.beat_skips (user_id, created_at desc);

alter table public.beat_skips enable row level security;

drop policy if exists "people see their own skips" on public.beat_skips;
create policy "people see their own skips"
  on public.beat_skips for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "people record their own skips" on public.beat_skips;
create policy "people record their own skips"
  on public.beat_skips for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "people update their own skips" on public.beat_skips;
create policy "people update their own skips"
  on public.beat_skips for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "people clear their own skips" on public.beat_skips;
create policy "people clear their own skips"
  on public.beat_skips for delete
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists require_two_factor on public.beat_skips;
create policy require_two_factor on public.beat_skips as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));

revoke all on public.beat_skips from anon, authenticated;
grant select, insert, update, delete on public.beat_skips to authenticated;
grant all on public.beat_skips to service_role;

-- Liking a beat you once skipped: it's a like now.
create or replace function public.forget_skip_on_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.beat_skips s where s.user_id = new.user_id and s.beat_id = new.beat_id;
  return null;
end;
$$;

revoke all on function public.forget_skip_on_like() from public, anon, authenticated;

drop trigger if exists favorites_forget_skip on public.favorites;
create trigger favorites_forget_skip
  after insert on public.favorites
  for each row execute function public.forget_skip_on_like();

-- ------------------------------------------------------------------- deck ---
-- The next beats for Quick Search, best match first, as
-- {items: [beat card + match (0–100, once it has learned a little) + reason],
--  profile: {likes, skips, genres, moods, avoid, bpm}, remaining}.
--   p_liked / p_skipped: likes and skips not saved to an account (signed out,
--     or this session's, in case they haven't been saved yet).
--   p_seen: beats already shown in this session (not again).
--   p_again: also beats you skipped before (once you've heard everything).
-- Only published beats you can buy on their own: not your own, not one you
-- liked, not one only sold in a pack, not an exclusive that's been sold.
create or replace function public.quick_search_deck(
  p_liked uuid[] default null,
  p_skipped uuid[] default null,
  p_seen uuid[] default null,
  p_limit integer default 8,
  p_again boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  -- Saved likes and skips count only with a full sign-in (two-factor too, if set up).
  v_known boolean := (select auth.uid()) is not null and public.mfa_satisfied();
  v_limit integer := least(greatest(coalesce(p_limit, 8), 1), 20);
  v_liked uuid[] := coalesce(p_liked[1:300], '{}');
  v_skipped uuid[] := coalesce(p_skipped[1:300], '{}');
  v_seen uuid[] := coalesce(p_seen[1:500], '{}');
begin
  return (
    with
    liked as materialized (
      select distinct x.id from (
        select f.beat_id as id from public.favorites f where v_known and f.user_id = v_uid
        union all
        select unnest(v_liked)
      ) x
      where x.id is not null
    ),
    -- A quick skip (under 5 s) counts fully, a skip after listening a while less.
    skipped as materialized (
      select x.id, max(x.w) as w from (
        select s.beat_id as id, case when s.listened_seconds < 5 then 1.0 else 0.6 end as w
        from public.beat_skips s where v_known and s.user_id = v_uid
        union all
        select unnest(v_skipped), 0.8
      ) x
      where x.id is not null and not exists (select 1 from liked l where l.id = x.id)
      group by x.id
    ),
    lf as materialized (
      select b.id, b.genre, b.moods, b.bpm, b.key_mode, b.producer_id
      from public.beats b join liked l on l.id = b.id
    ),
    sf as materialized (
      select b.id, b.genre, b.moods, b.bpm, b.key_mode, b.producer_id, s.w
      from public.beats b join skipped s on s.id = b.id
    ),
    stats as materialized (
      select (select count(*) from lf)::int as likes, (select count(*) from sf)::int as skips
    ),
    -- How much you go for each genre, mood, producer and key: +1 (only likes) to -0.7 (only skips).
    genre_pref as materialized (
      select x.g, sum(x.l) as l, sum(x.s) as s, (sum(x.l) - 0.7 * sum(x.s)) / (sum(x.l) + sum(x.s) + 1.5) as pref
      from (select genre as g, 1.0 as l, 0.0 as s from lf union all select genre, 0.0, w from sf) x
      where x.g is not null
      group by x.g
    ),
    mood_pref as materialized (
      select x.m, sum(x.l) as l, sum(x.s) as s, (sum(x.l) - 0.7 * sum(x.s)) / (sum(x.l) + sum(x.s) + 1.5) as pref
      from (
        select unnest(moods) as m, 1.0 as l, 0.0 as s from lf
        union all
        select unnest(moods), 0.0, w from sf
      ) x
      group by x.m
    ),
    producer_pref as materialized (
      select x.p, (sum(x.l) - 0.5 * sum(x.s)) / (sum(x.l) + sum(x.s) + 2.0) as pref
      from (select producer_id as p, 1.0 as l, 0.0 as s from lf union all select producer_id, 0.0, w from sf) x
      group by x.p
    ),
    mode_pref as materialized (
      select x.k, (sum(x.l) - 0.6 * sum(x.s)) / (sum(x.l) + sum(x.s) + 3.0) as pref
      from (select key_mode::text as k, 1.0 as l, 0.0 as s from lf union all select key_mode::text, 0.0, w from sf) x
      group by x.k
    ),
    pool as materialized (
      select c.*
      from public.beat_cards c
      where c.status = 'published'
        and c.preview_path is not null
        and c.exclusive_sold_at is null
        and not exists (select 1 from public.live_pack_beats lp where lp.beat_id = c.id)
        and (v_uid is null or (c.producer_id <> v_uid and c.collaborator_id is distinct from v_uid))
        and not exists (select 1 from liked l where l.id = c.id)
        and (coalesce(p_again, false) or not exists (select 1 from skipped s where s.id = c.id))
        and not (c.id = any (v_seen))
    ),
    scored as materialized (
      select c.*,
        coalesce((select gp.pref from genre_pref gp where gp.g = c.genre), 0)::float8 as s_genre,
        coalesce((select avg(mp.pref) from mood_pref mp where mp.m = any (c.moods)), 0)::float8 as s_mood,
        -- Close to the tempo of beats you liked (closer still in the same genre).
        coalesce((
          select max(exp(-least(power((c.bpm - l.bpm)::float8 / 8.0, 2), 50)) * case when l.genre = c.genre then 1.0 else 0.5 end)
          from lf l where l.bpm is not null and c.bpm is not null
        ), 0)::float8 as s_bpm,
        -- ...and away from the tempo of same-genre beats you skipped.
        coalesce((
          select max(s.w * exp(-least(power((c.bpm - s.bpm)::float8 / 5.0, 2), 50)))
          from sf s where s.genre = c.genre and s.bpm is not null and c.bpm is not null
        ), 0)::float8 as s_bpm_skip,
        coalesce((select pp.pref from producer_pref pp where pp.p = c.producer_id), 0)::float8 as s_producer,
        coalesce((select kp.pref from mode_pref kp where kp.k = c.key_mode::text), 0)::float8 as s_mode,
        ln(1 + c.plays_count + 4 * c.favorites_count + 12 * c.sales_count)::float8 as pop,
        exp(-least(extract(epoch from (now() - coalesce(c.published_at, c.created_at)))::float8 / 86400.0 / 21.0, 50)) as fresh,
        random() as rnd,
        not exists (select 1 from genre_pref gp where gp.g = c.genre) as unexplored
      from pool c
    ),
    ranked as materialized (
      select s.*,
        2.2 * s.s_genre + 1.3 * s.s_mood + 1.2 * s.s_bpm - 1.0 * s.s_bpm_skip + 0.8 * s.s_producer + 0.3 * s.s_mode as base,
        coalesce(s.pop / nullif(max(s.pop) over (), 0), 0) as pop_n,
        st.likes + st.skips as n
      from scored s cross join stats st
    ),
    -- Taste first; popularity and newness help; a little chance mixes things up
    -- (a lot at first, less as it learns).
    totals as materialized (
      select r.*,
        r.base + 0.6 * r.pop_n + 0.25 * r.fresh + (1.6 / (1 + r.n / 6.0) + 0.25) * r.rnd as score
      from ranked r
    ),
    windows as materialized (
      select t.*,
        row_number() over (partition by t.producer_id order by t.score desc) as rp,
        row_number() over (partition by t.genre order by t.score desc) as rg
      from totals t
    ),
    -- Every fourth card or so: a genre you haven't tried yet (one per genre and producer).
    explore as materialized (
      select e.id, (row_number() over (order by e.k desc)) * 4 - 0.5 as pos
      from (
        select w.id, w.pop_n + 1.5 * w.rnd as k,
          row_number() over (partition by w.genre order by w.pop_n + 1.5 * w.rnd desc) as rgen,
          row_number() over (partition by w.producer_id order by w.pop_n + 1.5 * w.rnd desc) as rprod
        from windows w
        where w.unexplored and w.n >= 4
      ) e
      where e.rgen = 1 and e.rprod = 1
      order by e.k desc
      limit (select case when st.likes + st.skips >= 4 then greatest(1, v_limit / 4) else 0 end from stats st)
    ),
    -- No more than two by the same producer per batch (and, at first, per genre).
    main as materialized (
      select w.id, row_number() over (order by w.score desc)::numeric as pos
      from windows w
      where w.rp <= 2 and (w.n >= 6 or w.rg <= 2)
        and not exists (select 1 from explore e where e.id = w.id)
      order by w.score desc
      limit greatest(0, v_limit - (select count(*) from explore))
    ),
    fill as materialized (
      select w.id, (1000 + row_number() over (order by w.score desc))::numeric as pos
      from windows w
      where not exists (select 1 from explore e where e.id = w.id)
        and not exists (select 1 from main m where m.id = w.id)
      order by w.score desc
      limit greatest(0, v_limit - (select count(*) from explore) - (select count(*) from main))
    ),
    picked as materialized (
      select id, pos, false as explore from main
      union all select id, pos::numeric, true from explore
      union all select id, pos, false from fill
    ),
    items as (
      select p.pos,
        (to_jsonb(w) - array[
          'search_vector', 's_genre', 's_mood', 's_bpm', 's_bpm_skip', 's_producer', 's_mode', 'pop', 'fresh', 'rnd',
          'unexplored', 'base', 'pop_n', 'n', 'score', 'rp', 'rg'
        ]) || jsonb_build_object(
          'match', case when w.n >= 3 and not p.explore
            then round(100.0 / (1 + exp(-least(greatest((w.base - 0.3) * 1.2, -30), 30))))::int end,
          'reason', case
            when p.explore then jsonb_build_object('kind', 'new', 'value', w.genre, 'label', w.genre_name)
            else (
              select r.reason from (values
                (2.2 * w.s_genre, case when w.s_genre > 0.15 then jsonb_build_object('kind', 'genre', 'value', w.genre, 'label', w.genre_name) end),
                (1.3 * w.s_mood, (
                  select jsonb_build_object('kind', 'mood', 'value', mp.m)
                  from mood_pref mp where mp.m = any (w.moods) and mp.pref > 0.15 and mp.l >= 1
                  order by mp.pref desc limit 1
                )),
                (1.2 * w.s_bpm, case when w.s_bpm > 0.5 then jsonb_build_object('kind', 'bpm', 'value', w.bpm) end),
                (0.8 * w.s_producer, case when w.s_producer > 0.25 then jsonb_build_object('kind', 'producer', 'value', w.producer_name) end),
                (0.5 * w.pop_n, case when w.pop_n > 0.6 then jsonb_build_object('kind', 'popular') end)
              ) r(weight, reason)
              where r.reason is not null
              order by r.weight desc
              limit 1
            )
          end
        ) as item
      from picked p
      join windows w on w.id = p.id
    ),
    profile as (
      select jsonb_build_object(
        'likes', st.likes,
        'skips', st.skips,
        'genres', coalesce((
          select jsonb_agg(jsonb_build_object('value', gp.g, 'label', coalesce(g.name, gp.g)) order by gp.pref desc)
          from (select * from genre_pref where l >= 1 and pref > 0.1 order by pref desc limit 3) gp
          left join public.genres g on g.slug = gp.g
        ), '[]'::jsonb),
        'moods', coalesce((
          select jsonb_agg(mp.m order by mp.pref desc)
          from (select * from mood_pref where l >= 1 and pref > 0.1 order by pref desc limit 3) mp
        ), '[]'::jsonb),
        'avoid', coalesce((
          select jsonb_agg(jsonb_build_object('value', gp.g, 'label', coalesce(g.name, gp.g)) order by gp.pref)
          from (select * from genre_pref where s >= 2 and pref < -0.2 order by pref limit 2) gp
          left join public.genres g on g.slug = gp.g
        ), '[]'::jsonb),
        'bpm', case when st.likes >= 2 then (
          select jsonb_build_object(
            'low', round(percentile_cont(0.15) within group (order by l.bpm))::int,
            'high', round(percentile_cont(0.85) within group (order by l.bpm))::int
          )
          from lf l where l.bpm is not null
        ) end
      ) as j
      from stats st
    )
    select jsonb_build_object(
      'items', coalesce((select jsonb_agg(i.item order by i.pos) from items i), '[]'::jsonb),
      'profile', (select j from profile),
      'remaining', greatest((select count(*) from pool) - (select count(*) from picked), 0)
    )
  );
end;
$$;

revoke all on function public.quick_search_deck(uuid[], uuid[], uuid[], integer, boolean) from public;
grant execute on function public.quick_search_deck(uuid[], uuid[], uuid[], integer, boolean) to anon, authenticated, service_role;

-- Let the API see the new table and function straight away.
notify pgrst, 'reload schema';
