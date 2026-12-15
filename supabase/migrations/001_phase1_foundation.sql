-- CROW Phase 1: Foundation Database Schema & Row Level Security (Supabase PostgreSQL)
-- Preserves extensible taxonomy, least-privilege RBAC, and strict preparation privacy.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Roles & Identity
-- ---------------------------------------------------------------------------

create table if not exists public.roles (
  code text primary key,
  label text not null,
  description text not null
);

insert into public.roles (code, label, description) values
  ('student', 'Student', 'Competitive examination aspirant preparing independently or with peers'),
  ('individual_creator', 'Individual Creator', 'Aspirant or educator sharing briefings, study rooms, roadmaps, and hourly learning'),
  ('coaching_institute', 'Coaching Institute', 'Verified institution account entity'),
  ('institute_admin', 'Institute Administrator', 'Authorized administrator managing an institute profile, courses, and faculty'),
  ('institute_faculty', 'Institute Faculty', 'Authorized educator teaching assigned institute batches and subjects'),
  ('platform_admin', 'Platform Administrator', 'CROW trust, verification, moderation, and system administrator')
on conflict (code) do nothing;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  avatar_url text,
  preferred_languages text[] not null default array['en'],
  target_exam_slugs text[] not null default '{}',
  target_subject_slugs text[] not null default '{}',
  preparation_stage text not null default 'foundation' check (
    preparation_stage in ('foundation', 'intermediate', 'revision', 'pyq_intensive', 'final_attempt')
  ),
  target_exam_date date,
  privacy_level text not null default 'private' check (
    privacy_level in ('private', 'selective', 'public')
  ),
  onboarding_completed boolean not null default false,
  account_status text not null default 'active' check (
    account_status in ('active', 'pending_deletion', 'suspended')
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role_code text not null references public.roles (code) on delete restrict,
  granted_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (user_id, role_code)
);

create index if not exists idx_user_roles_user_id on public.user_roles (user_id);

create table if not exists public.creator_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  display_handle text not null unique,
  bio text not null default '',
  education_background text not null default '',
  expertise_subjects text[] not null default '{}',
  exam_experience text not null default '',
  teaching_languages text[] not null default array['en'],
  preparation_interests text[] not null default '{}',
  preparation_mode text not null default 'private' check (
    preparation_mode in ('public', 'private')
  ),
  verification_status text not null default 'unverified' check (
    verification_status in ('unverified', 'pending', 'verified')
  ),
  verification_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.institutes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  official_email text not null,
  official_phone text,
  description text not null default '',
  exam_categories text[] not null default '{}',
  teaching_languages text[] not null default array['en'],
  policies_summary text not null default '',
  verification_status text not null default 'pending' check (
    verification_status in ('pending', 'verified', 'rejected')
  ),
  verification_docs_meta jsonb not null default '[]'::jsonb,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.institute_members (
  id uuid primary key default gen_random_uuid(),
  institute_id uuid not null references public.institutes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  member_role text not null check (member_role in ('institute_admin', 'institute_faculty')),
  assigned_subjects text[] not null default '{}',
  assigned_batches text[] not null default '{}',
  status text not null default 'invited' check (status in ('invited', 'active', 'revoked')),
  invited_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  unique (institute_id, user_id)
);

create index if not exists idx_institute_members_user on public.institute_members (user_id);

create table if not exists public.faculty_profiles (
  id uuid primary key default gen_random_uuid(),
  institute_member_id uuid not null unique references public.institute_members (id) on delete cascade,
  qualifications text not null default '',
  experience_years integer not null default 0 check (experience_years >= 0),
  bio text not null default '',
  schedule_summary text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  requester_user_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('creator', 'institute', 'faculty')),
  target_id uuid not null,
  submitted_payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 2. Extensible Examination & Subject Taxonomy
-- ---------------------------------------------------------------------------

create table if not exists public.languages (
  code text primary key,
  name text not null,
  native_name text not null,
  is_active boolean not null default true
);

create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  category text not null check (
    category in ('railway', 'ssc', 'engineering', 'banking', 'civil_services', 'state', 'other')
  ),
  is_technical boolean not null default false,
  description text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 100
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  domain text not null,
  is_active boolean not null default true
);

create table if not exists public.exam_subjects (
  exam_id uuid not null references public.exams (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  primary key (exam_id, subject_id)
);

-- ---------------------------------------------------------------------------
-- 3. Phase 1 Preparation Foundation & Notifications
-- ---------------------------------------------------------------------------

create table if not exists public.preparation_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  exam_slug text not null,
  subject_slug text not null,
  title text not null,
  notes text not null default '',
  planned_minutes integer not null default 60 check (planned_minutes > 0),
  recorded_minutes integer not null default 0 check (recorded_minutes >= 0),
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed')),
  task_date date not null default current_date,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_preparation_tasks_user_date
  on public.preparation_tasks (user_id, task_date);

create table if not exists public.preparation_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  exam_slug text not null,
  subject_slug text,
  target_date date not null,
  target_type text not null default 'syllabus' check (
    target_type in ('syllabus', 'revision', 'pyq', 'exam_date', 'milestone')
  ),
  status text not null default 'active' check (status in ('active', 'completed')),
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  category text not null default 'system',
  title text not null,
  body text not null,
  action_url text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_unread
  on public.notifications (user_id, is_read, created_at desc);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.profiles (id),
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. Helper Functions & Automatic Triggers
-- ---------------------------------------------------------------------------

create or replace function public.has_role(target_user uuid, target_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = target_user and role_code = target_role
  );
$$;

create or replace function public.is_institute_admin(target_institute uuid, target_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.institute_members
    where institute_id = target_institute
      and user_id = target_user
      and member_role = 'institute_admin'
      and status = 'active'
  );
$$;

create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated
  before update on public.profiles
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_creator_profiles_updated on public.creator_profiles;
create trigger trg_creator_profiles_updated
  before update on public.creator_profiles
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_institutes_updated on public.institutes;
create trigger trg_institutes_updated
  before update on public.institutes
  for each row execute function public.handle_updated_at();

-- Automatically provision profile + default 'student' role on Supabase Auth signup
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', '')
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role_code)
  values (new.id, 'student')
  on conflict (user_id, role_code) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- 5. Row Level Security (RLS) Policies
