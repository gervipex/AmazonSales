-- Ofertix: tipo de envío de cada promoción.
-- Si tu base ya existía, corre solo este archivo en Supabase > SQL Editor. Se puede volver a correr.

-- ============ Envío ============
-- '' = no especificado, 'prime' = gratis con Prime, 'gratis' = gratis (por ejemplo desde US$35), 'costo' = con costo de envío.
alter table public.deals add column if not exists shipping text not null default '' check (shipping in ('', 'prime', 'gratis', 'costo'));
