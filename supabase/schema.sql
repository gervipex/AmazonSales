-- Ofertix: base de datos en Supabase
-- Cópialo completo en Supabase > SQL Editor > New query y pulsa "Run".
-- Se puede volver a correr: no borra datos.
--
-- ANTES DE CORRERLO: cambia el correo de la última línea de este archivo por el tuyo.
-- Solo ese correo podrá crear la cuenta del dueño.

-- ============ Tablas ============

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  site text not null default 'Ofertix',
  tagline text not null default 'Ofertas revisadas a mano, con el código listo para copiar',
  require_review boolean not null default true,
  show_prices boolean not null default false,
  affiliate_tag text not null default '',
  owner_email text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict (id) do nothing;
alter table public.settings alter column site set default 'Ofertix';
update public.settings set site = 'Ofertix' where id = 1 and site = 'Codigazo';

alter table public.settings add column if not exists owner_email text not null default '';

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  name text not null default '',
  role text not null check (role in ('owner', 'admin', 'editor')),
  created_at timestamptz not null default now(),
  last_seen timestamptz
);

create table if not exists public.invitations (
  email text primary key,
  name text not null default '',
  role text not null check (role in ('admin', 'editor')),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'pend' check (status in ('pub', 'pend', 'rej')),
  title text not null check (char_length(title) between 3 and 120),
  link text not null check (link ~* '^https?://' and char_length(link) <= 2000),
  code text not null default '' check (char_length(code) <= 40),
  price_was numeric(12, 2) check (price_was >= 0),
  price_now numeric(12, 2) check (price_now >= 0),
  category text not null default 'tec' check (category in ('tec', 'cel', 'compu', 'audio', 'gamer', 'hogar', 'electro', 'herram', 'jardin', 'belleza', 'maquillaje', 'facial', 'capilar', 'manos', 'personal', 'perfumes', 'moda', 'bolsos', 'joyas', 'salud', 'dep', 'bebes', 'jug', 'mascotas', 'libros', 'oficina', 'auto', 'viajes', 'otros')),
  expires_on date,
  description text not null default '' check (char_length(description) <= 2000),
  image_url text not null default '' check (char_length(image_url) <= 1000),
  submitted_by text not null default '' check (char_length(submitted_by) <= 60),
  reject_reason text not null default '' check (char_length(reject_reason) <= 300),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists deals_status_idx on public.deals (status, published_at desc);

create table if not exists public.activity (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid references auth.users (id) on delete set null,
  actor_name text not null default '',
  action text not null
);
create index if not exists activity_at_idx on public.activity (at desc);

-- ============ Funciones de permisos ============

-- Rol de quien llama, o null si no es del equipo.
-- Si la persona activó la verificación en dos pasos, exige que su sesión la haya usado (aal2).
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and (
      coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
    )
$$;

create or replace function public.is_staff() returns boolean
language sql stable as $$ select public.my_role() is not null $$;

create or replace function public.is_admin() returns boolean
language sql stable as $$ select public.my_role() in ('owner', 'admin') $$;

create or replace function public.actor_name() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(p.name, ''), p.email, 'Equipo') from public.profiles p where p.id = auth.uid()
$$;

create or replace function public.log_action(msg text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then return; end if;
  insert into public.activity (actor, actor_name, action) values (auth.uid(), public.actor_name(), left(msg, 300));
end $$;

-- Marca el último acceso de quien entra y lo registra.
create or replace function public.touch_login() returns text
language plpgsql security definer set search_path = public as $$
declare r text;
begin
  r := public.my_role();
  if r is null then return null; end if;
  if coalesce((select last_seen from public.profiles where id = auth.uid()), 'epoch') < now() - interval '30 minutes' then
    insert into public.activity (actor, actor_name, action) values (auth.uid(), public.actor_name(), 'Inició sesión');
  end if;
  update public.profiles set last_seen = now() where id = auth.uid();
  return r;
end $$;

-- ============ Disparadores ============

-- Al registrarse alguien: la primera persona es la dueña; las demás solo entran si tienen invitación.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv public.invitations;
begin
  if not exists (select 1 from public.profiles)
     and lower(new.email) = lower((select owner_email from public.settings where id = 1)) then
    insert into public.profiles (id, email, name, role)
    values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'name', ''), 'owner');
    insert into public.activity (actor, actor_name, action) values (new.id, new.email, 'Creó la cuenta del dueño');
    return new;
  end if;
  select * into inv from public.invitations where lower(email) = lower(new.email);
  if found then
    insert into public.profiles (id, email, name, role)
    values (new.id, new.email, coalesce(nullif(inv.name, ''), new.raw_user_meta_data ->> 'name', ''), inv.role);
    delete from public.invitations where lower(email) = lower(new.email);
    if auth.uid() is not null and auth.uid() <> new.id then
      insert into public.activity (actor, actor_name, action) values (auth.uid(), public.actor_name(), 'Creó el usuario ' || coalesce(nullif(inv.name, ''), new.email) || ' (' || inv.role || ')');
    else
      insert into public.activity (actor, actor_name, action) values (new.id, new.email, 'Aceptó la invitación al equipo');
    end if;
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Antes de guardar una promoción: los visitantes solo pueden enviar a revisión (o publicar si la revisión está apagada).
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

