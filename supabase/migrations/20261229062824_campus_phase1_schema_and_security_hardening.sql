-- Campus Phase 1 schema and initial RLS hardening.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;

-- Campus student platform: Phase 1 schema.
-- Apply in the Supabase SQL Editor or with `supabase db push`.
-- This migration intentionally contains no university, student, or demo seed data.

create type public.campus_post_kind as enum (
  'study_partner',
  'tutoring',
  'marketplace',
  'need'
);

create type public.campus_post_status as enum (
  'open',
  'sold',
  'solved',
  'closed'
);

create type public.campus_verification_status as enum (
  'pending',
  'verified',
  'rejected'
);

create type public.campus_staff_role as enum (
  'ambassador',
  'moderator',
  'admin'
);

create type public.campus_verification_method as enum (
  'university_email',
  'student_id'
);

create type public.campus_verification_request_status as enum (
  'pending',
  'approved',
  'rejected'
);

create type public.campus_conversation_kind as enum (
  'direct',
  'study_group'
);

create table public.universities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text not null,
  slug text not null unique,
  sector text not null check (sector in ('private', 'public')),
  active boolean not null default false,
  allowed_email_domains text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint universities_name_length check (char_length(name) between 2 and 160),
  constraint universities_short_name_length check (char_length(short_name) between 2 and 40)
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  university_id uuid references public.universities (id) on delete restrict,
  display_name text not null default '',
  department text,
  study_year smallint,
  bio text not null default '',
  avatar_path text,
  is_discoverable boolean not null default true,
  verification_status public.campus_verification_status not null default 'pending',
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_length check (char_length(display_name) <= 80),
  constraint profiles_bio_length check (char_length(bio) <= 500),
  constraint profiles_study_year_range check (study_year is null or study_year between 1 and 10),
  constraint profiles_verified_timestamp check (
    (verification_status = 'verified' and verified_at is not null)
    or (verification_status <> 'verified' and verified_at is null)
  )
);

create table public.campus_staff (
  university_id uuid not null references public.universities (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.campus_staff_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (university_id, user_id, role)
);

create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  university_id uuid not null references public.universities (id) on delete restrict,
  method public.campus_verification_method not null,
  student_email text,
  document_path text,
  status public.campus_verification_request_status not null default 'pending',
  reviewed_by uuid references public.profiles (id) on delete set null,
  review_note text not null default '',
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint verification_request_evidence check (
    (method = 'university_email' and student_email is not null and document_path is null)
    or (method = 'student_id' and document_path is not null and student_email is null)
  ),
  constraint verification_review_timestamp check (
    (status = 'pending' and reviewed_at is null)
    or (status <> 'pending' and reviewed_at is not null)
  )
);

create unique index verification_requests_one_pending_per_user
  on public.verification_requests (user_id)
  where status = 'pending';

create table public.campus_posts (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities (id) on delete restrict,
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind public.campus_post_kind not null,
  title text not null,
  body text not null,
  subject text,
  amount numeric(10, 2),
  currency text not null default 'BDT' check (currency = 'BDT'),
  item_condition text check (item_condition in ('new', 'like_new', 'good', 'fair')),
  deadline_at timestamptz,
  location text,
  status public.campus_post_status not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campus_posts_title_length check (char_length(title) between 4 and 120),
  constraint campus_posts_body_length check (char_length(body) between 10 and 3000),
  constraint campus_posts_amount_nonnegative check (amount is null or amount >= 0),
  constraint campus_posts_listing_fields check (
    (kind = 'marketplace' or item_condition is null)
    and (kind in ('marketplace', 'tutoring') or amount is null)
  )
);

create index campus_posts_feed_idx
  on public.campus_posts (university_id, status, created_at desc);
create index campus_posts_author_idx on public.campus_posts (author_id, created_at desc);

create table public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.campus_posts (id) on delete cascade,
  storage_path text not null unique,
  position smallint not null default 0 check (position between 0 and 9),
  created_at timestamptz not null default now(),
  unique (post_id, position)
);

create table public.post_replies (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.campus_posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint post_replies_body_length check (char_length(body) between 1 and 2000)
);

create index post_replies_post_idx on public.post_replies (post_id, created_at);

