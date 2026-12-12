-- Ofertix: precios en pesos colombianos.
-- Si tu base ya existía, corre solo este archivo en Supabase > SQL Editor. Se puede volver a correr.

-- ============ Precios en pesos colombianos ============
-- Los precios se guardan en dólares (USD). La tienda puede mostrarlos en pesos (COP)
-- con la tasa del día (automática) o con una tasa fija que pones en Ajustes.
alter table public.settings add column if not exists currency text not null default 'cop' check (currency in ('usd', 'cop'));
alter table public.settings add column if not exists cop_auto boolean not null default true;
alter table public.settings add column if not exists cop_rate numeric(10, 2) not null default 4000 check (cop_rate > 0);
grant select (currency, cop_auto, cop_rate) on public.settings to anon, authenticated;
grant update (currency, cop_auto, cop_rate) on public.settings to authenticated;