drop trigger if exists deals_before_write on public.deals;
create trigger deals_before_write before insert or update on public.deals
  for each row execute function public.deals_before_write();

-- Después de cada cambio en promociones: queda en la actividad.
create or replace function public.deals_after_write() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; msg text;
begin
  who := coalesce(public.actor_name(), nullif(coalesce(new.submitted_by, ''), ''), 'Visitante');
  if tg_op = 'INSERT' then
    msg := case when new.status = 'pend' then 'Envió a revisión “' else 'Publicó “' end || new.title || '”';
  elsif tg_op = 'DELETE' then
    who := coalesce(public.actor_name(), 'Equipo');
    msg := 'Borró “' || old.title || '”';
  elsif new.status <> old.status then
    msg := case new.status when 'pub' then 'Aprobó y publicó “' when 'rej' then 'Rechazó “' else 'Devolvió a revisión “' end || new.title || '”';
  else
    msg := 'Editó “' || new.title || '”';
  end if;
  insert into public.activity (actor, actor_name, action) values (auth.uid(), who, left(msg, 300));
  return null;
end $$;

drop trigger if exists deals_after_write on public.deals;
create trigger deals_after_write after insert or update or delete on public.deals
  for each row execute function public.deals_after_write();

-- Protege al dueño: nadie le cambia el rol ni lo borra, y nadie cambia su propio rol.
create or replace function public.profiles_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.role = 'owner' then raise exception 'No se puede quitar al dueño'; end if;
    if old.id = auth.uid() then raise exception 'No puedes quitarte a ti mismo'; end if;
    insert into public.activity (actor, actor_name, action) values (auth.uid(), public.actor_name(), 'Quitó a ' || coalesce(nullif(old.name, ''), old.email) || ' del equipo');
    return old;
  end if;
  if new.role <> old.role then
    if old.role = 'owner' or new.role = 'owner' then raise exception 'El rol de dueño no se puede cambiar'; end if;
    if old.id = auth.uid() then raise exception 'No puedes cambiar tu propio rol'; end if;
    if not public.is_admin() then raise exception 'Sin permiso'; end if;
    insert into public.activity (actor, actor_name, action) values (auth.uid(), public.actor_name(), 'Cambió el rol de ' || coalesce(nullif(old.name, ''), old.email) || ' a ' || new.role);
  end if;
  new.id := old.id; new.email := old.email; new.created_at := old.created_at;
  return new;
end $$;

drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update or delete on public.profiles
  for each row execute function public.profiles_guard();

-- ============ Seguridad por filas (RLS) ============

alter table public.settings enable row level security;
alter table public.profiles enable row level security;
alter table public.invitations enable row level security;
alter table public.deals enable row level security;
alter table public.activity enable row level security;

revoke select on public.settings from anon, authenticated;
grant select (id, site, tagline, require_review, show_prices, affiliate_tag, updated_at) on public.settings to anon, authenticated;
grant update (site, tagline, require_review, show_prices, affiliate_tag, updated_at) on public.settings to authenticated;
drop policy if exists "settings: todos leen" on public.settings;
create policy "settings: todos leen" on public.settings for select using (true);
drop policy if exists "settings: admin edita" on public.settings;
create policy "settings: admin edita" on public.settings for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "deals: público ve lo publicado" on public.deals;
create policy "deals: público ve lo publicado" on public.deals for select
  using (status = 'pub' and (expires_on is null or expires_on >= current_date));