create table public.post_saves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.campus_posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table public.student_blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint student_blocks_not_self check (blocker_id <> blocked_id)
);

create table public.study_groups (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null unique references public.campus_posts (id) on delete cascade,
  university_id uuid not null references public.universities (id) on delete restrict,
  created_by uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  subject text,
  deadline_at timestamptz,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_at timestamptz not null default now()
);

create table public.study_group_members (
  group_id uuid not null references public.study_groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities (id) on delete restrict,
  kind public.campus_conversation_kind not null,
  created_by uuid not null references public.profiles (id) on delete cascade,
  post_id uuid references public.campus_posts (id) on delete set null,
  study_group_id uuid references public.study_groups (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint conversation_context_matches_kind check (
    (kind = 'direct' and study_group_id is null)
    or (kind = 'study_group' and study_group_id is not null)
  )
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint messages_body_length check (char_length(body) between 1 and 4000)
);

create index messages_conversation_idx on public.messages (conversation_id, created_at);

create table public.tutoring_requests (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.campus_posts (id) on delete cascade,
  requester_id uuid not null references public.profiles (id) on delete cascade,
  tutor_id uuid not null references public.profiles (id) on delete cascade,
  message text not null default '',
  proposed_at timestamptz,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tutoring_requests_not_self check (requester_id <> tutor_id),
  constraint tutoring_requests_message_length check (char_length(message) <= 1500),
  unique (post_id, requester_id)
);

create table public.tutor_reviews (
  id uuid primary key default gen_random_uuid(),
  tutoring_request_id uuid not null unique references public.tutoring_requests (id) on delete cascade,
  reviewer_id uuid not null references public.profiles (id) on delete cascade,
  tutor_id uuid not null references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  review text not null default '',
  created_at timestamptz not null default now(),
  constraint tutor_reviews_not_self check (reviewer_id <> tutor_id),
  constraint tutor_reviews_length check (char_length(review) <= 1000)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  university_id uuid not null references public.universities (id) on delete restrict,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_post_id uuid references public.campus_posts (id) on delete set null,
  target_user_id uuid references public.profiles (id) on delete set null,
  reason text not null
    check (reason in ('harassment', 'spam', 'fraud', 'unsafe', 'academic_misconduct', 'other')),
  details text not null default '',
  status text not null default 'pending'
    check (status in ('pending', 'in_review', 'resolved', 'dismissed')),
  assigned_to uuid references public.profiles (id) on delete set null,
  resolution_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reports_single_target check (
    (target_post_id is not null and target_user_id is null)
    or (target_post_id is null and target_user_id is not null)
  ),
  constraint reports_details_length check (char_length(details) <= 2000)
);

create index reports_queue_idx on public.reports (university_id, status, created_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null
    check (kind in ('post_reply', 'message', 'tutoring_request', 'verification_update')),
  title text not null,
  body text not null,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);

create or replace function public.is_campus_member(
  p_user_id uuid,
  p_university_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.universities u on u.id = p.university_id
    where p.id = p_user_id
      and p.university_id = p_university_id
      and u.active
      and p.verification_status = 'verified'
      and (
        p_user_id = auth.uid()
        or exists (
          select 1
          from public.campus_staff s
          where s.user_id = auth.uid()
            and s.university_id = p_university_id
            and s.active
        )
      )
  );
$$;

create or replace function public.is_campus_staff(
  p_user_id uuid,
  p_university_id uuid,
  p_roles public.campus_staff_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.campus_staff s
    where p_user_id = auth.uid()
      and s.user_id = p_user_id
      and s.university_id = p_university_id
      and s.active
      and (p_roles is null or s.role = any (p_roles))
  );
$$;

create or replace function public.is_blocked_between(
  p_user_a uuid,
  p_user_b uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.student_blocks b
    where auth.uid() in (p_user_a, p_user_b)
      and (
        (b.blocker_id = p_user_a and b.blocked_id = p_user_b)
        or (b.blocker_id = p_user_b and b.blocked_id = p_user_a)
      )
  );
$$;

create or replace function public.is_conversation_member(
  p_conversation_id uuid,
  p_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversations c
    join public.conversation_members mine
      on mine.conversation_id = c.id
     and mine.user_id = p_user_id
    where c.id = p_conversation_id
      and p_user_id = auth.uid()
      and public.is_campus_member(p_user_id, c.university_id)
      and not exists (
        select 1
        from public.conversation_members other_member
        where other_member.conversation_id = c.id
          and other_member.user_id <> p_user_id
          and public.is_blocked_between(p_user_id, other_member.user_id)
      )
  );
$$;

create or replace function public.is_allowed_university_email(
  p_university_id uuid,
  p_email text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users au
    join public.universities u on u.id = p_university_id
    cross join lateral unnest(u.allowed_email_domains) as allowed(domain)
    where au.id = auth.uid()
      and au.email_confirmed_at is not null
      and lower(au.email) = lower(p_email)
      and lower(au.email) like '%@' || lower(allowed.domain)
  );
$$;

create or replace function public.validate_student_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  blocker_university uuid;
  target_university uuid;
begin
  select university_id into blocker_university
  from public.profiles
  where id = new.blocker_id
    and verification_status = 'verified';

  select university_id into target_university
  from public.profiles
  where id = new.blocked_id
    and verification_status = 'verified';

  if blocker_university is null
     or target_university is null
     or blocker_university <> target_university then
    raise exception 'Blocking is limited to verified students at your campus';
  end if;
  return new;
end;
$$;

create trigger validate_student_block
  before insert on public.student_blocks
  for each row execute function public.validate_student_block();

revoke all on function public.is_campus_member(uuid, uuid) from public;
revoke all on function public.is_campus_staff(uuid, uuid, public.campus_staff_role[]) from public;
revoke all on function public.is_blocked_between(uuid, uuid) from public;
revoke all on function public.is_conversation_member(uuid, uuid) from public;
revoke all on function public.is_allowed_university_email(uuid, text) from public;
grant execute on function public.is_campus_member(uuid, uuid) to authenticated;
grant execute on function public.is_campus_staff(uuid, uuid, public.campus_staff_role[]) to authenticated;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;
grant execute on function public.is_conversation_member(uuid, uuid) to authenticated;
grant execute on function public.is_allowed_university_email(uuid, text) to authenticated;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create or replace function public.protect_profile_verification_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() = old.id
     and not public.is_campus_staff(auth.uid(), old.university_id, array['admin']::public.campus_staff_role[]) then
    if new.verification_status is distinct from old.verification_status
       or new.verified_at is distinct from old.verified_at then
      raise exception 'Verification status is managed by campus staff';
    end if;

    if old.university_id is not null
       and new.university_id is distinct from old.university_id then
      raise exception 'A verified campus selection cannot be changed';
    end if;

    if old.university_id is null and new.university_id is not null
       and not exists (
         select 1 from public.universities u
         where u.id = new.university_id and u.active
       ) then
      raise exception 'Choose an active university';
    end if;
  end if;

  return new;
end;
$$;

create trigger protect_profile_verification_fields
  before update on public.profiles
  for each row execute function public.protect_profile_verification_fields();

create or replace function public.protect_verification_request_updates()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.university_id is distinct from old.university_id
     or new.method is distinct from old.method
     or new.student_email is distinct from old.student_email
     or new.document_path is distinct from old.document_path
     or new.submitted_at is distinct from old.submitted_at then
    raise exception 'Verification request evidence cannot be changed after submission';
  end if;

  if old.status <> 'pending'
     or new.status not in ('approved', 'rejected')
     or new.reviewed_by is distinct from auth.uid() then
    raise exception 'Only a campus reviewer can make one final decision on a pending request';
  end if;

  new.reviewed_at := now();
  return new;
end;
$$;

create trigger protect_verification_request_updates
  before update on public.verification_requests
  for each row execute function public.protect_verification_request_updates();

create or replace function public.sync_profile_verification_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' and old.status is distinct from new.status then
    update public.profiles
    set university_id = new.university_id,
        verification_status = 'verified',
        verified_at = now()
    where id = new.user_id;
    insert into public.notifications (user_id, kind, title, body, entity_id)
    values (new.user_id, 'verification_update', 'Campus verification approved',
      'Your student profile is now verified for your university community.', new.id);
  elsif new.status = 'rejected' and old.status is distinct from new.status then
    update public.profiles
    set verification_status = 'rejected',
        verified_at = null
    where id = new.user_id;
    insert into public.notifications (user_id, kind, title, body, entity_id)
    values (new.user_id, 'verification_update', 'Verification needs another look',
      'Please review the campus team note and submit a new verification request.', new.id);
  end if;
  return new;
end;
$$;

create trigger sync_profile_verification_status
  after update of status on public.verification_requests
  for each row execute function public.sync_profile_verification_status();

create or replace function public.create_study_group_for_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_group_id uuid;
begin
  if new.kind = 'study_partner' then
    insert into public.study_groups (
      post_id, university_id, created_by, title, subject, deadline_at
    )
    values (
      new.id, new.university_id, new.author_id, new.title, new.subject, new.deadline_at
    )
    returning id into new_group_id;

    insert into public.study_group_members (group_id, user_id)
    values (new_group_id, new.author_id);
  end if;
  return new;
end;
$$;

create trigger create_study_group_for_post
  after insert on public.campus_posts
  for each row execute function public.create_study_group_for_post();

create or replace function public.sync_study_group_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'study_partner' and new.status is distinct from old.status then
    update public.study_groups
    set status = case when new.status = 'open' then 'open' else 'closed' end
    where post_id = new.id;
  end if;
  return new;
end;
$$;

create trigger sync_study_group_status
  after update of status on public.campus_posts
  for each row execute function public.sync_study_group_status();

create or replace function public.protect_post_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.university_id is distinct from old.university_id
     or new.author_id is distinct from old.author_id
     or new.kind is distinct from old.kind
     or new.created_at is distinct from old.created_at then
    raise exception 'Post ownership and campus cannot be changed';
  end if;
  return new;
end;
$$;

create trigger protect_post_identity
  before update on public.campus_posts
  for each row execute function public.protect_post_identity();

create or replace function public.notify_post_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author uuid;
begin
  select p.author_id into post_author
  from public.campus_posts p
  where p.id = new.post_id;

  if post_author is not null and post_author <> new.author_id then
    insert into public.notifications (user_id, kind, title, body, entity_id)
    values (post_author, 'post_reply', 'New reply to your campus post',
      'A verified student replied to your post.', new.post_id);
  end if;
  return new;
end;
$$;

create trigger notify_post_reply
  after insert on public.post_replies
  for each row execute function public.notify_post_reply();

create or replace function public.notify_conversation_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, kind, title, body, entity_id)
  select cm.user_id, 'message', 'New campus message',
    'You have a new message from a verified campus student.', new.conversation_id
  from public.conversation_members cm
  where cm.conversation_id = new.conversation_id
    and cm.user_id <> new.sender_id;
  return new;
