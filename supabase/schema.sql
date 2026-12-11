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
  category text not null default 'tec' check (category in ('tec', 'hogar', 'moda', 'belleza', 'jug', 'dep', 'otros')),
  expires_on date,
  description text not null default '' check (char_length(description) <= 300),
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
    insert into public.activity (actor, actor_name, action) values (new.id, new.email, 'Aceptó la invitación al equipo');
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
    new.image_url := '';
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

-- ============ Tu correo de dueño (cámbialo antes de correr) ============
update public.settings set owner_email = 'gervipexgamer@gmail.com' where id = 1 and owner_email in ('', 'gervipexgamer@gmail.com');
