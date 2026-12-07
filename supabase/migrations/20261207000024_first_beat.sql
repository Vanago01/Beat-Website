-- =============================================================================
-- VBEATS — where the first beat lands in a beat's preview
--
-- Quick Search starts each beat 16 bars in, counted from the beat's tempo.
-- That counts from the start of the preview file, which is right when the
-- music starts straight away. A preview that opens with silence, a count-in
-- or a producer tag before the drums would start off the beat, so a beat now
-- remembers where its first beat is:
-- * beats.first_beat_seconds: seconds from the start of the preview to the
--   first beat, 0–30. 0 for every beat so far (all of them start on the beat).
--   Uploading a preview fills it in when the file starts with silence; the
--   producer can change it in the beat's form.
-- * beat_cards gets the column at the end, so Quick Search reads it.
-- * save_beat() saves it. A page that doesn't send it keeps the saved value.
--
-- Run after files 1–23. Safe to run more than once.
-- =============================================================================

alter table public.beats
  add column if not exists first_beat_seconds numeric(4, 2) not null default 0
  check (first_beat_seconds between 0 and 30);

-- ------------------------------------------------------------- read models --
-- Unchanged from file 12 except for first_beat_seconds at the end.
create or replace view public.beat_cards
with (security_invoker = true)
as
select
  b.id,
  b.slug,
  b.title,
  b.genre,
  g.name as genre_name,
  b.moods,
  b.tags,
  b.bpm,
  b.key_note,
  b.key_mode,
  b.key_group,
  b.cover_path,
  b.preview_path,
  b.duration_seconds,
  b.waveform,
  b.status,
  b.is_featured,
  b.featured_at,
  b.plays_count,
  b.favorites_count,
  b.sales_count,
  b.rating_avg,
  b.rating_count,
  b.min_price_eur,
  b.min_price_pln,
  b.has_free,
  b.has_exclusive,
  b.exclusive_sold_at,
  b.published_at,
  b.created_at,
  b.search_vector,
  b.producer_id,
  p.username as producer_username,
  coalesce(nullif(p.producer_name, ''), nullif(p.display_name, ''), p.username) as producer_name,
  p.avatar_path as producer_avatar_path,
  p.is_verified as producer_verified,
  -- added in file 9 (new columns must come last)
  b.min_price_usd,
  -- added in file 12: the accepted collaborator, if any
  bc.collaborator_id,
  cp.username as collaborator_username,
  coalesce(nullif(cp.producer_name, ''), nullif(cp.display_name, ''), cp.username) as collaborator_name,
  cp.avatar_path as collaborator_avatar_path,
  cp.is_verified as collaborator_verified,
  -- added in file 24
  b.first_beat_seconds
from public.beats b
join public.profiles p on p.id = b.producer_id
left join public.genres g on g.slug = b.genre
left join public.beat_collaborations bc on bc.beat_id = b.id and bc.status = 'accepted'
left join public.profiles cp on cp.id = bc.collaborator_id;

-- ------------------------------------------------------------ saving beats --
-- Unchanged from file 9 except that it saves first_beat_seconds.
create or replace function public.save_beat(
  p_beat jsonb,
  p_licenses jsonb,
  p_status public.beat_status default null,
  p_save_defaults boolean default false
)
returns public.beats
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid := nullif(p_beat ->> 'id', '')::uuid;
  v_row public.beats;
  v_lic jsonb;
  v_types public.license_type[] := '{}';
  v_moods text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p_beat -> 'moods', '[]'::jsonb))), '{}');
  v_tags text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p_beat -> 'tags', '[]'::jsonb))), '{}');
  v_sort smallint := 0;