end;
$$;

create trigger notify_conversation_message
  after insert on public.messages
  for each row execute function public.notify_conversation_message();

create or replace function public.notify_tutoring_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, kind, title, body, entity_id)
  values (new.tutor_id, 'tutoring_request', 'New tutoring request',
    'A verified student requested a tutoring session.', new.id);
  return new;
end;
$$;

create trigger notify_tutoring_request
  after insert on public.tutoring_requests
  for each row execute function public.notify_tutoring_request();

create or replace function public.protect_tutoring_request_updates()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.post_id is distinct from old.post_id
     or new.requester_id is distinct from old.requester_id
     or new.tutor_id is distinct from old.tutor_id
     or new.created_at is distinct from old.created_at
     or old.status <> 'pending' then
    raise exception 'Tutoring request identity is immutable and only pending requests can change';
  end if;

  if auth.uid() = old.tutor_id and new.status not in ('accepted', 'declined') then
    raise exception 'Tutors may accept or decline a request';
  elsif auth.uid() = old.requester_id and new.status <> 'cancelled' then
    raise exception 'Requesters may cancel a pending request';
  elsif auth.uid() not in (old.tutor_id, old.requester_id) then
    raise exception 'Only a tutoring participant may update this request';
  end if;
  return new;
end;
$$;

