-- Ofertix: los visitantes pueden enviar la imagen de la promoción por link (https).
-- Si tu base ya existía, corre solo este archivo en Supabase > SQL Editor. Se puede volver a correr.

create or replace function public.deals_before_write() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' and not public.is_staff() then
    if (select count(*) from public.deals where created_by is null and created_at > now() - interval '10 minutes') >= 20 then
      raise exception 'Demasiados envíos seguidos. Intenta de nuevo en unos minutos.';
    end if;
    new.created_at := now();
    new.published_at := null;
    new.status := case when (select require_review from public.settings where id = 1) then 'pend' else 'pub' end;
    new.created_by := null;
    new.reject_reason := '';
    if new.image_url !~* '^https://[^[:space:]]+$' then new.image_url := ''; end if; -- solo se acepta un link https de imagen
  elsif tg_op = 'INSERT' then
    new.created_by := auth.uid();
  end if;
  if new.status = 'pub' and (tg_op = 'INSERT' or old.status <> 'pub') then
    new.published_at := now();
  end if;
  return new;
end $$;
