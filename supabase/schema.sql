-- ============================================================
-- RentFlow — Enterprise Multi-Property, Multi-User (RBAC),
-- Approval Gate, Audit Logs & Atomic RPC Schema
-- Applied via scripts/apply-schema.mjs (idempotent).
--
-- Rules:
-- - Multi-property + RBAC (owner / manager / caretaker) via property_members.
-- - Platform super-admins via platform_admins.
-- - Existing live client data migrates idempotently without data loss.
-- - Loans table removed completely.
-- - Engine math is source of truth; this schema stores data only.
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- profiles (owner/user settings) ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  owner_name text not null default '',
  phone text not null default '',
  language text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- platform_admins (super-admin registry) ----------
create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

-- ---------- properties (settings, screen 31) ----------
create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  address text not null default '',
  owner_name text not null default '',
  owner_phone text not null default '',
  electricity_rate numeric not null default 0,
  waste_fee numeric not null default 0,
  water_split_rule text not null default 'occupied_plus_one'
    check (water_split_rule in ('occupied_plus_one', 'occupied_only', 'fixed_per_room', 'none')),
  water_fixed_fee numeric not null default 0,
  extra_charges jsonb not null default '[]',
  payment_receipt_enabled boolean not null default true,
  mid_month_rule text not null default 'day_wise',
  approval_status text not null default 'pending'
    check (approval_status in ('pending', 'approved', 'rejected', 'suspended')),
  rejection_reason text,
  approved_at timestamptz,
  approved_by uuid references auth.users (id) on delete set null,
  plan_name text not null default 'free'
    check (plan_name in ('free', 'building', 'starter', 'pro', 'enterprise')),
  room_limit integer not null default 5,
  subscription_status text not null default 'trial'
    check (subscription_status in ('trial', 'active', 'expired', 'suspended')),
  subscription_ends_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists properties_owner_idx on public.properties (owner_id);

-- ---------- property_members (RBAC memberships) ----------
create table if not exists public.property_members (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'caretaker')),
  display_name text not null default '',
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  unique (property_id, user_id)
);
create index if not exists property_members_user_idx on public.property_members (user_id);

-- ---------- property_invites (team invitations) ----------
create table if not exists public.property_invites (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  email text not null,
  role text not null check (role in ('owner', 'manager', 'caretaker')),
  token text not null unique,
  invited_by uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '14 days')
);
create index if not exists property_invites_property_idx on public.property_invites (property_id);

-- ---------- rooms (screens 07, 30) ----------
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  number text not null,
  rent numeric not null default 0,
  status text not null default 'vacant' check (status in ('occupied', 'vacant')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (property_id, number)
);
create index if not exists rooms_property_idx on public.rooms (property_id, sort_order);

-- ---------- tenants (screens 09-16) ----------
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  phone text not null default '',
  room_id uuid references public.rooms (id) on delete set null,
  status text not null default 'active' check (status in ('active', 'archived')),
  move_in_date date,
  move_out_date date,
  move_out_resolution text check (move_out_resolution in ('refund', 'hold', 'adjust')),
  move_out_note text,
  deposit_amount numeric not null default 0,
  nid_number text not null default '',
  emergency_contact text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists tenants_property_idx on public.tenants (property_id, status);

-- ---------- tenant events (screen 16 history) ----------
create table if not exists public.tenant_events (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  tenant_id uuid not null references public.tenants (id) on delete cascade,
  date date not null,
  label text not null,
  detail text not null default '',
  amount numeric,
  created_at timestamptz not null default now()
);
create index if not exists tenant_events_tenant_idx on public.tenant_events (tenant_id, date);

-- ---------- meter readings (screen 03) ----------
create table if not exists public.meter_readings (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  month text not null,
  room_id uuid references public.rooms (id) on delete cascade,
  utility text not null check (utility in ('electricity', 'water')),
  previous numeric not null default 0,
  current numeric not null default 0,
  is_reset boolean not null default false,
  recorded_at timestamptz not null default now()
);
-- one reading per room/utility/month; building water uses room_id = null
create unique index if not exists meter_readings_unique
  on public.meter_readings (property_id, month, utility, coalesce(room_id::text, 'building'));
create index if not exists meter_readings_month_idx on public.meter_readings (property_id, month);

-- ---------- bills (monthly papers, screens 17/04/21/22) ----------
create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  month text not null,
  room_id uuid not null references public.rooms (id) on delete cascade,
  tenant_id uuid not null references public.tenants (id) on delete restrict,
  lines jsonb not null default '[]',
  utilities_total numeric not null default 0,
  total numeric not null default 0,
  paper_ref text not null unique,
  status text not null default 'due' check (status in ('due', 'partial', 'paid')),
  paid_amount numeric not null default 0,
  created_at timestamptz not null default now(),
  unique (property_id, month, room_id)
);
create index if not exists bills_month_idx on public.bills (property_id, month);

-- ---------- ledger entries (payments; screen 19/20/22) ----------
create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  bill_id uuid not null references public.bills (id) on delete cascade,
  tenant_id uuid not null references public.tenants (id) on delete restrict,
  month text not null,
  amount numeric not null,
  paid_at date not null,
  method text,
  note text,
  voided_at timestamptz,
  voided_by uuid references auth.users (id) on delete set null,
  void_reason text,
  created_at timestamptz not null default now()
);
create index if not exists ledger_month_idx on public.ledger_entries (property_id, month);
create index if not exists ledger_bill_idx on public.ledger_entries (bill_id);