create trigger protect_tutoring_request_updates
  before update on public.tutoring_requests
  for each row execute function public.protect_tutoring_request_updates();

create or replace function public.protect_report_updates()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.university_id is distinct from old.university_id
     or new.reporter_id is distinct from old.reporter_id
     or new.target_post_id is distinct from old.target_post_id
     or new.target_user_id is distinct from old.target_user_id
     or new.reason is distinct from old.reason
     or new.details is distinct from old.details
     or new.created_at is distinct from old.created_at then
    raise exception 'Report details cannot be changed after submission';
  end if;
  return new;
end;
$$;

create trigger protect_report_updates
  before update on public.reports
  for each row execute function public.protect_report_updates();

create or replace function public.protect_notification_updates()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.kind is distinct from old.kind
     or new.title is distinct from old.title
     or new.body is distinct from old.body
     or new.entity_id is distinct from old.entity_id
     or new.created_at is distinct from old.created_at then
    raise exception 'Only the notification read marker can be updated';
  end if;
  return new;
end;
$$;

create trigger protect_notification_updates
  before update on public.notifications
  for each row execute function public.protect_notification_updates();

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger set_posts_updated_at
  before update on public.campus_posts
  for each row execute function public.set_updated_at();
create trigger set_tutoring_requests_updated_at
  before update on public.tutoring_requests
  for each row execute function public.set_updated_at();