-- ---------------------------------------------------------------------------

alter table public.roles enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.creator_profiles enable row level security;
alter table public.institutes enable row level security;
alter table public.institute_members enable row level security;
alter table public.faculty_profiles enable row level security;
alter table public.verification_requests enable row level security;
alter table public.languages enable row level security;
alter table public.exams enable row level security;
alter table public.subjects enable row level security;
alter table public.exam_subjects enable row level security;
alter table public.preparation_tasks enable row level security;
alter table public.preparation_targets enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- Reference taxonomy & roles: readable by anyone (anon + authenticated)
create policy "roles_read_all" on public.roles for select using (true);
create policy "languages_read_active" on public.languages for select using (is_active = true);
create policy "exams_read_active" on public.exams for select using (is_active = true);
create policy "subjects_read_active" on public.subjects for select using (is_active = true);
create policy "exam_subjects_read_all" on public.exam_subjects for select using (true);

-- Profiles: own read/update; public read only if not private
create policy "profiles_select_own_or_public" on public.profiles
  for select using (
    auth.uid() = id
    or privacy_level = 'public'
    or public.has_role(auth.uid(), 'platform_admin')
  );

create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id)
  with check (auth.uid() = id);

-- User roles: read own; self-service grant limited strictly to student / individual_creator
create policy "user_roles_select_own" on public.user_roles
  for select using (
    auth.uid() = user_id or public.has_role(auth.uid(), 'platform_admin')
  );

create policy "user_roles_self_activate_creator" on public.user_roles
  for insert with check (
    auth.uid() = user_id
    and role_code in ('student', 'individual_creator')
  );

-- Creator profiles: public discovery for active creators, owner-only writes
create policy "creator_profiles_select_all" on public.creator_profiles
  for select using (true);

create policy "creator_profiles_insert_own" on public.creator_profiles
  for insert with check (auth.uid() = user_id);

create policy "creator_profiles_update_own" on public.creator_profiles
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Institutes & members
create policy "institutes_select_verified_or_member" on public.institutes
  for select using (
    verification_status = 'verified'
    or created_by = auth.uid()
    or exists (
      select 1 from public.institute_members m
      where m.institute_id = id and m.user_id = auth.uid() and m.status = 'active'
    )
    or public.has_role(auth.uid(), 'platform_admin')
  );

create policy "institutes_insert_authenticated" on public.institutes
  for insert with check (auth.uid() = created_by);

create policy "institutes_update_admin" on public.institutes
  for update using (
    public.is_institute_admin(id, auth.uid())
    or public.has_role(auth.uid(), 'platform_admin')
  );

create policy "institute_members_select_authorized" on public.institute_members
  for select using (
    user_id = auth.uid()
    or public.is_institute_admin(institute_id, auth.uid())
    or public.has_role(auth.uid(), 'platform_admin')
    or (
      status = 'active'
      and member_role = 'institute_faculty'
      and exists (
        select 1 from public.institutes i
        where i.id = institute_id and i.verification_status = 'verified'
      )
    )
  );

create policy "institute_members_manage_by_admin" on public.institute_members
  for all using (
    public.is_institute_admin(institute_id, auth.uid())
    or public.has_role(auth.uid(), 'platform_admin')
  )
  with check (
    public.is_institute_admin(institute_id, auth.uid())
    or public.has_role(auth.uid(), 'platform_admin')
  );

create policy "faculty_profiles_select_all" on public.faculty_profiles
  for select using (true);

-- Verification requests: requester or platform_admin
create policy "verification_requests_select_own_or_admin" on public.verification_requests
  for select using (
    requester_user_id = auth.uid() or public.has_role(auth.uid(), 'platform_admin')
  );

create policy "verification_requests_insert_own" on public.verification_requests
  for insert with check (requester_user_id = auth.uid());

-- Preparation tasks: strict privacy enforcement (never exposed if creator is in private mode)
create policy "preparation_tasks_select_privacy" on public.preparation_tasks
  for select using (
    user_id = auth.uid()
    or (
      is_public = true
      and exists (
        select 1 from public.creator_profiles cp
        where cp.user_id = preparation_tasks.user_id
          and cp.preparation_mode = 'public'
      )
    )
  );

create policy "preparation_tasks_manage_own" on public.preparation_tasks
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Preparation targets: strict user ownership
create policy "preparation_targets_manage_own" on public.preparation_targets
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Notifications: strict user ownership
create policy "notifications_manage_own" on public.notifications
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Audit logs: platform_admin read only
create policy "audit_logs_admin_select" on public.audit_logs
  for select using (public.has_role(auth.uid(), 'platform_admin'));
