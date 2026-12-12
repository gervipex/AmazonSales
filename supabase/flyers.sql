-- Ofertix: flyers de la portada.
-- Si tu base ya existía, corre solo este archivo en Supabase > SQL Editor. Se puede volver a correr.

-- ============ Flyers de la portada ============
-- Los flyers que rotan en la franja de arriba. Si no hay ninguno activo, la página muestra los de ejemplo.
create table if not exists public.flyers (
  id uuid primary key default gen_random_uuid(),
  kicker text not null default '' check (char_length(kicker) <= 40),
  title text not null check (char_length(title) between 2 and 90),
  body text not null default '' check (char_length(body) <= 180),
  cta text not null default 'Ver ofertas' check (char_length(cta) <= 30),
  link text not null default '' check (char_length(link) <= 500 and (link = '' or link ~ '^#[A-Za-z0-9_-]*$' or link ~* '^https://')),
  image_url text not null default '' check (char_length(image_url) <= 1000),
  theme text not null default 'morado' check (theme in ('morado', 'rojo', 'azul', 'verde', 'naranja', 'noche')),
  art text not null default '' check (art in ('', 'regalo', 'codigo', 'tec', 'megafono', 'reloj', 'hogar')),
  position int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.flyers enable row level security;
drop policy if exists "flyers: público ve los activos" on public.flyers;
create policy "flyers: público ve los activos" on public.flyers for select using (active);
drop policy if exists "flyers: equipo ve todo" on public.flyers;
create policy "flyers: equipo ve todo" on public.flyers for select using (public.is_staff());
drop policy if exists "flyers: equipo edita" on public.flyers;
create policy "flyers: equipo edita" on public.flyers for all using (public.is_staff()) with check (public.is_staff());
grant select on public.flyers to anon;
grant select, insert, update, delete on public.flyers to authenticated;
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'flyers') then
    alter publication supabase_realtime add table public.flyers;
  end if;
end $$;
