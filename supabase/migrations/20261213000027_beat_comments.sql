-- =============================================================================
-- VBEATS — comments under beats
--
-- Anyone signed in can comment under a published beat and reply to a comment.
-- * beat_comments: the comment, who wrote it, and the comment it answers.
--   Replies stay one level deep: a reply to a reply joins the same thread.
--   Up to 1000 characters, plain text.
-- * Everyone can read the comments of a beat they can see.
-- * The writer, the beat's producer and admins can delete a comment. Deleting
--   a comment deletes the replies under it.
-- * Against spam: at most 5 comments a minute and 30 an hour per person, and
--   the same text can't be posted twice on one beat in a day. Someone the
--   producer blocked can't comment on their beats; someone a person blocked
--   can't reply to them.
-- * Notifications: the producer hears about a comment on their beat, the
--   writer of a comment hears about a reply. Deleting the comment takes the
--   notification back.
--
-- Run after files 1–26. Safe to run more than once.
-- =============================================================================

create table if not exists public.beat_comments (
  id uuid primary key default gen_random_uuid(),
  beat_id uuid not null references public.beats (id) on delete cascade,
  -- Always the person signed in: nobody can post as someone else.
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- The thread it's in (none for a new comment).
  parent_id uuid references public.beat_comments (id) on delete cascade,
  -- Who it answers: the writer of the comment or reply it's a reply to.
  reply_to_user_id uuid references public.profiles (id) on delete set null,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists beat_comments_beat_idx on public.beat_comments (beat_id, created_at desc);
create index if not exists beat_comments_parent_idx on public.beat_comments (parent_id) where parent_id is not null;
create index if not exists beat_comments_user_idx on public.beat_comments (user_id, created_at desc);
create index if not exists beat_comments_reply_to_idx on public.beat_comments (reply_to_user_id) where reply_to_user_id is not null;

-- ------------------------------------------------------------- row security --
alter table public.beat_comments enable row level security;

drop policy if exists "comments of visible beats are public" on public.beat_comments;
create policy "comments of visible beats are public"
  on public.beat_comments for select
  to anon, authenticated
  using (exists (select 1 from public.beats b where b.id = beat_comments.beat_id));

drop policy if exists "signed-in people comment on published beats" on public.beat_comments;
create policy "signed-in people comment on published beats"
  on public.beat_comments for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.beats b where b.id = beat_comments.beat_id and b.status = 'published')
  );

drop policy if exists "writers, the beat's producer and admins delete comments" on public.beat_comments;
create policy "writers, the beat's producer and admins delete comments"
  on public.beat_comments for delete
  to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.is_admin())
    or exists (select 1 from public.beats b where b.id = beat_comments.beat_id and b.producer_id = (select auth.uid()))
  );

drop policy if exists require_two_factor on public.beat_comments;
create policy require_two_factor on public.beat_comments as restrictive for all to authenticated
  using ((select public.mfa_satisfied())) with check ((select public.mfa_satisfied()));

revoke all on public.beat_comments from public, anon, authenticated;
grant select on public.beat_comments to anon, authenticated;
-- Who wrote it and when come from the database, not from the visitor.
grant insert (beat_id, parent_id, body) on public.beat_comments to authenticated;
grant delete on public.beat_comments to authenticated;
grant all on public.beat_comments to service_role;

-- ------------------------------------------------------- checks on posting --
create or replace function public.beat_comment_checks()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer uuid;
  v_parent public.beat_comments;
