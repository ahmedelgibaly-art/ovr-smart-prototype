-- =====================================================================
-- OVR Smart — PostgreSQL / Supabase schema (equivalent to server/server.mjs)
-- Tanta Cancer Center (TCC) — Quality Department
--
-- Design rules from the specification (sections 4, 7, 9, 17):
--   * Reporter identity is stored in a SEPARATE table (reporter_identity)
--     from report content; only the quality role may join them.
--   * system_admin manages accounts and can NEVER read report content.
--   * management sees aggregates only (views), never row-level content.
--   * Audit log is append-only: UPDATE/DELETE are revoked and blocked
--     by trigger; every entry is hash-chained.
--   * Outcome is derived from independent fields, never entered twice.
--   * A CAPA cannot close without an effectiveness check (trigger).
--
-- Supabase notes:
--   * auth.users holds credentials; public.profiles maps auth user -> role.
--   * Helper functions read the role/department from profiles via auth.uid().
--   * NEVER expose the service_role key to the browser.
--   * For plain PostgreSQL, replace auth.uid() with a session setting
--     (e.g. current_setting('app.user_id')::uuid) set by the API server.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.app_role as enum
  ('reporter', 'quality', 'supervisor', 'management', 'system_admin');

create type public.report_status as enum
  ('new', 'triage', 'investigation', 'capa', 'effectiveness_check',
   'awaiting_info', 'merged', 'out_of_scope', 'closed');

create type public.yes_no_unknown as enum ('yes', 'no', 'unknown');
create type public.danger_level   as enum ('yes', 'no', 'unsure');
create type public.reached_state  as enum ('yes', 'no', 'unknown', 'not_applicable');
create type public.harm_severity  as enum
  ('none', 'mild', 'moderate', 'severe', 'death', 'unknown');
create type public.derived_outcome as enum
  ('unsafe_condition', 'near_miss', 'no_harm_event', 'harm_event', 'unknown');
create type public.capa_status as enum ('open', 'in_progress', 'done', 'closed');

-- ---------------------------------------------------------------------
-- Profiles (role + department per authenticated user)
-- ---------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key,               -- = auth.users.id
  username     text not null unique check (username ~ '^[a-zA-Z0-9._-]{3,40}$'),
  display_name text not null,
  department   text not null default '',
  role         public.app_role not null,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);

-- Role helpers (security definer so RLS policies can read profiles)
create or replace function public.current_role()
returns public.app_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.current_department()
returns text
language sql stable security definer set search_path = public as $$
  select department from public.profiles where id = auth.uid() and active
$$;

-- ---------------------------------------------------------------------
-- Reports (content only — NO reporter identity columns here)
-- ---------------------------------------------------------------------
create table public.reports (
  id                    uuid primary key default gen_random_uuid(),
  ref                   text not null unique,  -- OVR-YYYY-NNNN, set by trigger/app
  status                public.report_status not null default 'new',

  immediate_danger      public.danger_level    not null,
  event_occurred        public.yes_no_unknown  not null,
  patient_related       public.yes_no_unknown  not null,
  category              text not null check (category in (
    'medication','patient_identification','falls','procedure_surgery',
    'blood_products','samples_labs','infection_control','devices_equipment',
    'catheters_tubes','oxygen_gases','communication_handover',
    'emergency_resuscitation','security_environment','complaints_rights',
    'unsure')),
  original_category     text not null,          -- preserved on reclassification
  subcategory           text not null default '',
  reached_patient       public.reached_state   not null default 'unknown',
  observed_harm         public.yes_no_unknown,
  harm_severity         public.harm_severity,
  outcome               public.derived_outcome not null default 'unknown',

  description           text not null check (length(description) between 1 and 4000),
  immediate_action      text not null default '',
  intercepted_by        text not null default '',  -- required for near miss
  department            text not null,
  location              text not null default '',
  event_time            timestamptz check (event_time <= now() + interval '5 minutes'),
  discovered_time       timestamptz,
  mrn                   text,                    -- narrow access via RLS + app
  suspected_sentinel    boolean not null default false,

  -- triage / review fields (quality fills these, never the reporter)
  priority              text check (priority in ('low','medium','high','urgent')),
  potential_severity    public.harm_severity,
  recurrence_likelihood text check (recurrence_likelihood in
    ('rare','unlikely','possible','likely','almost_certain')),
  sentinel_confirmed    boolean,
  quality_validation    text check (quality_validation in
    ('accepted','reclassified','awaiting_info','merged','out_of_scope')),
  assignee_id           uuid references public.profiles(id),
  contributing_factors  text[] not null default '{}',
  duplicate_of          text references public.reports(ref),

  closure_justification text,
  closed_by             uuid references public.profiles(id),
  closed_at             timestamptz,

  taxonomy_version       text not null default '1.0',
  form_version           text not null default '1.0',
  severity_scale_version text not null default '1.0',

  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  triaged_at  timestamptz,

  -- consistency rules (spec section 2)
  check (event_occurred <> 'no' or reached_patient = 'not_applicable'),
  check (patient_related <> 'no' or reached_patient = 'not_applicable'),
  check (observed_harm is distinct from 'yes'
         or (harm_severity is not null and harm_severity <> 'none')),
  check (outcome <> 'near_miss' or length(intercepted_by) > 0),
  check (status <> 'closed' or closed_at is not null)
);

