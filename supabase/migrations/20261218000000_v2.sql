-- =====================================================================
-- Propi v2: notificaciones push, turno en segundo plano y retiros
-- =====================================================================

-- ---------- Notificaciones push (Expo) ----------
create table public.push_tokens (
  token       text primary key,                       -- ExponentPushToken[...]
  user_id     uuid not null references public.profiles (id) on delete cascade,
  platform    text check (platform in ('ios', 'android')),
  updated_at  timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
create policy "tokens: leer propios" on public.push_tokens for select using (user_id = auth.uid());

-- Un mismo celular puede cambiar de cuenta: el token pasa al usuario actual
create function public.register_push_token(p_token text, p_platform text) returns void
language sql security definer set search_path = public as $$
  insert into push_tokens (token, user_id, platform, updated_at)
  values (p_token, auth.uid(), p_platform, now())
  on conflict (token) do update set user_id = auth.uid(), platform = excluded.platform, updated_at = now();
$$;

create function public.unregister_push_token(p_token text) returns void
language sql security definer set search_path = public as $$
  delete from push_tokens where token = p_token and user_id = auth.uid();
$$;

-- ---------- Turno en segundo plano ----------
-- Con el celular bloqueado, iOS solo envía ubicación cuando hay movimiento.
-- Damos 10 minutos de margen antes de sacar a alguien del mapa, y limpiamos a los 15.
create or replace function public.nearby_waiters(p_lat double precision, p_lng double precision, p_radius_m integer default 2000)
returns table (
  id uuid, full_name text, avatar_url text, restaurant_name text,
  avg_rating numeric, reviews_count bigint, lat double precision, lng double precision, distance_m double precision
) language sql stable security definer set search_path = public as $$
  select wp.id, wp.full_name, wp.avatar_url, wp.restaurant_name,
         wp.avg_rating, wp.reviews_count, l.lat, l.lng,
         distance_m(p_lat, p_lng, l.lat, l.lng) as distance_m
  from waiter_live l
  join waiter_public wp on wp.id = l.waiter_id
  where l.updated_at > now() - interval '10 minutes'
    and distance_m(p_lat, p_lng, l.lat, l.lng) <= least(p_radius_m, 10000)
  order by 9
  limit 50
$$;

create or replace function public.cleanup_stale_shifts() returns void
language sql security definer set search_path = public as $$
  delete from waiter_live where updated_at < now() - interval '15 minutes';
$$;

-- ---------- Retiros ----------
-- Guardamos a dónde se pidió el dinero en el momento de la solicitud
-- (si el mesero cambia su cuenta después, el retiro ya pedido no cambia).
alter table public.withdrawals
  add column payout_method  text,
  add column payout_account text,
  add column note           text;

create or replace function public.request_withdrawal(p_amount_cents bigint) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_available bigint;
  v_w waiters;
  v_id uuid;
begin
  select * into v_w from waiters where id = auth.uid();
  if v_w.id is null then raise exception 'No tienes perfil de mesero'; end if;
  if v_w.payout_account is null or v_w.payout_method is null then
    raise exception 'Agrega tu cuenta para recibir el dinero';
  end if;
  if p_amount_cents < 1000000 then raise exception 'El retiro mínimo es $10.000'; end if;

  -- Evita dos retiros simultáneos que gasten el mismo saldo
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  select available_cents into v_available from my_balance();
  if p_amount_cents > v_available then raise exception 'Saldo insuficiente'; end if;

  insert into withdrawals (waiter_id, amount_cents, payout_method, payout_account)
  values (auth.uid(), p_amount_cents, v_w.payout_method, v_w.payout_account)
  returning id into v_id;
  return v_id;
end $$;

revoke execute on function public.register_push_token(text, text) from anon;
revoke execute on function public.unregister_push_token(text) from anon;

-- El mesero ve en vivo cuando su retiro se paga
alter publication supabase_realtime add table public.withdrawals;
