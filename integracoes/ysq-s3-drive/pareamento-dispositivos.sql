begin;
create table if not exists public.ysq_s3_device_pairings (
  gestor_hash text primary key check (gestor_hash ~ '^[a-f0-9]{64}$'),
  code_hash text not null unique check (code_hash ~ '^[a-f0-9]{64}$'),
  sealed_key text not null check (sealed_key ~ '^[a-f0-9]+$'),
  expires_at timestamptz not null
);
alter table public.ysq_s3_device_pairings enable row level security;
revoke all on table public.ysq_s3_device_pairings from public, anon, authenticated;
grant select, insert, update, delete on table public.ysq_s3_device_pairings to service_role;
commit;