-- ---------- adjustments (screen 18, in-place corrections) ----------
create table if not exists public.adjustments (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  month text not null,
  room_id uuid not null references public.rooms (id) on delete cascade,
  label text not null,
  amount numeric not null,
  -- unit count of a units adjustment; the bill line's `detail` carries it so
  -- the slip prints the unit figure the bill was priced at
  units numeric,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists adjustments_month_idx on public.adjustments (property_id, month);

-- ---------- finance entries (screens 26-28) ----------
create table if not exists public.finance_entries (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  category text not null default '',
  amount numeric not null,
  date date not null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists finance_date_idx on public.finance_entries (property_id, date);

-- ---------- audit_logs ----------
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references public.properties (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_property_idx on public.audit_logs (property_id, created_at desc);

-- ============================================================
-- Idempotent Migration Block (for existing live databases)
-- ============================================================
do $$
declare
  v_approval_newly_added boolean := false;
begin
  -- Drop legacy loans table if present
  drop table if exists public.loans cascade;

  -- Restrict tenant FKs on financial history
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.bills'::regclass and conname = 'bills_tenant_id_fkey' and confdeltype = 'c'
  ) then
    alter table public.bills drop constraint bills_tenant_id_fkey;
    alter table public.bills
      add constraint bills_tenant_id_fkey foreign key (tenant_id) references public.tenants (id) on delete restrict;
  end if;

  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.ledger_entries'::regclass and conname = 'ledger_entries_tenant_id_fkey' and confdeltype = 'c'
  ) then
    alter table public.ledger_entries drop constraint ledger_entries_tenant_id_fkey;
    alter table public.ledger_entries
      add constraint ledger_entries_tenant_id_fkey foreign key (tenant_id) references public.tenants (id) on delete restrict;
  end if;

  -- adjustments.units
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'adjustments' and column_name = 'units'
  ) then
    alter table public.adjustments add column units numeric;
  end if;

  -- Fix preset defaults on properties
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties'
      and column_name = 'electricity_rate' and column_default like '%7.5%'
  ) then
    alter table public.properties alter column electricity_rate set default 0;
    alter table public.properties alter column waste_fee set default 0;
  end if;

  -- profiles new columns
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'email'
  ) then
    alter table public.profiles add column email text not null default '';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'updated_at'
  ) then
    alter table public.profiles add column updated_at timestamptz not null default now();
  end if;
  update public.profiles p
  set email = coalesce(u.email, p.email)
  from auth.users u
  where u.id = p.id
    and (p.email = '' or p.email is null);

  -- properties water_split_rule check update & new columns
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.properties'::regclass and conname = 'properties_water_split_rule_check'
  ) then
    alter table public.properties drop constraint properties_water_split_rule_check;
  end if;
  alter table public.properties
    add constraint properties_water_split_rule_check
    check (water_split_rule in ('occupied_plus_one', 'occupied_only', 'fixed_per_room', 'none'));

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = 'water_fixed_fee'
  ) then
    alter table public.properties add column water_fixed_fee numeric not null default 0;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = 'extra_charges'
  ) then
    alter table public.properties add column extra_charges jsonb not null default '[]';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = 'payment_receipt_enabled'
  ) then
    alter table public.properties add column payment_receipt_enabled boolean not null default true;
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = 'approval_status'
  ) then
    alter table public.properties
      add column approval_status text not null default 'pending'
      check (approval_status in ('pending', 'approved', 'rejected', 'suspended'));
    v_approval_newly_added := true;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = 'rejection_reason'
  ) then
    alter table public.properties add column rejection_reason text;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = 'approved_at'
  ) then
    alter table public.properties add column approved_at timestamptz;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = 'approved_by'
  ) then
    alter table public.properties add column approved_by uuid references auth.users (id) on delete set null;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = 'plan_name'
  ) then
    alter table public.properties
      add column plan_name text not null default 'free'
      check (plan_name in ('free', 'building', 'starter', 'pro', 'enterprise'));
  end if;

  -- Idempotent default & constraint upgrades (Brief 33)
  alter table public.profiles alter column language set default 'en';

  alter table public.properties drop constraint if exists properties_plan_name_check;
  alter table public.properties
    add constraint properties_plan_name_check
    check (plan_name in ('free', 'building', 'starter', 'pro', 'enterprise'));

  alter table public.property_invites drop constraint if exists property_invites_role_check;
  alter table public.property_invites
    add constraint property_invites_role_check
    check (role in ('owner', 'manager', 'caretaker'));
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = 'room_limit'
  ) then
    alter table public.properties add column room_limit integer not null default 5;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = 'subscription_status'
  ) then
    alter table public.properties
      add column subscription_status text not null default 'trial'
      check (subscription_status in ('trial', 'active', 'expired', 'suspended'));
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'properties' and column_name = 'subscription_ends_at'
  ) then
    alter table public.properties add column subscription_ends_at timestamptz;
  end if;

  -- Seamless migration for existing live properties ONLY when approval_status was newly added
  if v_approval_newly_added then
    update public.properties
      set approval_status = 'approved',
          plan_name = 'enterprise',
          room_limit = 100,
          subscription_status = 'active',
          approved_at = coalesce(approved_at, now());

    insert into public.property_members (property_id, user_id, role, status)
    select id, owner_id, 'owner', 'active'
    from public.properties
    on conflict (property_id, user_id) do nothing;
  end if;

  -- tenants new columns
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants' and column_name = 'deposit_amount'
  ) then
    alter table public.tenants add column deposit_amount numeric not null default 0;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants' and column_name = 'nid_number'
  ) then
    alter table public.tenants add column nid_number text not null default '';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'tenants' and column_name = 'emergency_contact'
  ) then
    alter table public.tenants add column emergency_contact text not null default '';
  end if;

  -- meter_readings new column
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'meter_readings' and column_name = 'is_reset'
  ) then
    alter table public.meter_readings add column is_reset boolean not null default false;
  end if;

  -- ledger_entries void columns
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'ledger_entries' and column_name = 'voided_at'
  ) then
    alter table public.ledger_entries add column voided_at timestamptz;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'ledger_entries' and column_name = 'voided_by'
  ) then
    alter table public.ledger_entries add column voided_by uuid references auth.users (id) on delete set null;
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'ledger_entries' and column_name = 'void_reason'
  ) then
    alter table public.ledger_entries add column void_reason text;
  end if;

  -- property_members.display_name + owner name sync for existing properties
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'property_members' and column_name = 'display_name'
  ) then
    alter table public.property_members add column display_name text not null default '';
    update public.property_members pm
      set display_name = coalesce(nullif(pr.owner_name, ''), pf.owner_name, '')
      from public.properties pr
      left join public.profiles pf on pf.id = pr.owner_id
      where pm.property_id = pr.id and pm.role = 'owner' and pm.display_name = '';
    update public.profiles pf
      set owner_name = pr.owner_name
      from public.properties pr
      where pr.owner_id = pf.id
        and pr.owner_name <> ''
        and (pf.owner_name = '' or pf.owner_name = 'রফিকুল ইসলাম');
  end if;
