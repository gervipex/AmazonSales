-- Ofertix: descripciones largas (hasta 2000 caracteres).
-- Si tu base ya existía, corre solo este archivo en Supabase > SQL Editor. Se puede volver a correr.

-- ============ Descripciones largas ============
-- Permite descripciones de hasta 2000 caracteres.
alter table public.deals drop constraint if exists deals_description_check;
alter table public.deals add constraint deals_description_check check (char_length(description) <= 2000);
