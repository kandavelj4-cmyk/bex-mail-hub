-- BEX Mail Hub - Supabase PostgreSQL Schema
-- Run this in your Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)

create extension if not exists pgcrypto;

-- 1. Connected Gmail Accounts (Max 10 enforced by application)
create table if not exists public.connected_accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text,
  avatar_url text,
  access_token_enc text,
  refresh_token_enc text,
  token_expires_at timestamptz,
  history_id text,
  status text not null default 'connected' check (status in ('connected', 'disconnected')),
  last_synced_at timestamptz,
  last_sync_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Permanent Email Store (Kept even if account is disconnected or mail deleted in Gmail)
create table if not exists public.emails (
  id uuid primary key default gen_random_uuid(),
  account_email text not null,
  message_id text not null,
  thread_id text,
  from_name text,
  from_email text,
  to_email text,
  cc_email text,
  subject text,
  body_html text,
  body_text text,
  snippet text,
  date timestamptz not null default now(),
  type text not null check (type in ('inbox', 'sent')),
  has_attachment boolean not null default false,
  attachments_json jsonb not null default '[]'::jsonb,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  constraint emails_account_message_unique unique (account_email, message_id)
);

-- Performance indexes for fast filtering, pagination (50/page), and search
create index if not exists idx_emails_date_desc
  on public.emails (date desc);

create index if not exists idx_emails_account_date
  on public.emails (account_email, date desc);

create index if not exists idx_emails_type_date
  on public.emails (type, date desc);

create index if not exists idx_emails_is_read_date
  on public.emails (is_read, date desc);

create index if not exists idx_connected_accounts_status
  on public.connected_accounts (status, created_at asc);

-- Full-text search helper index
create index if not exists idx_emails_search_fts
  on public.emails
  using gin (
    to_tsvector(
      'english',
      coalesce(from_name, '') || ' ' ||
      coalesce(from_email, '') || ' ' ||
      coalesce(to_email, '') || ' ' ||
      coalesce(subject, '') || ' ' ||
      coalesce(body_text, '') || ' ' ||
      coalesce(snippet, '')
    )
  );

-- Auto-update updated_at trigger on connected_accounts
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_connected_accounts_updated_at on public.connected_accounts;
create trigger trg_connected_accounts_updated_at
  before update on public.connected_accounts
  for each row
  execute function public.set_updated_at();

-- Enable Row Level Security (only server-side service role accesses these tables)
alter table public.connected_accounts enable row level security;
alter table public.emails enable row level security;

-- Revoke direct public/anon access and explicitly grant service_role privileges
revoke all on public.connected_accounts from anon, authenticated;
revoke all on public.emails from anon, authenticated;

grant usage on schema public to service_role;
grant all on table public.connected_accounts to service_role;
grant all on table public.emails to service_role;
