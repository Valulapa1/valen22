-- Edición 2027: registro de las comisiones que ya se le pagaron a cada
-- persona del equipo. El panel resta estos pagos de lo ganado para mostrar
-- cuánto se le debe a cada una.
create table if not exists public.commission_payouts (
  id uuid primary key default gen_random_uuid(),
  seller text not null,
  amount numeric(12, 2) not null check (amount > 0),
  currency text not null default 'USD',
  note text,
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists commission_payouts_seller_idx on public.commission_payouts (seller);

-- Solo el servidor (con la clave de servicio) lee y escribe esta tabla.
alter table public.commission_payouts enable row level security;
