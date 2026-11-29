-- A-wallet Family Cloud Sync Schema (Supabase / PostgreSQL)
-- Jalankan SQL ini di Supabase Dashboard -> SQL Editor

create extension if not exists "pgcrypto";

-- 1. Tabel Keluarga (Family Groups)
create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  family_code text unique not null,
  name text not null default 'Keluarga Saya',
  created_at timestamptz not null default now()
);

-- 2. Profil Pengguna (terhubung ke auth.users & families)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  family_id uuid references public.families(id) on delete set null,
  role text not null default 'owner' check (role in ('owner', 'member')),
  created_at timestamptz not null default now()
);

-- 3. Dompet Keluarga
create table if not exists public.wallets (
  id text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  type text not null,
  initial_balance bigint not null default 0,
  color text not null default '#047857',
  created_at timestamptz not null default now()
);

-- 4. Kategori & Anggaran
create table if not exists public.categories (
  id text not null,
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  type text not null check (type in ('expense', 'income')),
  icon text not null default 'package',
  color text not null default '#047857',
  monthly_budget bigint,
  primary key (family_id, id)
);

-- 5. Transaksi (termasuk pencatat: recorded_by)
create table if not exists public.transactions (
  id text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  type text not null check (type in ('expense', 'income', 'transfer')),
  amount bigint not null,
  wallet_id text not null,
  to_wallet_id text,
  category_id text,
  note text not null default '',
  date text not null,
  created_at bigint not null,
  recorded_by text
);

-- 6. Cicilan / Hutang
create table if not exists public.installments (
  id text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  monthly_amount bigint not null,
  total_months int not null,
  paid_months int not null default 0,
  due_day int not null default 1,
  principal_amount bigint,
  last_paid_month text
);

-- Enable Row Level Security (RLS)
alter table public.families enable row level security;
alter table public.profiles enable row level security;
alter table public.wallets enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.installments enable row level security;

-- Helper function: ambil family_id user yang sedang login
create or replace function public.my_family_id()
returns uuid
language sql
stable
security definer
as $$
  select family_id from public.profiles where id = auth.uid();
$$;

-- RLS Policies
create policy "Users can view their family" on public.families
  for select using (id = public.my_family_id() or true);

create policy "Users can create family" on public.families
  for insert with check (auth.uid() is not null);

create policy "Users can read family profiles" on public.profiles
  for select using (id = auth.uid() or family_id = public.my_family_id());

create policy "Users can insert own profile" on public.profiles
  for insert with check (id = auth.uid());

create policy "Users can update own profile" on public.profiles
  for update using (id = auth.uid());

create policy "Family members manage wallets" on public.wallets
  for all using (family_id = public.my_family_id())
  with check (family_id = public.my_family_id());

create policy "Family members manage categories" on public.categories
  for all using (family_id = public.my_family_id())
  with check (family_id = public.my_family_id());

create policy "Family members manage transactions" on public.transactions
  for all using (family_id = public.my_family_id())
  with check (family_id = public.my_family_id());

create policy "Family members manage installments" on public.installments
  for all using (family_id = public.my_family_id())
  with check (family_id = public.my_family_id());

-- Enable Realtime untuk sinkronisasi langsung suami-istri
alter publication supabase_realtime add table public.wallets;
alter publication supabase_realtime add table public.categories;
alter publication supabase_realtime add table public.transactions;
alter publication supabase_realtime add table public.installments;