begin
  if v_uid is null then
    raise exception 'You must be signed in' using errcode = '28000';
  end if;
  if p_licenses is null or jsonb_typeof(p_licenses) <> 'array' then
    raise exception 'Licenses must be an array' using errcode = '22023';
  end if;
  if v_id is null then
    v_id := gen_random_uuid();
  end if;

  if not exists (select 1 from public.beats where id = v_id) then
    begin
    insert into public.beats (
      id, producer_id, title, description, genre, moods, tags, bpm, key_note, key_mode,
      cover_path, preview_path, mp3_path, wav_path, stems_path, duration_seconds, waveform, first_beat_seconds, status
    ) values (
      v_id,
      v_uid,
      p_beat ->> 'title',
      nullif(p_beat ->> 'description', ''),
      p_beat ->> 'genre',
      v_moods,
      v_tags,
      (p_beat ->> 'bpm')::smallint,
      (p_beat ->> 'key_note')::smallint,
      p_beat ->> 'key_mode',
      nullif(p_beat ->> 'cover_path', ''),
      nullif(p_beat ->> 'preview_path', ''),
      nullif(p_beat ->> 'mp3_path', ''),
      nullif(p_beat ->> 'wav_path', ''),
      nullif(p_beat ->> 'stems_path', ''),
      nullif(p_beat ->> 'duration_seconds', '')::integer,
      case when jsonb_typeof(p_beat -> 'waveform') = 'array' then p_beat -> 'waveform' else null end,
      coalesce(nullif(p_beat ->> 'first_beat_seconds', '')::numeric, 0),
      'draft'
    )
    returning * into v_row;
    exception when unique_violation then
      -- The id exists but is not visible to the caller (someone else's beat).
      raise exception 'Beat not found or you do not have permission to edit it' using errcode = '42501';
    end;
  else
    update public.beats set
      title = p_beat ->> 'title',
      description = nullif(p_beat ->> 'description', ''),
      genre = p_beat ->> 'genre',
      moods = v_moods,
      tags = v_tags,
      bpm = (p_beat ->> 'bpm')::smallint,
      key_note = (p_beat ->> 'key_note')::smallint,
      key_mode = p_beat ->> 'key_mode',
      cover_path = nullif(p_beat ->> 'cover_path', ''),
      preview_path = nullif(p_beat ->> 'preview_path', ''),
      mp3_path = nullif(p_beat ->> 'mp3_path', ''),
      wav_path = nullif(p_beat ->> 'wav_path', ''),
      stems_path = nullif(p_beat ->> 'stems_path', ''),
      duration_seconds = coalesce(nullif(p_beat ->> 'duration_seconds', '')::integer, duration_seconds),
      waveform = case when jsonb_typeof(p_beat -> 'waveform') = 'array' then p_beat -> 'waveform' else waveform end,
      -- Not sent (an older page): keep what was saved.
      first_beat_seconds = coalesce(nullif(p_beat ->> 'first_beat_seconds', '')::numeric, first_beat_seconds)
    where id = v_id
    returning * into v_row;

    if not found then
      raise exception 'Beat not found or you do not have permission to edit it' using errcode = '42501';
    end if;
  end if;

  for v_lic in select value from jsonb_array_elements(p_licenses) loop
    v_types := v_types || (v_lic ->> 'type')::public.license_type;
    v_sort := v_sort + 1;
    insert into public.beat_licenses as l (
      beat_id, type, name, price_eur, price_pln, price_usd, enabled, includes_mp3, includes_wav, includes_stems,
      distribution_limit, streams_limit, music_videos, radio_stations,
      allow_live_performances, allow_for_profit, terms, sort_order
    ) values (
      v_id,
      (v_lic ->> 'type')::public.license_type,
      v_lic ->> 'name',
      coalesce((v_lic ->> 'price_eur')::integer, 0),
      coalesce((v_lic ->> 'price_pln')::integer, 0),
      nullif(v_lic ->> 'price_usd', '')::integer,
      coalesce((v_lic ->> 'enabled')::boolean, true),
      coalesce((v_lic ->> 'includes_mp3')::boolean, false),
      coalesce((v_lic ->> 'includes_wav')::boolean, false),
      coalesce((v_lic ->> 'includes_stems')::boolean, false),
      nullif(v_lic ->> 'distribution_limit', '')::integer,
      nullif(v_lic ->> 'streams_limit', '')::integer,
      nullif(v_lic ->> 'music_videos', '')::integer,
      nullif(v_lic ->> 'radio_stations', '')::integer,
      coalesce((v_lic ->> 'allow_live_performances')::boolean, true),
      coalesce((v_lic ->> 'allow_for_profit')::boolean, true),
      nullif(v_lic ->> 'terms', ''),
      v_sort
    )
    on conflict (beat_id, type) do update set
      name = excluded.name,
      price_eur = excluded.price_eur,
      price_pln = excluded.price_pln,
      price_usd = excluded.price_usd,
      enabled = excluded.enabled,
      includes_mp3 = excluded.includes_mp3,
      includes_wav = excluded.includes_wav,
      includes_stems = excluded.includes_stems,
      distribution_limit = excluded.distribution_limit,
      streams_limit = excluded.streams_limit,
      music_videos = excluded.music_videos,
      radio_stations = excluded.radio_stations,
      allow_live_performances = excluded.allow_live_performances,
      allow_for_profit = excluded.allow_for_profit,
      terms = excluded.terms,
      sort_order = excluded.sort_order;
  end loop;

  delete from public.beat_licenses where beat_id = v_id and not (type = any (v_types));

  if p_status is not null and p_status is distinct from v_row.status then
    update public.beats set status = p_status where id = v_id returning * into v_row;
  else
    select * into v_row from public.beats where id = v_id;
  end if;

  if coalesce(p_save_defaults, false) and v_row.producer_id = v_uid then
    update public.profiles set license_defaults = p_licenses where id = v_uid;
  end if;

  return v_row;
end;
$$;

-- Let the API see the new column straight away.
notify pgrst, 'reload schema';
