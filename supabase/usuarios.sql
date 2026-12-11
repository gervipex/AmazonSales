-- Ofertix: crear usuarios desde el panel (correo, contraseña y rol).
-- Si tu base ya existía, corre solo este archivo en Supabase > SQL Editor. Se puede volver a correr.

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