create trigger set_reports_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();

alter table public.universities enable row level security;
alter table public.profiles enable row level security;
alter table public.campus_staff enable row level security;
alter table public.verification_requests enable row level security;
alter table public.campus_posts enable row level security;
alter table public.post_media enable row level security;
alter table public.post_replies enable row level security;
alter table public.post_saves enable row level security;
alter table public.student_blocks enable row level security;
alter table public.study_groups enable row level security;
alter table public.study_group_members enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.tutoring_requests enable row level security;
alter table public.tutor_reviews enable row level security;
alter table public.reports enable row level security;
alter table public.notifications enable row level security;

grant usage on schema public to anon, authenticated;
grant select on public.universities to anon, authenticated;
grant update on public.universities to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.campus_staff to authenticated;
grant select, insert, update on public.verification_requests to authenticated;
grant select, insert, update, delete on public.campus_posts to authenticated;
grant select, insert, delete on public.post_media to authenticated;
grant select, insert, delete on public.post_replies to authenticated;
grant select, insert, delete on public.post_saves to authenticated;
grant select, insert, delete on public.student_blocks to authenticated;
grant select on public.study_groups to authenticated;
grant select, insert, delete on public.study_group_members to authenticated;
grant select, insert on public.conversations to authenticated;
grant select, insert, update, delete on public.conversation_members to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert, update on public.tutoring_requests to authenticated;
grant select, insert on public.tutor_reviews to authenticated;
grant select, insert, update on public.reports to authenticated;
grant select, update on public.notifications to authenticated;

create policy "active universities are publicly discoverable"
  on public.universities for select to anon, authenticated
  using (active);
create policy "campus admins can read all universities"
  on public.universities for select to authenticated
  using (public.is_campus_staff(auth.uid(), id, array['admin']::public.campus_staff_role[]));
create policy "campus admins update universities"
  on public.universities for update to authenticated
  using (public.is_campus_staff(auth.uid(), id, array['admin']::public.campus_staff_role[]))
  with check (public.is_campus_staff(auth.uid(), id, array['admin']::public.campus_staff_role[]));

create policy "profile owner or same campus can read profile"
  on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or (
      university_id is not null
      and (
        public.is_campus_staff(auth.uid(), university_id)
        or (
          is_discoverable
          and verification_status = 'verified'
          and public.is_campus_member(auth.uid(), university_id)
        )
      )
    )
  );
create policy "profile owner updates own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "staff can view own campus team"
  on public.campus_staff for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_campus_staff(auth.uid(), university_id, array['admin']::public.campus_staff_role[])
  );
create policy "campus admins manage staff"
  on public.campus_staff for insert to authenticated
  with check (public.is_campus_staff(auth.uid(), university_id, array['admin']::public.campus_staff_role[]));
create policy "campus admins update staff"
  on public.campus_staff for update to authenticated
  using (public.is_campus_staff(auth.uid(), university_id, array['admin']::public.campus_staff_role[]))
  with check (public.is_campus_staff(auth.uid(), university_id, array['admin']::public.campus_staff_role[]));
create policy "campus admins remove staff"
  on public.campus_staff for delete to authenticated
  using (public.is_campus_staff(auth.uid(), university_id, array['admin']::public.campus_staff_role[]));