end $$;

-- ============================================================
-- Security Helpers (SECURITY DEFINER, search_path = public)
-- ============================================================
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins
    where user_id = auth.uid()
  );
$$;

create or replace function public.is_property_member(pid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.property_members
    where property_id = pid
      and user_id = auth.uid()
      and status = 'active'
  ) or exists (
    select 1 from public.properties
    where id = pid
      and owner_id = auth.uid()
  );
$$;

create or replace function public.has_property_role(pid uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.property_members
    where property_id = pid
      and user_id = auth.uid()
      and status = 'active'
      and role = any(allowed_roles)
  ) or (
    'owner' = any(allowed_roles)
    and exists (
      select 1 from public.properties
      where id = pid
        and owner_id = auth.uid()
    )
  );
$$;

create or replace function public.is_property_approved(pid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.properties
    where id = pid
      and approval_status = 'approved'
      and subscription_status in ('trial', 'active')
      and (subscription_ends_at is null or subscription_ends_at > now())
  );
$$;

-- ============================================================
-- Triggers
-- ============================================================
create or replace function public.fn_enforce_property_insert_defaults()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_platform_admin() then
    new.approval_status := 'pending';
    new.rejection_reason := null;
    new.approved_at := null;
    new.approved_by := null;
    new.plan_name := 'free';
    new.room_limit := 5;
    new.subscription_status := 'trial';
    new.subscription_ends_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_property_insert_defaults on public.properties;
create trigger trg_enforce_property_insert_defaults
  before insert on public.properties
  for each row execute function public.fn_enforce_property_insert_defaults();