create index reports_status_idx     on public.reports (status);
create index reports_department_idx on public.reports (department);
create index reports_category_idx   on public.reports (category);
create index reports_created_idx    on public.reports (created_at desc);

-- Derive outcome + reached_patient from independent fields (never typed twice)
create or replace function public.derive_outcome()
returns trigger language plpgsql as $$
begin
  if new.event_occurred = 'no' then
    new.reached_patient := 'not_applicable';
    new.outcome := 'unsafe_condition';
  elsif new.patient_related = 'no' then
    new.reached_patient := 'not_applicable';
    new.outcome := case new.observed_harm
      when 'yes' then 'harm_event'
      when 'no'  then 'no_harm_event'
      else 'unknown' end;
  elsif new.event_occurred = 'unknown' or new.reached_patient = 'unknown' then
    new.outcome := 'unknown';
  elsif new.reached_patient = 'no' then
    new.outcome := 'near_miss';
  elsif new.reached_patient = 'yes' then
    new.outcome := case new.observed_harm
      when 'yes' then 'harm_event'
      when 'no'  then 'no_harm_event'
      else 'unknown' end;
  end if;
  if new.observed_harm = 'no' then new.harm_severity := 'none'; end if;
  new.updated_at := now();
  return new;
end $$;

create trigger reports_derive_outcome
  before insert or update on public.reports
  for each row execute function public.derive_outcome();

-- ---------------------------------------------------------------------
-- Reporter identity vault — separated from content (spec 4.3)
-- Only quality (and the reporter themself) may read a row here.
-- ---------------------------------------------------------------------
create table public.reporter_identity (
  report_id   uuid primary key references public.reports(id),
  reporter_id uuid not null references public.profiles(id),
  created_at  timestamptz not null default now()
);
create index reporter_identity_reporter_idx
  on public.reporter_identity (reporter_id);

