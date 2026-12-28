-- Oportunidades: metas de viajes completados que otorgan un bono en créditos al conductor.

create table public.driver_bonus_campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 80),
  description text check (char_length(description) <= 300),
  -- null = todas las ciudades.
  city_id uuid references public.cities (id),
  target_rides integer not null check (target_rides between 1 and 1000),
  bonus_amount numeric(12, 2) not null check (bonus_amount > 0 and bonus_amount <= 1000000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  is_active boolean not null default true,
  created_by uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  constraint bonus_campaign_dates check (ends_at > starts_at)
);

comment on table public.driver_bonus_campaigns is
  'Metas para conductores: al completar target_rides viajes entre starts_at y ends_at reciben bonus_amount en créditos.';

create index driver_bonus_campaigns_active_idx on public.driver_bonus_campaigns (ends_at) where is_active;

create table public.driver_bonus_awards (
  campaign_id uuid not null references public.driver_bonus_campaigns (id) on delete restrict,
  driver_id uuid not null references public.driver_profiles (user_id) on delete restrict,
  wallet_transaction_id uuid not null references public.wallet_transactions (id),
  awarded_at timestamptz not null default now(),
  primary key (campaign_id, driver_id)
);

alter table public.driver_bonus_campaigns enable row level security;
alter table public.driver_bonus_awards enable row level security;

revoke all on public.driver_bonus_campaigns from anon, authenticated;
revoke all on public.driver_bonus_awards from anon, authenticated;
grant select, insert, update on public.driver_bonus_campaigns to authenticated;
grant select on public.driver_bonus_awards to authenticated;

create policy "Conductores ven las metas activas"
on public.driver_bonus_campaigns for select
to authenticated
using (is_active or (select private.is_admin()));

create policy "Admin crea metas"
on public.driver_bonus_campaigns for insert
to authenticated
with check ((select private.is_admin()));

create policy "Admin edita metas"
on public.driver_bonus_campaigns for update
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

create policy "Conductor ve sus bonos"
on public.driver_bonus_awards for select
to authenticated
using (driver_id = (select auth.uid()) or (select private.is_admin()));

-- Viajes completados por el conductor que cuentan para una meta.
create function private.bonus_campaign_progress(p_campaign public.driver_bonus_campaigns, p_driver uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
  from public.rides r
  where r.driver_id = p_driver
    and r.status = 'completed'
    and r.completed_at >= p_campaign.starts_at
    and r.completed_at < p_campaign.ends_at
    and (p_campaign.city_id is null or r.city_id = p_campaign.city_id);
$$;

revoke all on function private.bonus_campaign_progress(public.driver_bonus_campaigns, uuid) from public, anon, authenticated;

-- Al completar un viaje, entrega los bonos de las metas cumplidas (una vez por meta).
create function private.rides_award_bonuses()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_campaign public.driver_bonus_campaigns;
  v_tx uuid;
begin
  for v_campaign in
    select c.* from public.driver_bonus_campaigns c
    where c.is_active
      and new.completed_at >= c.starts_at
      and new.completed_at < c.ends_at
      and (c.city_id is null or c.city_id = new.city_id)
      and not exists (
        select 1 from public.driver_bonus_awards a
        where a.campaign_id = c.id and a.driver_id = new.driver_id
      )
  loop
    if private.bonus_campaign_progress(v_campaign, new.driver_id) >= v_campaign.target_rides then
      insert into public.wallet_transactions (driver_id, ride_id, type, amount, status, notes)
      values (new.driver_id, new.id, 'bonus', v_campaign.bonus_amount, 'approved',
              left('Bono: ' || v_campaign.title, 500))
      returning id into v_tx;
      insert into public.driver_bonus_awards (campaign_id, driver_id, wallet_transaction_id)
      values (v_campaign.id, new.driver_id, v_tx);
    end if;
  end loop;
  return null;
end;
$$;

revoke all on function private.rides_award_bonuses() from public, anon, authenticated;

create trigger rides_award_bonuses
after update of status on public.rides
for each row
when (new.status = 'completed' and old.status is distinct from 'completed' and new.driver_id is not null)
execute function private.rides_award_bonuses();

-- Metas vigentes para el conductor actual, con su avance.
create function public.get_driver_opportunities()
returns table (
  id uuid,
  title text,
  description text,
  city_name text,
  target_rides integer,
  bonus_amount numeric,
  starts_at timestamptz,
  ends_at timestamptz,
  completed_rides integer,
  awarded_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.title, c.description, ci.name, c.target_rides, c.bonus_amount, c.starts_at, c.ends_at,
         least(private.bonus_campaign_progress(c, d.user_id), c.target_rides),
         a.awarded_at
  from public.driver_profiles d
  join public.driver_bonus_campaigns c
    on c.is_active
   and c.ends_at > now() - interval '3 days'
   and c.starts_at <= now() + interval '7 days'
   and (c.city_id is null or c.city_id = d.city_id)
  left join public.cities ci on ci.id = c.city_id
  left join public.driver_bonus_awards a on a.campaign_id = c.id and a.driver_id = d.user_id
  where d.user_id = (select auth.uid())
  order by (a.awarded_at is not null), c.ends_at;
$$;

revoke all on function public.get_driver_opportunities() from public, anon;
grant execute on function public.get_driver_opportunities() to authenticated;