begin
  -- Tidy the text: Windows line breaks, more than one empty line in a row,
  -- spaces at the start and end.
  new.body := btrim(regexp_replace(replace(new.body, E'\r\n', E'\n'), E'\n{3,}', E'\n\n', 'g'));
  new.created_at := now();
  new.reply_to_user_id := null;

  select b.producer_id into v_producer from public.beats b where b.id = new.beat_id;

  if new.parent_id is not null then
    select * into v_parent from public.beat_comments c where c.id = new.parent_id;
    if v_parent.id is null or v_parent.beat_id <> new.beat_id then
      raise exception 'The comment you replied to has been deleted.' using errcode = 'P0001';
    end if;
    new.reply_to_user_id := v_parent.user_id;
    if v_parent.parent_id is not null then
      new.parent_id := v_parent.parent_id;
    end if;
  end if;

  if exists (select 1 from public.user_blocks ub where ub.blocker_id = v_producer and ub.blocked_id = new.user_id) then
    raise exception 'You can''t comment on this producer''s beats.' using errcode = 'P0001';
  end if;
  if v_parent.user_id is not null
     and exists (select 1 from public.user_blocks ub where ub.blocker_id = v_parent.user_id and ub.blocked_id = new.user_id) then
    raise exception 'You can''t reply to this person.' using errcode = 'P0001';
  end if;

  if (select count(*) from public.beat_comments c
      where c.user_id = new.user_id and c.created_at > now() - interval '1 minute') >= 5 then
    raise exception 'You''re commenting too fast. Wait a minute and try again.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.beat_comments c
      where c.user_id = new.user_id and c.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'You''ve posted a lot of comments this hour. Try again later.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.beat_comments c
             where c.user_id = new.user_id and c.beat_id = new.beat_id and c.body = new.body
               and c.created_at > now() - interval '1 day') then
    raise exception 'You already posted that comment.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

revoke all on function public.beat_comment_checks() from public, anon, authenticated;

drop trigger if exists beat_comments_checks on public.beat_comments;
create trigger beat_comments_checks
  before insert on public.beat_comments
  for each row execute function public.beat_comment_checks();

-- ------------------------------------------------------------ notifications --
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
  'like', 'sale', 'free_download', 'follow',
  'collab_invite', 'collab_accepted', 'collab_declined',
  'beat_approved', 'beat_rejected', 'pack_approved', 'pack_rejected',
  'comment', 'comment_reply'
));

-- The comment it's about; deleting the comment deletes its notifications.
alter table public.notifications
  add column if not exists comment_id uuid references public.beat_comments (id) on delete cascade;
create index if not exists notifications_comment_idx on public.notifications (comment_id) where comment_id is not null;

-- "Anna commented on your beat", "Anna replied to your comment". Like likes
-- (file 20), nobody is told about a comment by someone they were blocked by.
create or replace function public.notify_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_producer uuid;
  v_title text;
  v_replied_to uuid;
  v_data jsonb;
begin
  select b.producer_id, b.title into v_producer, v_title from public.beats b where b.id = new.beat_id;
  v_replied_to := new.reply_to_user_id;
  v_data := jsonb_build_object('comment_id', new.id, 'excerpt', left(new.body, 140), 'title', v_title);

  if v_replied_to is not null and v_replied_to <> new.user_id
     and not exists (select 1 from public.user_blocks ub where ub.blocker_id = new.user_id and ub.blocked_id = v_replied_to) then
    insert into public.notifications (user_id, type, actor_id, beat_id, comment_id, data)
    values (v_replied_to, 'comment_reply', new.user_id, new.beat_id, new.id, v_data);
  end if;

  -- The producer, unless they wrote it or were just told about it as a reply.
  if v_producer is not null and v_producer <> new.user_id and v_producer is distinct from v_replied_to
     and not exists (select 1 from public.user_blocks ub where ub.blocker_id = new.user_id and ub.blocked_id = v_producer) then
    insert into public.notifications (user_id, type, actor_id, beat_id, comment_id, data)
    values (v_producer, 'comment', new.user_id, new.beat_id, new.id, v_data);
  end if;

  return null;
end;
$$;

revoke all on function public.notify_comment() from public, anon, authenticated;

drop trigger if exists beat_comments_notify on public.beat_comments;
create trigger beat_comments_notify
  after insert on public.beat_comments
  for each row execute function public.notify_comment();

notify pgrst, 'reload schema';