create policy "students create own verification requests"
  on public.verification_requests for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = 'pending'
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.university_id = university_id
        and p.verification_status in ('pending', 'rejected')
    )
    and (
      (method = 'university_email'
        and public.is_allowed_university_email(university_id, student_email))
      or (method = 'student_id'
        and (storage.foldername(document_path))[1] = auth.uid()::text)
    )
  );
create policy "students and campus reviewers read verification requests"
  on public.verification_requests for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_campus_staff(auth.uid(), university_id, array['moderator', 'admin']::public.campus_staff_role[])
  );
create policy "campus reviewers update verification requests"
  on public.verification_requests for update to authenticated
  using (public.is_campus_staff(auth.uid(), university_id, array['moderator', 'admin']::public.campus_staff_role[]))
  with check (public.is_campus_staff(auth.uid(), university_id, array['moderator', 'admin']::public.campus_staff_role[]));

create policy "verified campus members read posts"
  on public.campus_posts for select to authenticated
  using (
    public.is_campus_member(auth.uid(), university_id)
    and not public.is_blocked_between(auth.uid(), author_id)
  );
create policy "verified campus members create own posts"
  on public.campus_posts for insert to authenticated
  with check (
    author_id = auth.uid()
    and status = 'open'
    and public.is_campus_member(auth.uid(), university_id)
  );
create policy "post authors and campus moderators update posts"
  on public.campus_posts for update to authenticated
  using (
    (author_id = auth.uid() and public.is_campus_member(auth.uid(), university_id))
    or public.is_campus_staff(auth.uid(), university_id, array['moderator', 'admin']::public.campus_staff_role[])
  )
  with check (
    (author_id = auth.uid() and public.is_campus_member(auth.uid(), university_id))
    or public.is_campus_staff(auth.uid(), university_id, array['moderator', 'admin']::public.campus_staff_role[])
  );
create policy "post authors and campus moderators delete posts"
  on public.campus_posts for delete to authenticated
  using (
    (author_id = auth.uid() and public.is_campus_member(auth.uid(), university_id))
    or public.is_campus_staff(auth.uid(), university_id, array['moderator', 'admin']::public.campus_staff_role[])
  );

create policy "members read media for visible posts"
  on public.post_media for select to authenticated
  using (
    exists (
      select 1
      from public.campus_posts p
      where p.id = post_id
        and public.is_campus_member(auth.uid(), p.university_id)
        and not public.is_blocked_between(auth.uid(), p.author_id)
    )
  );
create policy "verified post authors attach media"
  on public.post_media for insert to authenticated
  with check (
    exists (
      select 1 from public.campus_posts p
      where p.id = post_id
        and p.author_id = auth.uid()
        and p.status = 'open'
        and storage_path like p.university_id::text || '/' || p.id::text || '/%'
    )
  );
create policy "post authors remove own media"
  on public.post_media for delete to authenticated
  using (
    exists (
      select 1 from public.campus_posts p
      where p.id = post_id and p.author_id = auth.uid()
    )
  );

create policy "members read replies to visible posts"
  on public.post_replies for select to authenticated
  using (
    exists (
      select 1
      from public.campus_posts p
      where p.id = post_id
        and public.is_campus_member(auth.uid(), p.university_id)
        and not public.is_blocked_between(auth.uid(), p.author_id)
    )
  );
create policy "verified members reply to visible posts"
  on public.post_replies for insert to authenticated
  with check (
    author_id = auth.uid()
    and exists (
      select 1
      from public.campus_posts p
      where p.id = post_id
        and p.status = 'open'
        and public.is_campus_member(auth.uid(), p.university_id)
        and not public.is_blocked_between(auth.uid(), p.author_id)
    )
  );
create policy "reply authors and moderators remove replies"
  on public.post_replies for delete to authenticated
  using (
    author_id = auth.uid()
    or exists (
      select 1 from public.campus_posts p
      where p.id = post_id
        and public.is_campus_staff(auth.uid(), p.university_id, array['moderator', 'admin']::public.campus_staff_role[])
    )
  );

create policy "students read own saved posts"
  on public.post_saves for select to authenticated
  using (user_id = auth.uid());
