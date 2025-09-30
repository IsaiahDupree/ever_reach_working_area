-- 01_schema.sql
-- Schema and base objects for AI-Enhanced Personal CRM
-- Idempotent where practical

-- Extensions
create extension if not exists pg_trgm with schema public;
create extension if not exists pgcrypto with schema public;  -- for gen_random_uuid()
create extension if not exists unaccent with schema public;

-- Types
create type public.message_role as enum ('user','assistant','system','note');

-- Tables

-- Minimal profile row per user (optional convenience table)
create table if not exists public.profiles (
  user_id uuid primary key,
  email text,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_user_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

-- Contacts owned by a single user
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  display_name text not null,
  emails text[] not null default '{}',
  phones text[] not null default '{}',
  company text,
  notes text,
  tags text[] not null default '{}',
  avatar_url text,
  metadata jsonb not null default '{}'::jsonb,
  search_tsv tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contacts_user_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

-- Message threads (per user)
create table if not exists public.message_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text,
  external_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint message_threads_user_fkey foreign key (user_id) references auth.users(id) on delete cascade
);

-- Messages in a thread
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  thread_id uuid not null,
  role public.message_role not null default 'user',
  content text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint messages_user_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint messages_thread_fkey foreign key (thread_id) references public.message_threads(id) on delete cascade
);

-- Attachments that can belong to a message or a contact
create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  message_id uuid,
  contact_id uuid,
  file_path text not null,     -- storage path in bucket
  mime_type text,
  size_bytes bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint attachments_user_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint attachments_message_fkey foreign key (message_id) references public.messages(id) on delete cascade,
  constraint attachments_contact_fkey foreign key (contact_id) references public.contacts(id) on delete set null
);

-- Interactions linked to a contact (notes/calls/emails/etc.)
create table if not exists public.interactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  contact_id uuid not null,
  kind text not null default 'note',
  content text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint interactions_user_fkey foreign key (user_id) references auth.users(id) on delete cascade,
  constraint interactions_contact_fkey foreign key (contact_id) references public.contacts(id) on delete cascade
);

-- Tasks / reminders
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text not null,
  description text,
  due_at timestamptz,
  completed_at timestamptz,
  priority smallint not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tasks_user_fkey foreign key (user_id) references auth.users(id) on delete cascade
);
