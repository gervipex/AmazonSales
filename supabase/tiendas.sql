-- Ofertix: tienda de cada promoción.
-- Si tu base ya existía, corre solo este archivo en Supabase > SQL Editor. Se puede volver a correr.

-- ============ Tienda de cada promoción ============
alter table public.deals add column if not exists store text not null default '' check (char_length(store) <= 40);
-- Las promociones que ya existen con link de Amazon quedan marcadas como Amazon.
update public.deals set store = 'Amazon' where store = '' and link ~* '^https?://([a-z0-9-]+\.)*(amazon\.[a-z.]+|amzn\.[a-z]+|a\.co)(/|$)';
