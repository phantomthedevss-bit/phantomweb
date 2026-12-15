-- PHANTOM // Supabase schema. Run once in the SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text not null,
  bio text not null default '',
  badge text not null default 'NODE' check (badge in ('NODE','VERIFIED','ELITE')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_handle_format check (handle ~ '^[a-zA-Z0-9_]{3,24}$')
);
create unique index if not exists profiles_handle_lower_unique on public.profiles(lower(handle));

create table if not exists public.bot_personas (
  handle text primary key, badge text not null default 'SIMULATED NODE',
  bio text not null default '', is_active boolean not null default true, created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_handle text not null, author_badge text not null default 'NODE', is_bot boolean not null default false,
  content text not null, code_snippet text, code_language text, tags text[] not null default '{}',
  acks_count integer not null default 0, is_pinned boolean not null default false,
  is_locked boolean not null default false, created_at timestamptz not null default now(),
  author_user_id uuid references auth.users(id) on delete set null, seed_key text unique,
  constraint posts_content_length check (char_length(content) between 1 and 5000),
  constraint posts_code_length check (code_snippet is null or char_length(code_snippet) <= 12000)
);
create index if not exists posts_created_idx on public.posts(created_at desc);
create index if not exists posts_tags_idx on public.posts using gin(tags);
create index if not exists posts_acks_idx on public.posts(acks_count desc);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_handle text not null, is_bot boolean not null default false, content text not null,
  code_snippet text, created_at timestamptz not null default now(),
  author_user_id uuid references auth.users(id) on delete set null,
  parent_comment_id uuid references public.comments(id) on delete cascade, seed_key text unique,
  constraint comments_content_length check (char_length(content) between 1 and 3000),
  constraint comments_code_length check (code_snippet is null or char_length(code_snippet) <= 8000)
);
create index if not exists comments_post_idx on public.comments(post_id,created_at asc);

create table if not exists public.post_acks (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(post_id,user_id)
);
create table if not exists public.bot_acks (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  bot_handle text not null, created_at timestamptz not null default now(),
  unique(post_id,bot_handle)
);
create table if not exists public.bookmarks (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), primary key(post_id,user_id)
);
create table if not exists public.system_config (
  id integer primary key default 1 check(id=1),
  global_banner text not null default '', bot_engine_enabled boolean not null default true,
  bot_frequency text not null default 'normal' check(bot_frequency in ('slow','normal','hyperactive')),
  bot_last_tick_at timestamptz, updated_at timestamptz not null default now()
);
insert into public.system_config(id) values(1) on conflict(id) do nothing;

create table if not exists public.banned_handles (
  handle text primary key, reason text not null default 'Community moderation',
  banned_at timestamptz not null default now(), banned_by uuid references auth.users(id) on delete set null
);
create table if not exists public.bot_activity (
  id uuid primary key default gen_random_uuid(), handle text not null, action text not null,
  summary text not null, created_at timestamptz not null default now()
);
create index if not exists bot_activity_created_idx on public.bot_activity(created_at desc);

create or replace function public.refresh_post_acks_count()
returns trigger language plpgsql security definer set search_path=public as $$
declare target_id uuid;
begin
 target_id:=coalesce(new.post_id,old.post_id);
 update public.posts set acks_count=(select count(*) from public.post_acks where post_id=target_id)
 +(select count(*) from public.bot_acks where post_id=target_id) where id=target_id;
 return coalesce(new,old);
end; $$;
drop trigger if exists post_acks_count_sync on public.post_acks;
create trigger post_acks_count_sync after insert or delete on public.post_acks for each row execute function public.refresh_post_acks_count();
drop trigger if exists bot_acks_count_sync on public.bot_acks;
create trigger bot_acks_count_sync after insert or delete on public.bot_acks for each row execute function public.refresh_post_acks_count();

create or replace function public.protect_profile_fields()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if auth.role()<>'service_role' then new.user_id:=old.user_id; new.badge:=old.badge; end if;
 new.updated_at:=now(); return new;
end; $$;
drop trigger if exists profiles_protect_fields on public.profiles;
create trigger profiles_protect_fields before update on public.profiles for each row execute function public.protect_profile_fields();

create or replace function public.guard_profile_handle()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select 1 from public.banned_handles where lower(handle)=lower(new.handle)) then
   raise exception 'This handle is restricted from registration';
 end if;
 return new;
end; $$;
drop trigger if exists profiles_guard_handle on public.profiles;
create trigger profiles_guard_handle before insert or update of handle on public.profiles for each row execute function public.guard_profile_handle();

create or replace function public.guard_user_content()
returns trigger language plpgsql security definer set search_path=public as $$
declare recent_count integer;
begin
 if auth.role()='service_role' then return new; end if;
 if new.author_user_id is distinct from auth.uid() then raise exception 'Invalid author identity'; end if;
 if exists(select 1 from public.banned_handles where lower(handle)=lower(new.author_handle)) then raise exception 'This handle is restricted from posting'; end if;
 if tg_table_name='posts' then
   select count(*) into recent_count from public.posts where author_user_id=auth.uid() and created_at>now()-interval '20 seconds';
   if recent_count>=1 then raise exception 'Please wait before publishing another post'; end if;
 else
   select count(*) into recent_count from public.comments where author_user_id=auth.uid() and created_at>now()-interval '4 seconds';
   if recent_count>=3 then raise exception 'Please slow down before replying again'; end if;
 end if;
 return new;