create policy "students save visible posts"
  on public.post_saves for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.campus_posts p where p.id = post_id)
  );
create policy "students unsave own posts"
  on public.post_saves for delete to authenticated
  using (user_id = auth.uid());

create policy "students manage their own blocks"
  on public.student_blocks for select to authenticated
  using (blocker_id = auth.uid());
create policy "verified students block same campus students"
  on public.student_blocks for insert to authenticated
  with check (blocker_id = auth.uid());
create policy "students remove their own blocks"
  on public.student_blocks for delete to authenticated
  using (blocker_id = auth.uid());

create policy "verified members read study groups"
  on public.study_groups for select to authenticated
  using (public.is_campus_member(auth.uid(), university_id));
create policy "members read study group roster"
  on public.study_group_members for select to authenticated
  using (
    exists (
      select 1 from public.study_groups g
      where g.id = group_id
        and public.is_campus_member(auth.uid(), g.university_id)
    )
  );
create policy "verified students join campus study groups"
  on public.study_group_members for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.study_groups g
      where g.id = group_id
        and g.status = 'open'
        and public.is_campus_member(auth.uid(), g.university_id)
        and not public.is_blocked_between(auth.uid(), g.created_by)
      and not exists (
        select 1
        from public.study_group_members existing_member
        where existing_member.group_id = g.id
          and public.is_blocked_between(auth.uid(), existing_member.user_id)
      )
    )
  );
create policy "students leave groups"
  on public.study_group_members for delete to authenticated
  using (user_id = auth.uid());

create policy "conversation participants read conversations"
  on public.conversations for select to authenticated
  using (public.is_conversation_member(id, auth.uid()));
create policy "verified students create campus conversations"
  on public.conversations for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_campus_member(auth.uid(), university_id)
    and (
      post_id is null
      or exists (
        select 1 from public.campus_posts p
        where p.id = post_id and p.university_id = university_id
      )
    )
    and (
      (kind = 'direct' and study_group_id is null)
      or exists (
        select 1 from public.study_groups g
        where g.id = study_group_id
          and g.university_id = university_id
          and exists (
            select 1 from public.study_group_members gm
            where gm.group_id = g.id and gm.user_id = auth.uid()
          )
      )
    )
  );
create policy "participants read conversation members"
  on public.conversation_members for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_conversation_member(conversation_id, auth.uid())
  );
create policy "conversation creator adds verified participants"
  on public.conversation_members for insert to authenticated
  with check (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and public.is_campus_member(auth.uid(), c.university_id)
        and exists (
          select 1 from public.profiles participant
          where participant.id = user_id
            and participant.university_id = c.university_id
            and participant.verification_status = 'verified'
        )
        and (
          c.created_by = auth.uid()
          or public.is_conversation_member(c.id, auth.uid())
        )
        and not public.is_blocked_between(auth.uid(), user_id)
    )
  );
create policy "participants update own read marker"
  on public.conversation_members for update to authenticated
  using (user_id = auth.uid() and public.is_conversation_member(conversation_id, auth.uid()))
  with check (user_id = auth.uid() and public.is_conversation_member(conversation_id, auth.uid()));
create policy "students leave conversations"
  on public.conversation_members for delete to authenticated
  using (user_id = auth.uid());
create policy "conversation members read messages"
  on public.messages for select to authenticated
  using (public.is_conversation_member(conversation_id, auth.uid()));
create policy "verified participants send messages"
  on public.messages for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_conversation_member(conversation_id, auth.uid())
  );

create policy "tutoring participants read requests"
  on public.tutoring_requests for select to authenticated
  using (requester_id = auth.uid() or tutor_id = auth.uid());
create policy "verified students request tutoring"
  on public.tutoring_requests for insert to authenticated
  with check (
    requester_id = auth.uid()
    and status = 'pending'
    and exists (
      select 1 from public.campus_posts p
      where p.id = post_id
        and p.kind = 'tutoring'
        and p.status = 'open'
        and p.author_id = tutor_id
        and p.author_id <> auth.uid()
        and p.university_id = (
          select profile.university_id from public.profiles profile
          where profile.id = auth.uid()
        )
    )
    and exists (
      select 1 from public.profiles tutor
      where tutor.id = tutor_id
        and tutor.university_id is not null
        and tutor.verification_status = 'verified'
        and public.is_campus_member(auth.uid(), tutor.university_id)
        and not public.is_blocked_between(auth.uid(), tutor_id)
    )
  );