drop policy if exists "deals: equipo ve todo" on public.deals;
create policy "deals: equipo ve todo" on public.deals for select using (public.is_staff());
drop policy if exists "deals: cualquiera envía" on public.deals;
create policy "deals: cualquiera envía" on public.deals for insert with check (true);
drop policy if exists "deals: equipo edita" on public.deals;
create policy "deals: equipo edita" on public.deals for update using (public.is_staff()) with check (public.is_staff());
drop policy if exists "deals: equipo borra" on public.deals;
create policy "deals: equipo borra" on public.deals for delete using (public.is_staff());

drop policy if exists "profiles: equipo ve" on public.profiles;
create policy "profiles: equipo ve" on public.profiles for select using (public.is_staff() or id = auth.uid());
drop policy if exists "profiles: admin o uno mismo edita" on public.profiles;
create policy "profiles: admin o uno mismo edita" on public.profiles for update
  using (public.is_admin() or (id = auth.uid() and public.is_staff()))
  with check (public.is_admin() or (id = auth.uid() and public.is_staff()));
drop policy if exists "profiles: admin quita" on public.profiles;
create policy "profiles: admin quita" on public.profiles for delete using (public.is_admin());

drop policy if exists "invitations: admin" on public.invitations;
create policy "invitations: admin" on public.invitations for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "activity: equipo ve" on public.activity;
create policy "activity: equipo ve" on public.activity for select using (public.is_staff());

-- Permisos de acceso a las tablas (los proyectos nuevos de Supabase no los dan solos).
-- Las reglas RLS de arriba deciden qué filas ve o cambia cada quien.
grant usage on schema public to anon, authenticated;
grant select, insert on public.deals to anon;
grant select, insert, update, delete on public.deals to authenticated;
grant select, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.invitations to authenticated;
grant select on public.activity to authenticated;

grant execute on function public.my_role(), public.is_staff(), public.is_admin(), public.log_action(text), public.touch_login() to anon, authenticated;

-- ============ Imágenes ============

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('deal-images', 'deal-images', true, 2097152, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

drop policy if exists "imagenes: todos ven" on storage.objects;
create policy "imagenes: todos ven" on storage.objects for select using (bucket_id = 'deal-images');
drop policy if exists "imagenes: equipo sube" on storage.objects;
create policy "imagenes: equipo sube" on storage.objects for insert with check (bucket_id = 'deal-images' and public.is_staff());
drop policy if exists "imagenes: equipo borra" on storage.objects;
create policy "imagenes: equipo borra" on storage.objects for delete using (bucket_id = 'deal-images' and public.is_staff());

-- ============ Sincronización en vivo ============

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'deals') then
    alter publication supabase_realtime add table public.deals;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'activity') then
    alter publication supabase_realtime add table public.activity;
  end if;
end $$;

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

-- ============ Usuarios creados desde el panel ============
-- El dueño o un administrador crea la cuenta con correo, contraseña y rol. No hace falta invitación ni correo de confirmación.

create or replace function public.admin_create_user(p_email text, p_password text, p_name text, p_role text) returns uuid
language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  nid uuid := gen_random_uuid();
  em text := lower(btrim(coalesce(p_email, '')));
  nm text := left(btrim(coalesce(p_name, '')), 40);
begin
  if not public.is_admin() then raise exception 'Sin permiso para crear usuarios'; end if;
  if p_role not in ('admin', 'editor') then raise exception 'Rol no válido'; end if;
  if em !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Escribe un correo válido.'; end if;
  if char_length(coalesce(p_password, '')) < 10 then raise exception 'La contraseña debe tener al menos 10 caracteres.'; end if;
  if exists (select 1 from auth.users where lower(email) = em) then raise exception 'Ya existe una cuenta con ese correo.'; end if;

  -- El disparador handle_new_user toma el rol de aquí al crear la cuenta.
  insert into public.invitations (email, name, role, invited_by) values (em, nm, p_role, auth.uid())
  on conflict (email) do update set name = excluded.name, role = excluded.role, invited_by = excluded.invited_by;

  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', nid, 'authenticated', 'authenticated', em, crypt(p_password, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('name', nm), now(), now(),
    '', '', '', '');

  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (nid::text, nid, jsonb_build_object('sub', nid::text, 'email', em, 'email_verified', true), 'email', now(), now(), now());

  return nid;
