-- Ofertix: interacción (me gusta, comentarios, votos y clics).
-- Si ya corriste schema.sql antes de diciembre de 2026, corre solo este archivo en Supabase > SQL Editor.
-- Se puede volver a correr: no borra datos.

-- ============ Interacción: me gusta, comentarios, votos del código y clics ============
-- Los visitantes no tienen cuenta: cada navegador tiene un identificador al azar (client_id).
-- Solo se puede escribir a través de las funciones de abajo, que validan y limitan el abuso.

create table if not exists public.deal_reactions (
  deal_id uuid not null references public.deals (id) on delete cascade,
  client_id uuid not null,
  kind text not null check (kind in ('like', 'ok', 'ko')),
  created_at timestamptz not null default now(),
  primary key (deal_id, client_id, kind)
);
create index if not exists deal_reactions_client_idx on public.deal_reactions (client_id, created_at desc);

create table if not exists public.deal_clicks (
  deal_id uuid primary key references public.deals (id) on delete cascade,
  clicks bigint not null default 0
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.deals (id) on delete cascade,
  client_id uuid not null,
  name text not null default '' check (char_length(name) <= 40),
  body text not null check (char_length(body) between 1 and 500),
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists comments_deal_idx on public.comments (deal_id, created_at);
create index if not exists comments_at_idx on public.comments (created_at desc);

alter table public.deal_reactions enable row level security;
alter table public.deal_clicks enable row level security;
alter table public.comments enable row level security;

-- Una promoción que el público puede ver.
create or replace function public.deal_visible(did uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.deals d where d.id = did and d.status = 'pub' and (d.expires_on is null or d.expires_on >= current_date))
$$;

-- Conteos de todas las promociones visibles.
create or replace function public.deal_stats()
returns table (deal_id uuid, likes bigint, ok bigint, ko bigint, clicks bigint, comments bigint)
language sql stable security definer set search_path = public as $$
  select d.id,
    (select count(*) from public.deal_reactions r where r.deal_id = d.id and r.kind = 'like'),
    (select count(*) from public.deal_reactions r where r.deal_id = d.id and r.kind = 'ok'),
    (select count(*) from public.deal_reactions r where r.deal_id = d.id and r.kind = 'ko'),
    coalesce((select c.clicks from public.deal_clicks c where c.deal_id = d.id), 0),
    (select count(*) from public.comments m where m.deal_id = d.id and not m.hidden)
  from public.deals d
  where d.status = 'pub' and (d.expires_on is null or d.expires_on >= current_date)
$$;

-- Lo que este navegador ya marcó.
create or replace function public.my_reactions(cid uuid)
returns table (deal_id uuid, kind text)
language sql stable security definer set search_path = public as $$
  select r.deal_id, r.kind from public.deal_reactions r where r.client_id = cid
$$;

-- Marca o desmarca "me gusta", "funcionó" o "no funcionó". Devuelve true si quedó marcado.
create or replace function public.toggle_reaction(did uuid, cid uuid, k text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if k not in ('like', 'ok', 'ko') then raise exception 'Reacción no válida'; end if;
  if not public.deal_visible(did) then raise exception 'Esta promoción ya no está disponible'; end if;
  if (select count(*) from public.deal_reactions where client_id = cid and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Vas muy rápido. Intenta en un minuto.';
  end if;
  delete from public.deal_reactions where deal_id = did and client_id = cid and kind = k;
  if found then return false; end if;
  if k in ('ok', 'ko') then
    delete from public.deal_reactions where deal_id = did and client_id = cid and kind in ('ok', 'ko');
  end if;
  insert into public.deal_reactions (deal_id, client_id, kind) values (did, cid, k);
  return true;
end $$;

-- Cuenta un clic en "Ir a la promoción".
create or replace function public.add_click(did uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.deal_visible(did) then return; end if;
  insert into public.deal_clicks (deal_id, clicks) values (did, 1)
  on conflict (deal_id) do update set clicks = public.deal_clicks.clicks + 1;
end $$;

-- Publica un comentario.
create or replace function public.add_comment(did uuid, cid uuid, nm text, txt text) returns uuid
language plpgsql security definer set search_path = public as $$
declare nid uuid;
begin
  txt := btrim(coalesce(txt, ''));
  nm := left(btrim(coalesce(nm, '')), 40);
  if char_length(txt) < 2 then raise exception 'Escribe un comentario.'; end if;
  if char_length(txt) > 500 then raise exception 'El comentario es muy largo (máximo 500 letras).'; end if;
  if not public.deal_visible(did) then raise exception 'Esta promoción ya no está disponible'; end if;
  if (select count(*) from public.comments where client_id = cid and created_at > now() - interval '5 minutes') >= 5 then
    raise exception 'Espera unos minutos antes de comentar otra vez.';
  end if;
  if (select count(*) from public.comments where created_at > now() - interval '10 minutes') >= 100 then
    raise exception 'Hay muchos comentarios ahora. Intenta en unos minutos.';
  end if;
  insert into public.comments (deal_id, client_id, name, body) values (did, cid, nm, txt) returning id into nid;
  return nid;
end $$;

-- Quién ve y quién modera los comentarios.
drop policy if exists "comments: público ve" on public.comments;
create policy "comments: público ve" on public.comments for select using (not hidden and public.deal_visible(deal_id));
drop policy if exists "comments: equipo ve" on public.comments;
create policy "comments: equipo ve" on public.comments for select using (public.is_staff());
drop policy if exists "comments: equipo modera" on public.comments;
create policy "comments: equipo modera" on public.comments for update using (public.is_staff()) with check (public.is_staff());
drop policy if exists "comments: equipo borra" on public.comments;
create policy "comments: equipo borra" on public.comments for delete using (public.is_staff());

revoke all on public.comments from anon, authenticated;
grant select (id, deal_id, name, body, hidden, created_at) on public.comments to anon, authenticated;
grant update (hidden) on public.comments to authenticated;
grant delete on public.comments to authenticated;
revoke all on public.deal_reactions, public.deal_clicks from anon, authenticated;

grant execute on function public.deal_visible(uuid), public.deal_stats(), public.my_reactions(uuid),
  public.toggle_reaction(uuid, uuid, text), public.add_click(uuid), public.add_comment(uuid, uuid, text, text) to anon, authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'comments') then
    alter publication supabase_realtime add table public.comments;
  end if;
end $$;
