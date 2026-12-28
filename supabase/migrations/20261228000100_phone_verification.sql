-- Facilito · Celular verificado por SMS (opcional): el registro es con correo y el
-- usuario verifica su celular después desde su perfil.

alter table public.profiles add column phone_verified_at timestamptz;
comment on column public.profiles.phone_verified_at is 'Cuándo el usuario confirmó su celular con un código SMS (null = sin verificar).';

update public.profiles p
set phone_verified_at = u.phone_confirmed_at
from auth.users u
where u.id = p.id and u.phone_confirmed_at is not null and p.phone = '+' || u.phone;

-- Supabase Auth confirma el celular en auth.users; se copia al perfil.
create function private.sync_verified_phone()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.phone_confirmed_at is not null and nullif(new.phone, '') is not null
     and ('+' || new.phone) ~ '^\+573[0-9]{9}$' then
    update public.profiles
    set phone = '+' || new.phone, phone_verified_at = new.phone_confirmed_at
    where id = new.id;
  end if;
  return new;
end;
$$;

create trigger on_auth_user_phone_verified
after insert or update of phone, phone_confirmed_at on auth.users
for each row execute function private.sync_verified_phone();

create or replace function private.profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id is distinct from old.id or new.created_at is distinct from old.created_at then
    raise exception 'No se puede cambiar el identificador del perfil' using errcode = '42501';
  end if;

  if not private.is_privileged() then
    if new.role is distinct from old.role then
      raise exception 'No tienes permiso para cambiar el rol' using errcode = '42501';
    end if;
    if new.rating_avg is distinct from old.rating_avg or new.rating_count is distinct from old.rating_count then
      raise exception 'No tienes permiso para cambiar la calificación' using errcode = '42501';
    end if;
    if new.phone_verified_at is distinct from old.phone_verified_at then
      raise exception 'El celular solo se verifica con el código SMS' using errcode = '42501';
    end if;
    if new.phone is distinct from old.phone then
      new.phone_verified_at := null;
    end if;
  end if;

  if new.active_mode = 'driver' and old.active_mode is distinct from 'driver' then
    if not exists (
      select 1 from public.driver_profiles d
      where d.user_id = new.id and d.status = 'active'
    ) then
      raise exception 'Debes ser conductor aprobado para activar el modo conductor' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;
