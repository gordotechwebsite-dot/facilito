-- Facilito · Billetera de conductores (libro contable de crédito prepagado)

create table public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.driver_profiles (user_id) on delete restrict,
  ride_id uuid references public.rides (id),
  type public.wallet_transaction_type not null,
  amount numeric(12, 2) not null,
  payment_reference text check (char_length(payment_reference) between 4 and 60),
  payment_method public.wallet_payment_method,
  status public.wallet_transaction_status not null default 'pending',
  receipt_url text,
  notes text check (char_length(notes) <= 500),
  approved_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint wallet_amount_sign check (
    (type in ('credit_topup', 'bonus') and amount > 0)
    or (type = 'commission_deduction' and amount < 0)
    or (type = 'adjustment' and amount <> 0)
  ),
  constraint wallet_topup_requires_payment check (
    type <> 'credit_topup' or (payment_method is not null and payment_reference is not null)
  ),
  constraint wallet_commission_requires_ride check (type <> 'commission_deduction' or ride_id is not null)
);

comment on table public.wallet_transactions is
  'Movimientos del saldo del conductor. Montos con signo: recargas/bonos (+), comisiones (−). Solo las aprobadas afectan el saldo.';

create index wallet_transactions_driver_idx on public.wallet_transactions (driver_id, created_at desc);
create index wallet_transactions_pending_idx on public.wallet_transactions (created_at) where status = 'pending';
create unique index wallet_transactions_one_commission_per_ride
  on public.wallet_transactions (ride_id) where type = 'commission_deduction';
-- Evita registrar dos veces el mismo comprobante de pago.
create unique index wallet_transactions_unique_payment_reference
  on public.wallet_transactions (payment_method, lower(payment_reference))
  where type = 'credit_topup' and status <> 'rejected';

create function private.wallet_transactions_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not private.is_privileged() then
      if new.type <> 'credit_topup' then
        raise exception 'Solo puedes registrar recargas de crédito' using errcode = '42501';
      end if;
      if new.payment_method not in ('nequi', 'bre_b') then
        raise exception 'Método de recarga no permitido' using errcode = '42501';
      end if;
      new.status := 'pending';
      new.ride_id := null;
      new.approved_by := null;
      new.reviewed_at := null;
      new.created_at := now();
    elsif new.type = 'commission_deduction' then
      -- Las comisiones las genera el sistema al finalizar un viaje.
      new.approved_by := null;
      new.reviewed_at := now();
    elsif new.status <> 'pending' then
      new.approved_by := coalesce(new.approved_by, (select auth.uid()));
      new.reviewed_at := coalesce(new.reviewed_at, now());
    end if;
    return new;
  end if;

  -- UPDATE: el libro es inmutable salvo la revisión de una transacción pendiente.
  if old.status <> 'pending' then
    raise exception 'La transacción ya fue revisada y no se puede modificar' using errcode = 'P0001';
  end if;
  if (new.driver_id, new.ride_id, new.type, new.amount, new.payment_method, new.payment_reference, new.created_at)
     is distinct from
     (old.driver_id, old.ride_id, old.type, old.amount, old.payment_method, old.payment_reference, old.created_at) then
    raise exception 'Solo se puede cambiar el estado de la transacción' using errcode = '42501';
  end if;
  if new.status <> old.status then
    new.approved_by := coalesce((select auth.uid()), new.approved_by);
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

create trigger wallet_transactions_before_write
before insert or update on public.wallet_transactions
for each row execute function private.wallet_transactions_before_write();

-- Aplica al saldo las transacciones que quedan aprobadas.
create function private.wallet_transactions_apply_balance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' and (tg_op = 'INSERT' or old.status <> 'approved') then
    perform set_config('facilito.ledger_write', 'on', true);
    update public.driver_profiles d
    set credit_balance = d.credit_balance + new.amount,
        is_online = d.is_online and (d.credit_balance + new.amount) > 0
    where d.user_id = new.driver_id;
    perform set_config('facilito.ledger_write', '', true);
  end if;
  return null;
end;
$$;

create trigger wallet_transactions_apply_balance
after insert or update of status on public.wallet_transactions
for each row execute function private.wallet_transactions_apply_balance();

revoke all on function private.wallet_transactions_apply_balance() from public, anon, authenticated;

alter table public.wallet_transactions enable row level security;

revoke all on public.wallet_transactions from anon, authenticated;
grant select, insert, update on public.wallet_transactions to authenticated;

create policy "Conductor ve sus transacciones"
on public.wallet_transactions for select
to authenticated
using (driver_id = (select auth.uid()));

create policy "Admin ve todas las transacciones"
on public.wallet_transactions for select
to authenticated
using ((select private.is_admin()));

create policy "Conductor registra recargas"
on public.wallet_transactions for insert
to authenticated
with check (
  driver_id = (select auth.uid())
  and type = 'credit_topup'
  and status = 'pending'
);

create policy "Admin registra transacciones"
on public.wallet_transactions for insert
to authenticated
with check ((select private.is_admin()));

create policy "Admin revisa transacciones"
on public.wallet_transactions for update
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));