-- ---------------------------------------------------------------------
-- Investigation / RCA records
-- ---------------------------------------------------------------------
create table public.investigations (
  id          uuid primary key default gen_random_uuid(),
  report_id   uuid not null references public.reports(id),
  level       text not null check (level in ('initial','concise','full_rca')),
  findings    text not null check (length(findings) between 1 and 8000),
  root_causes text not null default '',
  created_by  uuid not null references public.profiles(id),
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- CAPA (spec 7.5): no closure without effectiveness check
-- ---------------------------------------------------------------------
create table public.capas (
  id                      uuid primary key default gen_random_uuid(),
  report_id               uuid not null references public.reports(id),
  action                  text not null check (length(action) between 1 and 2000),
  owner_id                uuid not null references public.profiles(id),
  due_date                date not null,
  effectiveness_indicator text not null,
  follow_up_days          int not null default 30 check (follow_up_days > 0),
  status                  public.capa_status not null default 'open',
  effectiveness_result    text check (effectiveness_result in ('effective','ineffective')),
  effectiveness_notes     text,
  effectiveness_by        uuid references public.profiles(id),
  effectiveness_at        timestamptz,
  created_by              uuid not null references public.profiles(id),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  check (effectiveness_result is null
         or (status in ('done','closed') and effectiveness_notes is not null))
);
create index capas_report_idx on public.capas (report_id);
create index capas_due_idx    on public.capas (due_date) where status <> 'closed';

-- Block closing a report while any CAPA lacks an effective check,
-- and require written justification when closing without any CAPA.
create or replace function public.guard_report_closure()
returns trigger language plpgsql as $$
begin
  if new.status = 'closed' and old.status <> 'closed' then
    if exists (select 1 from public.capas c
               where c.report_id = new.id
                 and (c.effectiveness_result is null
                      or c.effectiveness_result <> 'effective')) then
      raise exception 'cannot close: CAPA effectiveness check required (and must be effective)';
    end if;
    if not exists (select 1 from public.capas c where c.report_id = new.id)
       and coalesce(length(trim(new.closure_justification)), 0) = 0 then
      raise exception 'closing without CAPA requires a written justification';
    end if;
    new.closed_at := coalesce(new.closed_at, now());
    update public.capas set status = 'closed', updated_at = now()
     where report_id = new.id;
  end if;
  return new;
end $$;

create trigger reports_guard_closure
  before update on public.reports
  for each row execute function public.guard_report_closure();

-- ---------------------------------------------------------------------
-- Notifications (case number + type only — no clinical content)
-- ---------------------------------------------------------------------
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id),
  type       text not null,
  report_ref text not null,
  read       boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx
  on public.notifications (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- Audit log — append-only, hash-chained, metadata only (spec 9 & 17)
-- ---------------------------------------------------------------------
create table public.audit_log (
  seq        bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor_id   uuid,
  actor_role text not null default 'anonymous',
  action     text not null,
  target     text not null default '',   -- case ref / username, never content
  detail     text not null default '',
  prev_hash  text not null,
  hash       text not null
);

create or replace function public.audit_chain()
returns trigger language plpgsql as $$
declare last_hash text;
begin
  select hash into last_hash from public.audit_log order by seq desc limit 1;
  new.prev_hash := coalesce(last_hash, 'GENESIS');
  new.hash := encode(sha256(convert_to(
    new.prev_hash || '|' || new.at::text || '|' || coalesce(new.actor_id::text,'')
    || '|' || new.action || '|' || new.target || '|' || new.detail, 'UTF8')), 'hex');
  return new;
end $$;

create trigger audit_log_chain
  before insert on public.audit_log
  for each row execute function public.audit_chain();

create or replace function public.audit_immutable()
returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end $$;

create trigger audit_log_no_update before update on public.audit_log
  for each row execute function public.audit_immutable();
create trigger audit_log_no_delete before delete on public.audit_log
  for each row execute function public.audit_immutable();

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.profiles          enable row level security;
alter table public.reports           enable row level security;
alter table public.reporter_identity enable row level security;
alter table public.investigations    enable row level security;
alter table public.capas             enable row level security;
alter table public.notifications     enable row level security;
alter table public.audit_log         enable row level security;

-- profiles: self-read; system_admin manages accounts (no report access)
create policy profiles_self_read on public.profiles
  for select using (id = auth.uid() or public.current_role() = 'system_admin');
create policy profiles_admin_write on public.profiles
  for all using (public.current_role() = 'system_admin')
  with check (public.current_role() = 'system_admin');

-- reports: quality all; reporter own (via identity vault);
-- supervisor own department / assigned / own; management & admin: NONE.
create policy reports_select on public.reports
  for select using (
    public.current_role() = 'quality'
    or exists (select 1 from public.reporter_identity ri
               where ri.report_id = reports.id and ri.reporter_id = auth.uid())
    or (public.current_role() = 'supervisor'
        and (department = public.current_department()
             or assignee_id = auth.uid()))
  );

create policy reports_insert on public.reports
  for insert with check (
    public.current_role() in ('reporter', 'quality', 'supervisor'));

-- updates: quality (triage/closure), assignee (investigation scope),
-- reporter may only add info via app-level notes, not edit content fields.
create policy reports_update on public.reports
  for update using (
    public.current_role() = 'quality' or assignee_id = auth.uid())
  with check (
    public.current_role() = 'quality' or assignee_id = auth.uid());

-- no hard deletes of reports, ever (merge/out-of-scope are statuses)
-- (no delete policy = delete denied for all non-owner roles)

-- reporter identity vault: quality + the reporter themself ONLY.
-- Supervisors, management and system_admin get nothing here.
create policy identity_select on public.reporter_identity
  for select using (
    public.current_role() = 'quality' or reporter_id = auth.uid());
create policy identity_insert on public.reporter_identity
  for insert with check (reporter_id = auth.uid()
    and public.current_role() in ('reporter', 'quality', 'supervisor'));

-- investigations: quality, assignee, or supervisor of the department
create policy investigations_select on public.investigations
  for select using (
    public.current_role() = 'quality'
    or exists (select 1 from public.reports r
               where r.id = investigations.report_id
                 and (r.assignee_id = auth.uid()
                      or (public.current_role() = 'supervisor'
                          and r.department = public.current_department()))));
create policy investigations_insert on public.investigations
  for insert with check (
    public.current_role() = 'quality'
    or exists (select 1 from public.reports r
               where r.id = investigations.report_id
                 and r.assignee_id = auth.uid()));

-- capas: quality full; owner sees/updates own; supervisor of dept reads
create policy capas_select on public.capas
  for select using (
    public.current_role() = 'quality' or owner_id = auth.uid()
    or exists (select 1 from public.reports r
               where r.id = capas.report_id
                 and public.current_role() = 'supervisor'
                 and r.department = public.current_department()));
create policy capas_insert on public.capas
  for insert with check (public.current_role() = 'quality');
create policy capas_update on public.capas
  for update using (public.current_role() = 'quality' or owner_id = auth.uid())
  with check (public.current_role() = 'quality' or owner_id = auth.uid());

-- notifications: own only
create policy notifications_own on public.notifications
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- audit: quality + system_admin read metadata; insert via app; no update/delete
create policy audit_select on public.audit_log
  for select using (public.current_role() in ('quality', 'system_admin'));
create policy audit_insert on public.audit_log
  for insert with check (auth.uid() is not null);
revoke update, delete on public.audit_log from anon, authenticated;

-- =====================================================================
-- Aggregate view for management (no identities, no MRN, no descriptions)
-- =====================================================================
create or replace view public.metrics_aggregate
with (security_invoker = false) as
select
  count(*)                                                        as total_reports,
  count(*) filter (where outcome = 'harm_event')                  as harm_events,
  count(*) filter (where outcome = 'harm_event'
                     and harm_severity in ('severe','death'))   as serious_harm_events,
  count(*) filter (where outcome = 'near_miss')                   as near_miss,
  count(*) filter (where outcome = 'unsafe_condition')            as unsafe_conditions,
  count(*) filter (where outcome = 'no_harm_event')               as no_harm_events,
  count(*) filter (where outcome = 'unknown')                     as unknown_outcome,
  count(*) filter (where category = 'unsure')                     as unclassified,
  (select count(*) from public.capas
    where status <> 'closed' and due_date < current_date)         as capas_overdue,
  (select count(*) from public.capas
    where status <> 'closed'
      and due_date < current_date - interval '30 days')           as capas_overdue_over_30d
from public.reports;

-- Grant the aggregate view to authenticated users; row-level tables stay
-- protected by RLS above (management/admin have no report policies).
grant select on public.metrics_aggregate to authenticated;