end $$;

-- Cambia la contraseña de alguien del equipo (no la del dueño, salvo que sea uno mismo).
create or replace function public.admin_set_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
declare t public.profiles;
begin
  if not public.is_admin() then raise exception 'Sin permiso'; end if;
  select * into t from public.profiles where id = p_user;
  if not found then raise exception 'Esa persona no está en el equipo'; end if;
  if t.role = 'owner' and p_user <> auth.uid() then raise exception 'La contraseña del dueño solo la cambia el dueño'; end if;
  if char_length(coalesce(p_password, '')) < 10 then raise exception 'La contraseña debe tener al menos 10 caracteres.'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now() where id = p_user;
  insert into public.activity (actor, actor_name, action) values (auth.uid(), public.actor_name(), 'Cambió la contraseña de ' || coalesce(nullif(t.name, ''), t.email));
end $$;

-- Borra la cuenta de alguien del equipo (no al dueño ni a uno mismo).
create or replace function public.admin_delete_user(p_user uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
declare t public.profiles;
begin
  if not public.is_admin() then raise exception 'Sin permiso'; end if;
  select * into t from public.profiles where id = p_user;
  if found and t.role = 'owner' then raise exception 'No se puede quitar al dueño'; end if;
  if p_user = auth.uid() then raise exception 'No puedes quitarte a ti mismo'; end if;
  if not found then raise exception 'Esa persona no está en el equipo'; end if;
  delete from auth.users where id = p_user;
end $$;

revoke execute on function public.admin_create_user(text, text, text, text), public.admin_set_password(uuid, text), public.admin_delete_user(uuid) from public, anon;
grant execute on function public.admin_create_user(text, text, text, text), public.admin_set_password(uuid, text), public.admin_delete_user(uuid) to authenticated;

-- ============ Precios en pesos colombianos ============
-- Los precios se guardan en dólares (USD). La tienda puede mostrarlos en pesos (COP)
-- con la tasa del día (automática) o con una tasa fija que pones en Ajustes.
alter table public.settings add column if not exists currency text not null default 'cop' check (currency in ('usd', 'cop'));
alter table public.settings add column if not exists cop_auto boolean not null default true;
alter table public.settings add column if not exists cop_rate numeric(10, 2) not null default 4000 check (cop_rate > 0);
grant select (currency, cop_auto, cop_rate) on public.settings to anon, authenticated;
grant update (currency, cop_auto, cop_rate) on public.settings to authenticated;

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

-- ============ Tienda de cada promoción ============
alter table public.deals add column if not exists store text not null default '' check (char_length(store) <= 40);
-- Las promociones que ya existen con link de Amazon quedan marcadas como Amazon.
update public.deals set store = 'Amazon' where store = '' and link ~* '^https?://([a-z0-9-]+\.)*(amazon\.[a-z.]+|amzn\.[a-z]+|a\.co)(/|$)';

-- ============ Descripciones largas ============
-- Permite descripciones de hasta 2000 caracteres.
alter table public.deals drop constraint if exists deals_description_check;
alter table public.deals add constraint deals_description_check check (char_length(description) <= 2000);

-- ============ Envío ============
-- '' = no especificado, 'prime' = gratis con Prime, 'gratis' = gratis (por ejemplo desde US$35), 'costo' = con costo de envío.
alter table public.deals add column if not exists shipping text not null default '' check (shipping in ('', 'prime', 'gratis', 'costo'));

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

-- ============ Categorías ============
alter table public.deals drop constraint if exists deals_category_check;
alter table public.deals add constraint deals_category_check check (category in ('tec', 'cel', 'compu', 'audio', 'gamer', 'hogar', 'electro', 'herram', 'jardin', 'belleza', 'maquillaje', 'facial', 'capilar', 'manos', 'personal', 'perfumes', 'moda', 'bolsos', 'joyas', 'salud', 'dep', 'bebes', 'jug', 'mascotas', 'libros', 'oficina', 'auto', 'viajes', 'otros'));

-- ============ Tu correo de dueño (cámbialo antes de correr) ============
update public.settings set owner_email = 'gervipexgamer@gmail.com' where id = 1 and owner_email in ('', 'gervipexgamer@gmail.com');