create or replace function public.fn_property_auto_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(new.owner_name, ''),
    (select owner_name from public.profiles where id = new.owner_id),
    ''
  );
  insert into public.property_members (property_id, user_id, role, display_name, status)
  values (new.id, new.owner_id, 'owner', v_name, 'active')
  on conflict (property_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_property_auto_owner on public.properties;
create trigger trg_property_auto_owner
  after insert on public.properties
  for each row execute function public.fn_property_auto_owner();

create or replace function public.fn_protect_property_admin_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_platform_admin() then
    new.approval_status := old.approval_status;
    new.rejection_reason := old.rejection_reason;
    new.approved_at := old.approved_at;
    new.approved_by := old.approved_by;
    new.plan_name := old.plan_name;
    new.room_limit := old.room_limit;
    new.subscription_status := old.subscription_status;
    new.subscription_ends_at := old.subscription_ends_at;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_property_admin_fields on public.properties;
create trigger trg_protect_property_admin_fields
  before update on public.properties
  for each row execute function public.fn_protect_property_admin_fields();

create or replace function public.fn_enforce_room_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer;
  v_count integer;
begin
  select room_limit into v_limit
  from public.properties
  where id = new.property_id;

  select count(*)::integer into v_count
  from public.rooms
  where property_id = new.property_id;

  if v_limit is not null and v_count >= v_limit then
    raise exception 'ROOM_LIMIT_REACHED';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_room_limit on public.rooms;
create trigger trg_enforce_room_limit
  before insert on public.rooms
  for each row execute function public.fn_enforce_room_limit();

-- ============================================================
-- Atomic RPCs
-- ============================================================
create or replace function public.rpc_record_payment(
  p_property_id uuid,
  p_bill_id uuid,
  p_amount numeric,
  p_paid_at date,
  p_method text default null,
  p_note text default null
)
returns public.ledger_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bill public.bills;
  v_entry public.ledger_entries;
  v_paid numeric;
  v_status text;
begin
  if not public.has_property_role(p_property_id, array['owner', 'manager']) then
    raise exception 'FORBIDDEN';
  end if;
  if not public.is_property_approved(p_property_id) then
    raise exception 'PROPERTY_NOT_APPROVED';
  end if;

  select * into v_bill
  from public.bills
  where id = p_bill_id and property_id = p_property_id
  for update;

  if not found then
    raise exception 'BILL_NOT_FOUND';
  end if;

  insert into public.ledger_entries (
    property_id, owner_id, bill_id, tenant_id, month, amount, paid_at, method, note
  ) values (
    p_property_id, v_bill.owner_id, v_bill.id, v_bill.tenant_id, v_bill.month,
    p_amount, p_paid_at, p_method, p_note
  )
  returning * into v_entry;

  select coalesce(sum(amount), 0) into v_paid
  from public.ledger_entries
  where bill_id = v_bill.id
    and property_id = p_property_id
    and voided_at is null;

  v_status := case
    when v_paid >= v_bill.total then 'paid'
    when v_paid > 0 then 'partial'
    else 'due'
  end;

  update public.bills
  set paid_amount = v_paid, status = v_status
  where id = v_bill.id;

  insert into public.audit_logs (property_id, actor_id, action, entity_type, entity_id, detail)
  values (
    p_property_id,
    auth.uid(),
    'payment.record',
    'ledger_entry',
    v_entry.id::text,
    jsonb_build_object('bill_id', v_bill.id, 'amount', p_amount, 'paid_at', p_paid_at)
  );

  return v_entry;
end;
$$;

create or replace function public.rpc_void_payment(
  p_property_id uuid,
  p_ledger_id uuid,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.ledger_entries;
  v_bill public.bills;
  v_paid numeric;
  v_status text;
begin
  if not public.has_property_role(p_property_id, array['owner', 'manager']) then
    raise exception 'FORBIDDEN';
  end if;
  if not public.is_property_approved(p_property_id) then
    raise exception 'PROPERTY_NOT_APPROVED';
  end if;

  select * into v_entry
  from public.ledger_entries
  where id = p_ledger_id and property_id = p_property_id
  for update;

  if not found then
    raise exception 'LEDGER_NOT_FOUND';
  end if;

  if v_entry.voided_at is null then
    update public.ledger_entries
    set voided_at = now(), voided_by = auth.uid(), void_reason = p_reason
    where id = p_ledger_id;
  end if;

  select * into v_bill
  from public.bills
  where id = v_entry.bill_id and property_id = p_property_id
  for update;

  if found then
    select coalesce(sum(amount), 0) into v_paid
    from public.ledger_entries
    where bill_id = v_bill.id
      and property_id = p_property_id
      and voided_at is null;

    v_status := case
      when v_paid >= v_bill.total then 'paid'
      when v_paid > 0 then 'partial'
      else 'due'
    end;

    update public.bills
    set paid_amount = v_paid, status = v_status
    where id = v_bill.id;
  end if;

  insert into public.audit_logs (property_id, actor_id, action, entity_type, entity_id, detail)
  values (
    p_property_id,
    auth.uid(),
    'payment.void',
    'ledger_entry',
    p_ledger_id::text,
    jsonb_build_object('reason', p_reason, 'amount', v_entry.amount)
  );
end;
$$;

create or replace function public.rpc_unlock_month_bills(
  p_property_id uuid,
  p_month text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_has_payments boolean;
  v_deleted integer;
begin
  if not public.has_property_role(p_property_id, array['owner']) then
    raise exception 'FORBIDDEN';
  end if;
  if not public.is_property_approved(p_property_id) then
    raise exception 'PROPERTY_NOT_APPROVED';
  end if;

  select exists (
    select 1
    from public.bills b
    where b.property_id = p_property_id
      and b.month = p_month
      and (
        b.paid_amount > 0
        or exists (
          select 1 from public.ledger_entries le
          where le.bill_id = b.id and le.voided_at is null
        )
      )
  ) into v_has_payments;

  if v_has_payments then
    raise exception 'MONTH_HAS_PAYMENTS';
  end if;

  delete from public.bills
  where property_id = p_property_id and month = p_month;
  get diagnostics v_deleted = row_count;

  insert into public.audit_logs (property_id, actor_id, action, entity_type, entity_id, detail)
  values (
    p_property_id,
    auth.uid(),
    'bills.unlock',
    'bill',
    p_month,
    jsonb_build_object('deleted', v_deleted)
  );
end;
$$;

create or replace function public.rpc_delete_vacant_room(
  p_property_id uuid,
  p_room_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.has_property_role(p_property_id, array['owner']) then
    raise exception 'FORBIDDEN';
  end if;
  if not public.is_property_approved(p_property_id) then
    raise exception 'PROPERTY_NOT_APPROVED';
  end if;

  if not exists (
    select 1 from public.rooms where id = p_room_id and property_id = p_property_id
  ) then
    raise exception 'ROOM_NOT_FOUND';
  end if;

  if exists (
    select 1 from public.tenants
    where property_id = p_property_id and room_id = p_room_id and status = 'active'
  ) then
    raise exception 'ROOM_OCCUPIED';
  end if;

  if exists (
    select 1 from public.bills where property_id = p_property_id and room_id = p_room_id
  ) or exists (
    select 1 from public.adjustments where property_id = p_property_id and room_id = p_room_id
  ) then
    raise exception 'ROOM_HAS_HISTORY';
  end if;

  delete from public.rooms where id = p_room_id and property_id = p_property_id;

  insert into public.audit_logs (property_id, actor_id, action, entity_type, entity_id, detail)
  values (p_property_id, auth.uid(), 'room.delete', 'room', p_room_id::text, '{}'::jsonb);
end;
$$;

create or replace function public.rpc_accept_property_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.property_invites;
  v_user_email text;
begin
  if auth.uid() is null then
    raise exception 'FORBIDDEN';
  end if;

  select email into v_user_email from auth.users where id = auth.uid();

  select * into v_invite
  from public.property_invites
  where token = p_token
  for update;

  if not found then
    raise exception 'INVITE_NOT_FOUND';
  end if;
  if v_invite.status <> 'pending' then
    raise exception 'INVITE_NOT_PENDING';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'INVITE_EXPIRED';
  end if;
  if lower(coalesce(v_user_email, '')) <> lower(v_invite.email) then
    raise exception 'EMAIL_MISMATCH';
  end if;

  insert into public.property_members (property_id, user_id, role, status)
  values (v_invite.property_id, auth.uid(), v_invite.role, 'active')
  on conflict (property_id, user_id) do update
    set role = excluded.role, status = 'active';

  update public.property_invites
  set status = 'accepted'
  where id = v_invite.id;

  insert into public.audit_logs (property_id, actor_id, action, entity_type, entity_id, detail)
  values (
    v_invite.property_id,
    auth.uid(),
    'member.invite_accept',
    'property_invite',
    v_invite.id::text,
    jsonb_build_object('role', v_invite.role)
  );

  return v_invite.property_id;
end;
$$;

create or replace function public.rpc_admin_review_property(
  p_property_id uuid,
  p_approval_status text,
  p_plan_name text,
  p_room_limit integer,
  p_subscription_status text,
  p_subscription_ends_at timestamptz default null,
  p_rejection_reason text default null
)
returns public.properties
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prop public.properties;
begin
  if not public.is_platform_admin() then
    raise exception 'FORBIDDEN';
  end if;

  update public.properties
  set approval_status = p_approval_status,
      plan_name = p_plan_name,
      room_limit = p_room_limit,
      subscription_status = p_subscription_status,
      subscription_ends_at = p_subscription_ends_at,
      rejection_reason = p_rejection_reason,
      approved_at = case when p_approval_status = 'approved' then coalesce(approved_at, now()) else approved_at end,
      approved_by = case when p_approval_status = 'approved' then auth.uid() else approved_by end
  where id = p_property_id
  returning * into v_prop;

  if not found then
    raise exception 'PROPERTY_NOT_FOUND';
  end if;

  insert into public.audit_logs (property_id, actor_id, action, entity_type, entity_id, detail)
  values (
    p_property_id,
    auth.uid(),
    'admin.review_property',
    'property',
    p_property_id::text,
    jsonb_build_object(
      'approval_status', p_approval_status,
      'plan_name', p_plan_name,
      'room_limit', p_room_limit,
      'subscription_status', p_subscription_status
    )
  );

  return v_prop;
end;
$$;

create or replace function public.rpc_update_member(
  p_property_id uuid,
  p_member_id uuid,
  p_name text default null,
  p_role text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member public.property_members;
  v_prop public.properties;
  v_is_owner boolean;
  v_next_role text;
  v_next_name text;
  v_other_owner_id uuid;
begin
  if auth.uid() is null then
    raise exception 'FORBIDDEN';
  end if;

  select * into v_member
  from public.property_members
  where id = p_member_id and property_id = p_property_id
  for update;

  if not found then
    raise exception 'MEMBER_NOT_FOUND';
  end if;

  select * into v_prop
  from public.properties
  where id = p_property_id
  for update;

  v_is_owner := public.has_property_role(p_property_id, array['owner']) or public.is_platform_admin();
  if not v_is_owner and v_member.user_id <> auth.uid() then
    raise exception 'FORBIDDEN';
  end if;

  v_next_role := coalesce(nullif(trim(coalesce(p_role, '')), ''), v_member.role);
  if v_next_role not in ('owner', 'manager', 'caretaker') then
    raise exception 'INVALID_ROLE';
  end if;

  if v_next_role <> v_member.role and not v_is_owner then
    raise exception 'FORBIDDEN';
  end if;

  if v_member.role = 'owner' and v_next_role <> 'owner' then
    select user_id into v_other_owner_id
    from public.property_members
    where property_id = p_property_id
      and role = 'owner'
      and status = 'active'
      and id <> p_member_id
    limit 1;

    if v_other_owner_id is null then
      raise exception 'LAST_OWNER_REQUIRED';
    end if;

    if v_prop.owner_id = v_member.user_id then
      update public.properties
      set owner_id = v_other_owner_id
      where id = p_property_id;
    end if;
  end if;

  v_next_name := case
    when p_name is not null then trim(p_name)
    else v_member.display_name
  end;

  update public.property_members
  set display_name = v_next_name,
      role = v_next_role
  where id = p_member_id;

  if v_next_name <> '' then
    update public.profiles
    set owner_name = v_next_name,
        updated_at = now()
    where id = v_member.user_id;

    if v_next_role = 'owner' and (v_prop.owner_id = v_member.user_id or v_member.role = 'owner') then
      update public.properties
      set owner_name = v_next_name
      where id = p_property_id;
    end if;
  end if;

  insert into public.audit_logs (property_id, actor_id, action, entity_type, entity_id, detail)
  values (
    p_property_id,
    auth.uid(),
    'member.update',
    'property_member',
    p_member_id::text,
    jsonb_build_object('role', v_next_role, 'name', v_next_name)
  );
end;
$$;

-- ============================================================
-- Super Admin Users, Memberships & Property RPCs (Brief 33)
-- ============================================================
create or replace function public.rpc_admin_list_users()
returns table (
  id uuid,
  email text,
  owner_name text,
  phone text,
  language text,
  created_at timestamptz,
  is_admin boolean,
  property_count integer,
  memberships jsonb
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'FORBIDDEN';
  end if;

  return query
  select
    p.id,
    p.email,
    p.owner_name,
    p.phone,
    p.language,
    p.created_at,
    exists (
      select 1 from public.platform_admins pa where pa.user_id = p.id
    ) as is_admin,
    (
      select count(distinct pr.id)::integer
      from public.properties pr
      left join public.property_members pm
        on pm.property_id = pr.id and pm.user_id = p.id and pm.status = 'active'
      where pr.owner_id = p.id or pm.id is not null
    ) as property_count,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'member_id', pm.id,
            'property_id', pm.property_id,
            'property_name', pr.name,
            'role', pm.role,
            'status', pm.status
          )
          order by pr.created_at asc, pm.created_at asc
        )
        from public.property_members pm
        join public.properties pr on pr.id = pm.property_id
        where pm.user_id = p.id
      ),
      '[]'::jsonb
    ) as memberships
  from public.profiles p
  order by p.created_at desc;
end;
$$;

create or replace function public.rpc_admin_update_user(
  p_user_id uuid,
  p_owner_name text,
  p_phone text,
  p_language text,
  p_is_admin boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_other_admins integer;
  v_lang text;
begin
  if not public.is_platform_admin() then
    raise exception 'FORBIDDEN';
  end if;

  select * into v_profile
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;

  v_lang := coalesce(nullif(trim(coalesce(p_language, '')), ''), v_profile.language);
  if v_lang not in ('bn', 'en') then
    raise exception 'INVALID_LANGUAGE';
  end if;

  if not p_is_admin and exists (
    select 1 from public.platform_admins where user_id = p_user_id
  ) then
    select count(*)::integer into v_other_admins
    from public.platform_admins
    where user_id <> p_user_id;

    if v_other_admins = 0 then
      raise exception 'LAST_ADMIN_REQUIRED';
    end if;
  end if;

  update public.profiles
  set owner_name = coalesce(trim(p_owner_name), owner_name),
      phone = coalesce(trim(p_phone), phone),
      language = v_lang,
      updated_at = now()
  where id = p_user_id;

  if p_is_admin then
    insert into public.platform_admins (user_id, email)
    values (p_user_id, v_profile.email)
    on conflict (user_id) do update
      set email = excluded.email;
  else
    delete from public.platform_admins where user_id = p_user_id;
  end if;

  insert into public.audit_logs (property_id, actor_id, action, entity_type, entity_id, detail)
  values (
    null,
    auth.uid(),
    'admin.update_user',
    'profile',
    p_user_id::text,
    jsonb_build_object(
      'owner_name', coalesce(trim(p_owner_name), v_profile.owner_name),
      'phone', coalesce(trim(p_phone), v_profile.phone),
      'language', v_lang,
      'is_admin', p_is_admin
    )
  );
end;
$$;

create or replace function public.rpc_admin_manage_membership(
  p_user_id uuid,
  p_property_id uuid,
  p_role text,
  p_status text,
  p_remove boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prop public.properties;
  v_profile public.profiles;
  v_member public.property_members;
  v_other_owner_id uuid;
  v_other_owner_name text;
begin
  if not public.is_platform_admin() then
    raise exception 'FORBIDDEN';
  end if;

  if p_role not in ('owner', 'manager', 'caretaker') then
    raise exception 'INVALID_ROLE';
  end if;

  if p_status not in ('active', 'disabled') then
    raise exception 'INVALID_STATUS';
  end if;

  select * into v_prop
  from public.properties
  where id = p_property_id
  for update;

  if not found then
    raise exception 'PROPERTY_NOT_FOUND';
  end if;

  select * into v_profile
  from public.profiles
  where id = p_user_id;

  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;

  select * into v_member
  from public.property_members
  where property_id = p_property_id and user_id = p_user_id
  for update;

  if (found and v_member.role = 'owner' and v_member.status = 'active')
     or v_prop.owner_id = p_user_id then
    if p_remove or p_role <> 'owner' or p_status <> 'active' then
      select pm.user_id, coalesce(nullif(pm.display_name, ''), pr.owner_name, '')
      into v_other_owner_id, v_other_owner_name
      from public.property_members pm
      left join public.profiles pr on pr.id = pm.user_id
      where pm.property_id = p_property_id
        and pm.role = 'owner'
        and pm.status = 'active'
        and pm.user_id <> p_user_id
      order by pm.created_at asc
      limit 1;

      if v_other_owner_id is null then
        raise exception 'LAST_OWNER_REQUIRED';
      end if;

      if v_prop.owner_id = p_user_id then
        update public.properties
        set owner_id = v_other_owner_id,
            owner_name = case when v_other_owner_name <> '' then v_other_owner_name else owner_name end
        where id = p_property_id;
      end if;
    end if;
  end if;

  if p_remove then
    delete from public.property_members
    where property_id = p_property_id and user_id = p_user_id;
  else
    insert into public.property_members (property_id, user_id, role, display_name, status)
    values (p_property_id, p_user_id, p_role, coalesce(v_profile.owner_name, ''), p_status)
    on conflict (property_id, user_id) do update
      set role = excluded.role,
          status = excluded.status;
  end if;

  insert into public.audit_logs (property_id, actor_id, action, entity_type, entity_id, detail)
  values (
    p_property_id,
    auth.uid(),
    'admin.manage_membership',
    'property_member',
    p_user_id::text,
    jsonb_build_object(
      'user_id', p_user_id,
      'property_id', p_property_id,
      'role', p_role,
      'status', p_status,
      'remove', p_remove
    )
  );
end;
$$;

create or replace function public.rpc_admin_create_property(
  p_owner_id uuid,
  p_name text,
  p_address text,
  p_owner_phone text,
  p_plan_name text,
  p_room_limit integer,
  p_approval_status text,
  p_subscription_status text,
  p_subscription_ends_at timestamptz default null
)
returns public.properties
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_prop public.properties;
begin
  if not public.is_platform_admin() then
    raise exception 'FORBIDDEN';
  end if;

  select * into v_profile
  from public.profiles
  where id = p_owner_id;

  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;

  insert into public.properties (
    owner_id,
    name,
    address,
    owner_name,
    owner_phone,
    plan_name,
    room_limit,
    approval_status,
    approved_at,
    approved_by,
    subscription_status,
    subscription_ends_at
  ) values (
    p_owner_id,
    trim(p_name),
    coalesce(trim(p_address), ''),
    coalesce(nullif(trim(v_profile.owner_name), ''), ''),
    coalesce(nullif(trim(p_owner_phone), ''), v_profile.phone, ''),
    p_plan_name,
    p_room_limit,
    p_approval_status,
    case when p_approval_status = 'approved' then now() else null end,
    case when p_approval_status = 'approved' then auth.uid() else null end,
    p_subscription_status,
    p_subscription_ends_at
  )
  returning * into v_prop;

  insert into public.property_members (property_id, user_id, role, display_name, status)
  values (v_prop.id, p_owner_id, 'owner', coalesce(v_profile.owner_name, ''), 'active')
  on conflict (property_id, user_id) do update
    set role = 'owner', status = 'active';

  insert into public.audit_logs (property_id, actor_id, action, entity_type, entity_id, detail)
  values (
    v_prop.id,
    auth.uid(),
    'admin.create_property',
    'property',
    v_prop.id::text,
    jsonb_build_object(
      'owner_id', p_owner_id,
      'name', v_prop.name,
      'plan_name', p_plan_name,
      'room_limit', p_room_limit,
      'approval_status', p_approval_status,
      'subscription_status', p_subscription_status
    )
  );

  return v_prop;
end;
$$;

-- ============================================================
-- RLS — Role-based access on every table
-- ============================================================
alter table public.profiles enable row level security;
alter table public.platform_admins enable row level security;
alter table public.properties enable row level security;
alter table public.property_members enable row level security;
alter table public.property_invites enable row level security;
alter table public.rooms enable row level security;
alter table public.tenants enable row level security;
alter table public.tenant_events enable row level security;
alter table public.meter_readings enable row level security;
alter table public.bills enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.adjustments enable row level security;
alter table public.finance_entries enable row level security;
alter table public.audit_logs enable row level security;

-- profiles: self or platform admin
drop policy if exists "owner_full_profiles" on public.profiles;
drop policy if exists "profiles_self_or_admin" on public.profiles;
create policy "profiles_self_or_admin" on public.profiles
  for all
  using (id = (select auth.uid()) or public.is_platform_admin())
  with check (id = (select auth.uid()) or public.is_platform_admin());

-- platform_admins: self read or admin manage
drop policy if exists "platform_admins_access" on public.platform_admins;
create policy "platform_admins_access" on public.platform_admins
  for select
  using (user_id = (select auth.uid()) or public.is_platform_admin());

-- properties: member/admin select; self insert; owner/admin update; owner/admin delete
drop policy if exists "owner_full_properties" on public.properties;
drop policy if exists "properties_select" on public.properties;
drop policy if exists "properties_insert" on public.properties;
drop policy if exists "properties_update" on public.properties;
drop policy if exists "properties_delete" on public.properties;

create policy "properties_select" on public.properties
  for select
  using (public.is_property_member(id) or owner_id = (select auth.uid()) or public.is_platform_admin());

create policy "properties_insert" on public.properties
  for insert
  with check (owner_id = (select auth.uid()));

create policy "properties_update" on public.properties
  for update
  using (public.has_property_role(id, array['owner']) or public.is_platform_admin())
  with check (public.has_property_role(id, array['owner']) or public.is_platform_admin());

create policy "properties_delete" on public.properties
  for delete
  using (public.has_property_role(id, array['owner']) or public.is_platform_admin());

-- property_members
drop policy if exists "property_members_select" on public.property_members;
drop policy if exists "property_members_manage" on public.property_members;

create policy "property_members_select" on public.property_members
  for select
  using (public.is_property_member(property_id) or public.is_platform_admin());

create policy "property_members_manage" on public.property_members
  for all
  using (public.has_property_role(property_id, array['owner']) or public.is_platform_admin())
  with check (public.has_property_role(property_id, array['owner']) or public.is_platform_admin());

-- property_invites
drop policy if exists "property_invites_access" on public.property_invites;
create policy "property_invites_access" on public.property_invites
  for all
  using (public.has_property_role(property_id, array['owner']) or public.is_platform_admin())
  with check (public.has_property_role(property_id, array['owner']) or public.is_platform_admin());

-- rooms: members read; owner/manager write when approved
drop policy if exists "owner_full_rooms" on public.rooms;
drop policy if exists "rooms_select" on public.rooms;
drop policy if exists "rooms_write" on public.rooms;

create policy "rooms_select" on public.rooms
  for select
  using (public.is_property_member(property_id) or public.is_platform_admin());

create policy "rooms_write" on public.rooms
  for all
  using (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id))
  with check (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id));

-- tenants: members read; owner/manager write when approved
drop policy if exists "owner_full_tenants" on public.tenants;
drop policy if exists "tenants_select" on public.tenants;
drop policy if exists "tenants_write" on public.tenants;

create policy "tenants_select" on public.tenants
  for select
  using (public.is_property_member(property_id) or public.is_platform_admin());

create policy "tenants_write" on public.tenants
  for all
  using (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id))
  with check (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id));