create policy "tutors respond and students cancel requests"
  on public.tutoring_requests for update to authenticated
  using (requester_id = auth.uid() or tutor_id = auth.uid())
  with check (
    (tutor_id = auth.uid() and status in ('accepted', 'declined'))
    or (requester_id = auth.uid() and status = 'cancelled')
  );

create policy "requesters review completed tutoring"
  on public.tutor_reviews for select to authenticated
  using (reviewer_id = auth.uid() or tutor_id = auth.uid());
create policy "verified requesters review accepted tutoring"
  on public.tutor_reviews for insert to authenticated
  with check (
    reviewer_id = auth.uid()
    and exists (
      select 1 from public.tutoring_requests tr
      join public.campus_posts p on p.id = tr.post_id
      where tr.id = tutoring_request_id
        and tr.requester_id = auth.uid()
        and tr.tutor_id = tutor_id
        and tr.status = 'accepted'
        and public.is_campus_member(auth.uid(), p.university_id)
        and not public.is_blocked_between(auth.uid(), tutor_id)
    )
  );

create policy "students submit same campus reports"
  on public.reports for insert to authenticated
  with check (
    reporter_id = auth.uid()
    and status = 'pending'
    and public.is_campus_member(auth.uid(), university_id)
    and (
      exists (
        select 1 from public.campus_posts p
        where p.id = target_post_id and p.university_id = university_id
      )
      or exists (
        select 1 from public.profiles target
        where target.id = target_user_id
          and target.university_id = university_id
          and target.id <> auth.uid()
      )
    )
  );
create policy "reporters and campus moderators read reports"
  on public.reports for select to authenticated
  using (
    reporter_id = auth.uid()
    or public.is_campus_staff(auth.uid(), university_id, array['moderator', 'admin']::public.campus_staff_role[])
  );
create policy "campus moderators manage reports"
  on public.reports for update to authenticated
  using (public.is_campus_staff(auth.uid(), university_id, array['moderator', 'admin']::public.campus_staff_role[]))
  with check (public.is_campus_staff(auth.uid(), university_id, array['moderator', 'admin']::public.campus_staff_role[]));

create policy "students read own notifications"
  on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "students mark own notifications read"
  on public.notifications for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('student-verification', 'student-verification', false, 10485760, array['image/jpeg', 'image/png', 'application/pdf']),
  ('campus-post-media', 'campus-post-media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('profile-avatars', 'profile-avatars', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "students upload own avatar"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
create policy "students read permitted campus avatars"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from public.profiles p
        where p.id::text = (storage.foldername(name))[1]
          and p.is_discoverable
          and p.university_id is not null
          and public.is_campus_member(auth.uid(), p.university_id)
      )
    )
  );
create policy "students delete own avatar"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "students upload own verification evidence"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'student-verification'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.verification_status in ('pending', 'rejected')
    )
  );
create policy "students and campus reviewers read verification evidence"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'student-verification'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from public.verification_requests vr
        where vr.document_path = name
          and public.is_campus_staff(auth.uid(), vr.university_id, array['moderator', 'admin']::public.campus_staff_role[])
      )
    )
  );
create policy "students remove own verification evidence"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'student-verification'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "verified campus members read post media"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'campus-post-media'
    and exists (
      select 1 from public.campus_posts p
      where p.id::text = (storage.foldername(name))[2]
        and p.university_id::text = (storage.foldername(name))[1]
        and public.is_campus_member(auth.uid(), p.university_id)
        and not public.is_blocked_between(auth.uid(), p.author_id)
    )
  );
create policy "verified post authors upload post media"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'campus-post-media'
    and exists (
      select 1 from public.campus_posts p
      where p.id::text = (storage.foldername(name))[2]
        and p.university_id::text = (storage.foldername(name))[1]
        and p.author_id = auth.uid()
        and p.status = 'open'
    )
  );
create policy "post authors delete post media"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'campus-post-media'
    and exists (
      select 1 from public.campus_posts p
      where p.id::text = (storage.foldername(name))[2]
        and p.author_id = auth.uid()
    )
  );
