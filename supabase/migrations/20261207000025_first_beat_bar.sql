-- =============================================================================
-- VBEATS — the first beat as a bar number
--
-- Producers say where the beat comes in as a bar, not in seconds:
-- * beats.first_beat_bar: the bar the beat comes in at, counted from where the
--   preview's sound starts. 1: straight away; 2: after a one-bar count-in.
-- * beats.first_beat_seconds (file 24) stays what Quick Search reads: any
--   silence at the start of the file plus the bars before the first beat, at
--   the beat's tempo. The beat's form works it out when the beat is saved.
-- * save_beat() saves the bar. A page that doesn't send it keeps the saved one.
--
-- Run after files 1–24. Safe to run more than once.
-- =============================================================================

alter table public.beats
  add column if not exists first_beat_bar smallint not null default 1
  check (first_beat_bar between 1 and 32);

-- ------------------------------------------------------------ saving beats --
-- Unchanged from file 24 except that it saves first_beat_bar.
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
      cover_path, preview_path, mp3_path, wav_path, stems_path, duration_seconds, waveform, first_beat_seconds, first_beat_bar, status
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
      coalesce(nullif(p_beat ->> 'first_beat_bar', '')::smallint, 1),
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
      first_beat_seconds = coalesce(nullif(p_beat ->> 'first_beat_seconds', '')::numeric, first_beat_seconds),
      first_beat_bar = coalesce(nullif(p_beat ->> 'first_beat_bar', '')::smallint, first_beat_bar)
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