-- tenant_events: members read; owner/manager write when approved
drop policy if exists "owner_full_tenant_events" on public.tenant_events;
drop policy if exists "tenant_events_select" on public.tenant_events;
drop policy if exists "tenant_events_write" on public.tenant_events;

create policy "tenant_events_select" on public.tenant_events
  for select
  using (public.is_property_member(property_id) or public.is_platform_admin());

create policy "tenant_events_write" on public.tenant_events
  for all
  using (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id))
  with check (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id));

-- meter_readings: members read; owner/manager/caretaker write when approved
drop policy if exists "owner_full_meter_readings" on public.meter_readings;
drop policy if exists "meter_readings_select" on public.meter_readings;
drop policy if exists "meter_readings_write" on public.meter_readings;

create policy "meter_readings_select" on public.meter_readings
  for select
  using (public.is_property_member(property_id) or public.is_platform_admin());

create policy "meter_readings_write" on public.meter_readings
  for all
  using (public.has_property_role(property_id, array['owner', 'manager', 'caretaker']) and public.is_property_approved(property_id))
  with check (public.has_property_role(property_id, array['owner', 'manager', 'caretaker']) and public.is_property_approved(property_id));

-- bills: members read; owner/manager write when approved
drop policy if exists "owner_full_bills" on public.bills;
drop policy if exists "bills_select" on public.bills;
drop policy if exists "bills_write" on public.bills;

