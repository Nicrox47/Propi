-- =====================================================================
-- Propi · esquema inicial
-- Clientes dan propina directa a meseros. Pagos con Wompi.
-- =====================================================================

-- ---------- Perfiles (1 por usuario de auth) ----------
create type public.user_role as enum ('cliente', 'mesero');

create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  avatar_url  text,
  role        public.user_role,               -- null hasta que elige en el onboarding
  created_at  timestamptz not null default now()
);

-- Crea el perfil automáticamente al registrarse (Google o correo)
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Restaurantes ----------
-- radius_m = distancia máxima a la que un mesero puede estar "en turno"
create table public.restaurants (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  address     text not null default '',
  lat         double precision not null,
  lng         double precision not null,
  radius_m    integer not null default 120 check (radius_m between 30 and 500),
  created_by  uuid references public.profiles (id) default auth.uid(),
  created_at  timestamptz not null default now()
);

-- ---------- Meseros ----------
create table public.waiters (
  id             uuid primary key references public.profiles (id) on delete cascade,
  handle         text unique not null check (handle ~ '^[a-z0-9_.]{3,30}$'), -- propi.app/<handle>
  restaurant_id  uuid references public.restaurants (id) on delete set null,
  bio            text not null default '',
  -- Datos para recibir los pagos (los llena el mesero; solo él y el admin los ven)
  payout_method  text check (payout_method in ('nequi', 'daviplata', 'bancolombia', 'otro_banco')),
  payout_account text,
  verified       boolean not null default false,
  created_at     timestamptz not null default now()
);

-- Ubicación en vivo. SOLO existe una fila mientras el mesero está en turno.
create table public.waiter_live (
  waiter_id      uuid primary key references public.waiters (id) on delete cascade,
  restaurant_id  uuid not null references public.restaurants (id) on delete cascade,
  lat            double precision not null,
  lng            double precision not null,
  updated_at     timestamptz not null default now()
);

-- ---------- Propinas (cada una = una transacción Wompi) ----------
create type public.tip_status as enum ('pendiente', 'aprobada', 'rechazada', 'anulada', 'error');

create table public.tips (
  id               uuid primary key default gen_random_uuid(),
  reference        text unique not null,             -- referencia enviada a Wompi
  client_id        uuid not null references public.profiles (id),
  waiter_id        uuid not null references public.waiters (id),
  restaurant_id    uuid references public.restaurants (id),
  amount_cents     bigint not null check (amount_cents >= 200000),  -- mínimo $2.000 COP
  fee_cents        bigint not null default 0,         -- comisión Propi
  net_cents        bigint generated always as (amount_cents - fee_cents) stored,
  rating           smallint check (rating between 1 and 5),
  comment          text check (char_length(comment) <= 280),
  status           public.tip_status not null default 'pendiente',
  wompi_tx_id      text,
  payment_method   text,
  created_at       timestamptz not null default now(),
  paid_at          timestamptz
);
create index tips_waiter_idx on public.tips (waiter_id, status, created_at desc);
create index tips_client_idx on public.tips (client_id, created_at desc);

-- ---------- Retiros del mesero ----------
create type public.withdrawal_status as enum ('solicitado', 'pagado', 'rechazado');

create table public.withdrawals (
  id            uuid primary key default gen_random_uuid(),
  waiter_id     uuid not null references public.waiters (id),
  amount_cents  bigint not null check (amount_cents > 0),
  status        public.withdrawal_status not null default 'solicitado',
  created_at    timestamptz not null default now(),
  processed_at  timestamptz
);

-- =====================================================================
-- Vistas y funciones
-- =====================================================================

-- Distancia en metros (Haversine) — suficiente para esta escala, sin PostGIS
create function public.distance_m(lat1 double precision, lng1 double precision,
                                  lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 2 * 6371000 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ))
$$;

-- Perfil público del mesero con estadísticas (sin datos de pago)
create view public.waiter_public with (security_invoker = false) as
select
  w.id, w.handle, w.bio, w.verified, w.created_at,
  p.full_name, p.avatar_url,
  r.id   as restaurant_id,
  r.name as restaurant_name,
  coalesce(s.tips_count, 0)                    as tips_count,
  coalesce(round(s.avg_rating::numeric, 1), 0) as avg_rating,
  coalesce(s.reviews_count, 0)                 as reviews_count,
  coalesce(s.recommend_pct, 0)                 as recommend_pct