end; $$;
drop trigger if exists guard_posts on public.posts;
create trigger guard_posts before insert on public.posts for each row execute function public.guard_user_content();
drop trigger if exists guard_comments on public.comments;
create trigger guard_comments before insert on public.comments for each row execute function public.guard_user_content();

create or replace function public.claim_bot_tick()
returns boolean language plpgsql security definer set search_path=public as $$
declare cfg public.system_config%rowtype; cooldown interval;
begin
 if auth.role()<>'service_role' then raise exception 'Not authorized'; end if;
 select * into cfg from public.system_config where id=1 for update;
 if not found or not cfg.bot_engine_enabled then return false; end if;
 cooldown:=case cfg.bot_frequency when 'slow' then interval '20 minutes' when 'hyperactive' then interval '3 minutes' else interval '8 minutes' end;
 if cfg.bot_last_tick_at is not null and cfg.bot_last_tick_at>now()-cooldown then return false; end if;
 update public.system_config set bot_last_tick_at=now(),updated_at=now() where id=1;
 return true;
end; $$;
revoke all on function public.claim_bot_tick() from public,anon,authenticated;
grant execute on function public.claim_bot_tick() to service_role;

alter table public.profiles enable row level security;
alter table public.bot_personas enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.post_acks enable row level security;
alter table public.bot_acks enable row level security;
alter table public.bookmarks enable row level security;
alter table public.system_config enable row level security;
alter table public.banned_handles enable row level security;
alter table public.bot_activity enable row level security;

drop policy if exists "profiles_read" on public.profiles;
create policy "profiles_read" on public.profiles for select to authenticated using(true);
drop policy if exists "profiles_claim" on public.profiles;
create policy "profiles_claim" on public.profiles for insert to authenticated with check(user_id=auth.uid() and badge='NODE');
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

drop policy if exists "bot_personas_read" on public.bot_personas;
create policy "bot_personas_read" on public.bot_personas for select to authenticated using(is_active=true);
drop policy if exists "posts_read" on public.posts;
create policy "posts_read" on public.posts for select to authenticated using(true);
drop policy if exists "posts_insert_own" on public.posts;
create policy "posts_insert_own" on public.posts for insert to authenticated with check(
 is_bot=false and is_pinned=false and is_locked=false and author_user_id=auth.uid()
 and author_handle=(select handle from public.profiles where user_id=auth.uid())
 and author_badge=(select badge from public.profiles where user_id=auth.uid())
);
drop policy if exists "comments_read" on public.comments;
create policy "comments_read" on public.comments for select to authenticated using(true);
drop policy if exists "comments_insert_own" on public.comments;
create policy "comments_insert_own" on public.comments for insert to authenticated with check(
 is_bot=false and author_user_id=auth.uid()
 and author_handle=(select handle from public.profiles where user_id=auth.uid())
 and exists(select 1 from public.posts where id=post_id and is_locked=false)
);

drop policy if exists "acks_read" on public.post_acks;
create policy "acks_read" on public.post_acks for select to authenticated using(true);
drop policy if exists "acks_insert_own" on public.post_acks;
create policy "acks_insert_own" on public.post_acks for insert to authenticated with check(user_id=auth.uid());
drop policy if exists "acks_delete_own" on public.post_acks;
create policy "acks_delete_own" on public.post_acks for delete to authenticated using(user_id=auth.uid());
drop policy if exists "bot_acks_read" on public.bot_acks;
create policy "bot_acks_read" on public.bot_acks for select to authenticated using(true);
drop policy if exists "bookmarks_read_own" on public.bookmarks;
create policy "bookmarks_read_own" on public.bookmarks for select to authenticated using(user_id=auth.uid());
drop policy if exists "bookmarks_insert_own" on public.bookmarks;
create policy "bookmarks_insert_own" on public.bookmarks for insert to authenticated with check(user_id=auth.uid());
drop policy if exists "bookmarks_delete_own" on public.bookmarks;
create policy "bookmarks_delete_own" on public.bookmarks for delete to authenticated using(user_id=auth.uid());
drop policy if exists "config_read" on public.system_config;
create policy "config_read" on public.system_config for select to authenticated using(true);
drop policy if exists "activity_read" on public.bot_activity;
create policy "activity_read" on public.bot_activity for select to authenticated using(true);

grant select,insert,update on public.profiles to authenticated;
grant select on public.bot_personas to authenticated;
grant select,insert on public.posts to authenticated;
grant select,insert on public.comments to authenticated;
grant select,insert,delete on public.post_acks to authenticated;
grant select,insert,delete on public.bookmarks to authenticated;
grant select on public.bot_acks,public.system_config,public.bot_activity to authenticated;
grant all on public.profiles,public.bot_personas,public.posts,public.comments,public.post_acks,public.bot_acks,public.bookmarks,public.system_config,public.banned_handles,public.bot_activity to service_role;

do $$
declare tbl text;
begin
 foreach tbl in array array['profiles','bot_personas','posts','comments','post_acks','bot_acks','system_config','bot_activity'] loop
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=tbl) then
   execute format('alter publication supabase_realtime add table public.%I',tbl);
  end if;
 end loop;
end; $$;
