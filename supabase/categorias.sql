-- Ofertix: más categorías para las promociones.
-- Si tu base ya existía, corre solo este archivo en Supabase > SQL Editor. Se puede volver a correr.

-- ============ Categorías ============
alter table public.deals drop constraint if exists deals_category_check;
alter table public.deals add constraint deals_category_check check (category in ('tec', 'cel', 'compu', 'audio', 'gamer', 'hogar', 'electro', 'herram', 'jardin', 'belleza', 'maquillaje', 'facial', 'capilar', 'manos', 'personal', 'perfumes', 'moda', 'bolsos', 'joyas', 'salud', 'dep', 'bebes', 'jug', 'mascotas', 'libros', 'oficina', 'auto', 'viajes', 'otros'));
