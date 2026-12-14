-- Minimal stand-in for the parts of Supabase the migrations rely on, so the
-- schema and RLS can be tested against a plain local Postgres.
-- NOT a migration. Never run against the real Supabase project.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema extensions;
grant usage on schema auth, extensions to anon, authenticated, service_role;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;
grant usage on schema public to anon, authenticated, service_role;