create policy "bills_select" on public.bills
  for select
  using (public.is_property_member(property_id) or public.is_platform_admin());

create policy "bills_write" on public.bills
  for all
  using (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id))
  with check (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id));

-- ledger_entries: members read; owner/manager/caretaker insert when approved; owner/manager update
drop policy if exists "owner_full_ledger" on public.ledger_entries;
drop policy if exists "ledger_entries_select" on public.ledger_entries;
drop policy if exists "ledger_entries_insert" on public.ledger_entries;
drop policy if exists "ledger_entries_update" on public.ledger_entries;

create policy "ledger_entries_select" on public.ledger_entries
  for select
  using (public.is_property_member(property_id) or public.is_platform_admin());

create policy "ledger_entries_insert" on public.ledger_entries
  for insert
  with check (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id));

create policy "ledger_entries_update" on public.ledger_entries
  for update
  using (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id))
  with check (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id));

-- adjustments: members read; owner/manager write when approved
drop policy if exists "owner_full_adjustments" on public.adjustments;
drop policy if exists "adjustments_select" on public.adjustments;
drop policy if exists "adjustments_write" on public.adjustments;

create policy "adjustments_select" on public.adjustments
  for select
  using (public.is_property_member(property_id) or public.is_platform_admin());

create policy "adjustments_write" on public.adjustments
  for all
  using (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id))
  with check (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id));

-- finance_entries: owner/manager read & write when approved
drop policy if exists "owner_full_finance" on public.finance_entries;
drop policy if exists "finance_entries_select" on public.finance_entries;
drop policy if exists "finance_entries_write" on public.finance_entries;

create policy "finance_entries_select" on public.finance_entries
  for select
  using (public.has_property_role(property_id, array['owner', 'manager']) or public.is_platform_admin());

create policy "finance_entries_write" on public.finance_entries
  for all
  using (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id))
  with check (public.has_property_role(property_id, array['owner', 'manager']) and public.is_property_approved(property_id));

-- audit_logs: owner/manager/admin read; authenticated insert for own actions
drop policy if exists "audit_logs_select" on public.audit_logs;
drop policy if exists "audit_logs_insert" on public.audit_logs;

create policy "audit_logs_select" on public.audit_logs
  for select
  using (
    public.is_platform_admin()
    or (property_id is not null and public.has_property_role(property_id, array['owner', 'manager']))
  );

create policy "audit_logs_insert" on public.audit_logs
  for insert
  with check (
    auth.uid() is not null
    and (
      public.is_platform_admin()
      or (property_id is not null and public.is_property_member(property_id))
    )
  );