from public.waiters w
join public.profiles p on p.id = w.id
left join public.restaurants r on r.id = w.restaurant_id
left join lateral (
  select count(*)                                       as tips_count,
         avg(t.rating)                                  as avg_rating,
         count(t.rating)                                as reviews_count,
         round(100.0 * count(*) filter (where t.rating >= 4) / nullif(count(t.rating), 0)) as recommend_pct
  from public.tips t
  where t.waiter_id = w.id and t.status = 'aprobada'
) s on true;

-- Reseñas públicas (solo de propinas pagadas, con nombre abreviado del cliente)
create view public.waiter_reviews with (security_invoker = false) as
select
  t.id, t.waiter_id, t.rating, t.comment, t.paid_at,
  split_part(p.full_name, ' ', 1) ||
    case when split_part(p.full_name, ' ', 2) <> '' then ' ' || left(split_part(p.full_name, ' ', 2), 1) || '.' else '' end
    as client_name
from public.tips t
join public.profiles p on p.id = t.client_id
where t.status = 'aprobada' and t.rating is not null;

-- Saldo del mesero = propinas aprobadas (neto) − retiros no rechazados
create function public.my_balance() returns table (
  available_cents bigint, today_cents bigint, today_count bigint, week_cents bigint
) language sql stable security definer set search_path = public as $$
  select
    coalesce((select sum(net_cents) from tips where waiter_id = auth.uid() and status = 'aprobada'), 0)
      - coalesce((select sum(amount_cents) from withdrawals where waiter_id = auth.uid() and status <> 'rechazado'), 0),
    coalesce((select sum(net_cents) from tips where waiter_id = auth.uid() and status = 'aprobada'
              and paid_at >= date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota'), 0),
    (select count(*) from tips where waiter_id = auth.uid() and status = 'aprobada'
              and paid_at >= date_trunc('day', now() at time zone 'America/Bogota') at time zone 'America/Bogota'),
    coalesce((select sum(net_cents) from tips where waiter_id = auth.uid() and status = 'aprobada'
              and paid_at >= now() - interval '7 days'), 0)
$$;

-- Entrar en turno / actualizar ubicación.
-- REGLA DE PRIVACIDAD: solo se acepta si el mesero está dentro del radio de su restaurante.
create function public.update_my_location(p_lat double precision, p_lng double precision)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_rest public.restaurants;
begin
  select r.* into v_rest
  from waiters w join restaurants r on r.id = w.restaurant_id
  where w.id = auth.uid();

  if v_rest.id is null then
    return 'sin_restaurante';
  end if;

  if distance_m(p_lat, p_lng, v_rest.lat, v_rest.lng) > v_rest.radius_m then
    delete from waiter_live where waiter_id = auth.uid();   -- salió del restaurante: deja de ser visible
    return 'fuera_del_restaurante';
  end if;

  insert into waiter_live (waiter_id, restaurant_id, lat, lng, updated_at)
  values (auth.uid(), v_rest.id, p_lat, p_lng, now())
  on conflict (waiter_id) do update
    set lat = excluded.lat, lng = excluded.lng, restaurant_id = excluded.restaurant_id, updated_at = now();
  return 'ok';
end $$;

-- Salir de turno: borra la ubicación por completo
create function public.end_my_shift() returns void
language sql security definer set search_path = public as $$
  delete from waiter_live where waiter_id = auth.uid();
$$;

-- Meseros en turno cerca de un punto (ignora ubicaciones viejas de > 3 min)
create function public.nearby_waiters(p_lat double precision, p_lng double precision, p_radius_m integer default 2000)
returns table (
  id uuid, full_name text, avatar_url text, restaurant_name text,
  avg_rating numeric, reviews_count bigint, lat double precision, lng double precision, distance_m double precision
) language sql stable security definer set search_path = public as $$
  select wp.id, wp.full_name, wp.avatar_url, wp.restaurant_name,
         wp.avg_rating, wp.reviews_count, l.lat, l.lng,
         distance_m(p_lat, p_lng, l.lat, l.lng) as distance_m
  from waiter_live l
  join waiter_public wp on wp.id = l.waiter_id
  where l.updated_at > now() - interval '3 minutes'
    and distance_m(p_lat, p_lng, l.lat, l.lng) <= least(p_radius_m, 10000)
  order by 9
  limit 50
$$;

-- Limpia turnos abandonados (la app se cerró sin "salir de turno").
-- Prográmala con pg_cron cada 5 minutos (ver README).
create function public.cleanup_stale_shifts() returns void
language sql security definer set search_path = public as $$
  delete from waiter_live where updated_at < now() - interval '10 minutes';
$$;

-- =====================================================================
-- Seguridad (RLS)
-- =====================================================================
alter table public.profiles     enable row level security;
alter table public.restaurants  enable row level security;
alter table public.waiters      enable row level security;
alter table public.waiter_live  enable row level security;
alter table public.tips         enable row level security;
alter table public.withdrawals  enable row level security;

-- profiles: cada quien ve y edita el suyo (los datos públicos salen por las vistas)
create policy "perfil propio: leer"   on public.profiles for select using (id = auth.uid());
create policy "perfil propio: editar" on public.profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- restaurants: todos los usuarios con sesión pueden verlos
create policy "restaurantes: leer" on public.restaurants for select to authenticated using (true);
-- Un mesero puede registrar su restaurante si aún no existe (revísalos desde el panel de Supabase)
create policy "restaurantes: crear" on public.restaurants for insert to authenticated with check (created_by = auth.uid());

-- waiters: el mesero crea y edita su fila (no puede auto-verificarse: ver trigger abajo)
create policy "mesero: leer propio"   on public.waiters for select using (id = auth.uid());
create policy "mesero: crear propio"  on public.waiters for insert with check (id = auth.uid());
create policy "mesero: editar propio" on public.waiters for update using (id = auth.uid()) with check (id = auth.uid());

create function public.protect_waiter_verified() returns trigger language plpgsql as $$
begin
  if auth.role() <> 'service_role' then
    new.verified := coalesce(old.verified, false);
  end if;
  return new;
end $$;
create trigger waiters_protect_verified before insert or update on public.waiters
  for each row execute function public.protect_waiter_verified();

-- waiter_live: lectura para usuarios con sesión (para el mapa y el tiempo real);
-- la escritura solo ocurre a través de update_my_location / end_my_shift.
create policy "ubicaciones: leer" on public.waiter_live for select to authenticated using (true);

-- tips: el cliente ve las suyas, el mesero las que recibió. Se crean SOLO desde la Edge Function.
create policy "propinas: leer propias" on public.tips for select
  using (client_id = auth.uid() or waiter_id = auth.uid());

-- withdrawals: el mesero ve y solicita los suyos
create policy "retiros: leer propios" on public.withdrawals for select using (waiter_id = auth.uid());

create function public.request_withdrawal(p_amount_cents bigint) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_available bigint; v_id uuid;
begin
  select available_cents into v_available from my_balance();
  if p_amount_cents <= 0 or p_amount_cents > v_available then
    raise exception 'Saldo insuficiente';
  end if;
  insert into withdrawals (waiter_id, amount_cents) values (auth.uid(), p_amount_cents) returning id into v_id;
  return v_id;
end $$;

-- Permisos de las vistas y funciones
grant select on public.waiter_public, public.waiter_reviews to authenticated;
revoke execute on function public.cleanup_stale_shifts() from public, anon, authenticated;

-- Tiempo real: el mapa escucha los cambios de ubicación y la app escucha el estado de su propina
alter publication supabase_realtime add table public.waiter_live;
alter publication supabase_realtime add table public.tips;

-- Nada de esto es para visitantes sin sesión
revoke select on public.waiter_public, public.waiter_reviews from anon;
revoke execute on function public.nearby_waiters(double precision, double precision, integer) from anon;
revoke execute on function public.update_my_location(double precision, double precision) from anon;
revoke execute on function public.end_my_shift() from anon;
revoke execute on function public.my_balance() from anon;
revoke execute on function public.request_withdrawal(bigint) from anon;
