-- Ofertix: descuento del código y registro de historias compartidas en Instagram.
-- Si tu base ya existía, corre solo este archivo en Supabase > SQL Editor. Se puede volver a correr.

-- ============ Descuento del código ============
-- code_off = cuánto descuenta el código; code_type = 'pct' (porcentaje) o 'usd' (dólares).
alter table public.deals add column if not exists code_off numeric(10,2) check (code_off is null or code_off >= 0);
alter table public.deals add column if not exists code_type text not null default 'pct' check (code_type in ('pct', 'usd'));
alter table public.deals drop constraint if exists deals_code_pct_max;
alter table public.deals add constraint deals_code_pct_max check (code_type <> 'pct' or code_off is null or code_off <= 100);

-- ============ Historias de Instagram ya compartidas ============
-- Solo el equipo las ve y las marca. Se borran solas si se borra la promoción.
create table if not exists public.ig_shares (
  deal_id uuid primary key references public.deals(id) on delete cascade,
  shared_at timestamptz not null default now(),
  shared_by uuid default auth.uid()
);
alter table public.ig_shares enable row level security;
drop policy if exists ig_shares_staff on public.ig_shares;
create policy ig_shares_staff on public.ig_shares for all to authenticated using (public.is_staff()) with check (public.is_staff());
grant select, insert, update, delete on public.ig_shares to authenticated;
revoke all on public.ig_shares from anon;
