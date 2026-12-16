-- ─────────────────────────────────────────────────────────────────────────────
-- Company discussion board (everyone on the Employee Portal)
--
--   • discussion_topics    — a topic in a category (title + Markdown body).
--                            HR can pin and lock topics.
--   • discussion_comments  — comments on a topic; one level of replies
--                            (parent_id points at a top-level comment).
--                            Deleting a comment with replies keeps a
--                            "[deleted]" placeholder (deleted_at, body cleared).
--   • discussion_votes     — one up (+1) or down (−1) vote per person per topic
--                            or comment. Votes are private: each person reads
--                            only their own; scores are public counters.
--
-- Scores, comment counts and last-activity times are maintained by triggers,
-- so they stay correct whoever writes. Writes go through /api/discussions/*
-- (service role) after validation; users only get SELECT.
-- Posts are kept when an account is deleted (author_id → null, shown as
-- "Former employee"); that person's votes are removed.
-- ─────────────────────────────────────────────────────────────────────────────

create table if not exists public.discussion_topics (
  id               uuid primary key default uuid_generate_v4(),
  author_id        uuid references public.profiles(id) on delete set null,
  category         text not null default 'general',
  title            text not null,
  body             text not null,
  pinned           boolean not null default false,
  locked           boolean not null default false,
  upvotes          integer not null default 0,
  downvotes        integer not null default 0,
  score            integer not null default 0,
  comment_count    integer not null default 0,
  last_activity_at timestamptz not null default now(),
  edited_at        timestamptz,
  created_at       timestamptz not null default now(),
  constraint discussion_topics_category_check check (category in ('general','ideas','questions','work','social')),
  constraint discussion_topics_title_len     check (char_length(btrim(title)) between 3 and 150),
  constraint discussion_topics_body_len      check (char_length(btrim(body)) between 1 and 10000)
);
create index if not exists discussion_topics_activity_idx on public.discussion_topics (last_activity_at desc);
create index if not exists discussion_topics_score_idx    on public.discussion_topics (score desc);
create index if not exists discussion_topics_created_idx  on public.discussion_topics (created_at desc);

create table if not exists public.discussion_comments (
  id          uuid primary key default uuid_generate_v4(),
  topic_id    uuid not null references public.discussion_topics(id) on delete cascade,
  parent_id   uuid references public.discussion_comments(id) on delete cascade,
  author_id   uuid references public.profiles(id) on delete set null,
  body        text not null,
  upvotes     integer not null default 0,
  downvotes   integer not null default 0,
  score       integer not null default 0,
  edited_at   timestamptz,
  deleted_at  timestamptz,
  deleted_by  text check (deleted_by in ('author','moderator')),
  created_at  timestamptz not null default now(),
  constraint discussion_comments_body_len check (deleted_at is not null or char_length(btrim(body)) between 1 and 5000),
  constraint discussion_comments_deleted  check ((deleted_at is null) = (deleted_by is null)),
  constraint discussion_comments_not_self check (parent_id is null or parent_id <> id)
);
create index if not exists discussion_comments_topic_idx  on public.discussion_comments (topic_id, created_at);
create index if not exists discussion_comments_parent_idx on public.discussion_comments (parent_id);

create table if not exists public.discussion_votes (
  id         uuid primary key default uuid_generate_v4(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  topic_id   uuid references public.discussion_topics(id) on delete cascade,
  comment_id uuid references public.discussion_comments(id) on delete cascade,
  value      smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  constraint discussion_votes_one_target check ((topic_id is null) <> (comment_id is null))
);
create unique index if not exists discussion_votes_topic_uniq   on public.discussion_votes (user_id, topic_id)   where topic_id is not null;
create unique index if not exists discussion_votes_comment_uniq on public.discussion_votes (user_id, comment_id) where comment_id is not null;
create index if not exists discussion_votes_topic_idx   on public.discussion_votes (topic_id);
create index if not exists discussion_votes_comment_idx on public.discussion_votes (comment_id);

-- ── Counters (triggers) ─────────────────────────────────────────────────────
create or replace function public.discussion_recount_votes()
returns trigger language plpgsql security definer set search_path = public as $$
declare t uuid; c uuid;
begin
  for t, c in select x.topic_id, x.comment_id from (values
      (case when tg_op <> 'INSERT' then old.topic_id end,   case when tg_op <> 'INSERT' then old.comment_id end),
      (case when tg_op <> 'DELETE' then new.topic_id end,   case when tg_op <> 'DELETE' then new.comment_id end)) as x(topic_id, comment_id)
  loop
    if t is not null then
      update discussion_topics d set
        upvotes   = (select count(*) from discussion_votes v where v.topic_id = t and v.value = 1),
        downvotes = (select count(*) from discussion_votes v where v.topic_id = t and v.value = -1),
        score     = coalesce((select sum(v.value) from discussion_votes v where v.topic_id = t), 0)
      where d.id = t;
    end if;
    if c is not null then
      update discussion_comments d set
        upvotes   = (select count(*) from discussion_votes v where v.comment_id = c and v.value = 1),
        downvotes = (select count(*) from discussion_votes v where v.comment_id = c and v.value = -1),
        score     = coalesce((select sum(v.value) from discussion_votes v where v.comment_id = c), 0)
      where d.id = c;
    end if;
  end loop;
  return null;
end;
$$;
drop trigger if exists discussion_votes_recount on public.discussion_votes;
create trigger discussion_votes_recount after insert or update or delete on public.discussion_votes
  for each row execute function public.discussion_recount_votes();

-- comment_count = comments that aren't deleted; last activity = newest comment.
create or replace function public.discussion_recount_comments()
returns trigger language plpgsql security definer set search_path = public as $$
declare t uuid := coalesce(new.topic_id, old.topic_id);
begin
  update discussion_topics d set
    comment_count = (select count(*) from discussion_comments c where c.topic_id = t and c.deleted_at is null),
    last_activity_at = greatest(d.created_at, coalesce((select max(c.created_at) from discussion_comments c where c.topic_id = t and c.deleted_at is null), d.created_at))
  where d.id = t;
  return null;
end;
$$;
drop trigger if exists discussion_comments_recount on public.discussion_comments;
create trigger discussion_comments_recount after insert or delete or update of deleted_at on public.discussion_comments
  for each row execute function public.discussion_recount_comments();

-- ── RLS ─────────────────────────────────────────────────────────────────────
alter table public.discussion_topics   enable row level security;
alter table public.discussion_comments enable row level security;
alter table public.discussion_votes    enable row level security;

drop policy if exists "discussion_topics_select" on public.discussion_topics;
create policy "discussion_topics_select" on public.discussion_topics for select using (public.is_employee());
drop policy if exists "discussion_comments_select" on public.discussion_comments;
create policy "discussion_comments_select" on public.discussion_comments for select using (public.is_employee());
drop policy if exists "discussion_votes_select" on public.discussion_votes;
create policy "discussion_votes_select" on public.discussion_votes for select using (user_id = auth.uid() and public.is_employee());
-- No insert / update / delete policies: writes go through /api/discussions/*.
