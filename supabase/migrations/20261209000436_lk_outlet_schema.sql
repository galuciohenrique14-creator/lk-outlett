create table public.lk_products (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  name text not null check (length(name) between 2 and 120),
  description text not null default '',
  category text not null default 'Chuteiras',
  modalities text[] not null default array['Futsal','Society'],
  price integer not null check (price between 1 and 10000000),
  old_price integer check (old_price > price),
  images text[] not null default '{}',
  sizes integer[] not null default array[36,37,38,39,40,41,42,43]
    check (cardinality(sizes) > 0 and sizes <@ array[33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48]),
  stock integer not null default 0 check (stock between 0 and 100000),
  tags text[] not null default '{}',
  active boolean not null default true,
  featured boolean not null default false,
  position integer not null default 1000
);

create table public.lk_coupons (
  code text primary key check (code ~ '^[A-Z0-9_-]{2,32}$'),
  discount_percent integer not null check (discount_percent between 1 and 100),
  expires_at timestamptz,
  active boolean not null default true
);

create table public.lk_orders (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  created_at timestamptz not null default now(),
  status text not null default 'recebido' check (status in ('recebido','confirmado','enviado','entregue','cancelado')),
  customer jsonb not null,
  payment text not null check (payment in ('Pix','Dinheiro na entrega','Cartão de crédito na entrega','Cartão de débito na entrega')),
  items jsonb not null,
  coupon text,
  subtotal integer not null check (subtotal > 0),
  discount integer not null check (discount between 0 and subtotal),
  total integer generated always as (subtotal - discount) stored
);
create index lk_orders_created_at_idx on public.lk_orders (created_at desc);
create index lk_orders_phone_idx on public.lk_orders ((customer->>'phone'), created_at desc);

alter table public.lk_products enable row level security;
alter table public.lk_coupons enable row level security;
alter table public.lk_orders enable row level security;

revoke all on public.lk_products, public.lk_coupons, public.lk_orders from anon, authenticated, public;
grant select on public.lk_products to anon, authenticated;
grant insert, update on public.lk_products to authenticated;
grant select, insert, update on public.lk_coupons to authenticated;
grant select on public.lk_orders to authenticated;
grant update (status) on public.lk_orders to authenticated;
grant select, insert, update, delete on public.lk_products, public.lk_coupons, public.lk_orders to service_role;

create policy "Read active products and manage as admin" on public.lk_products for select
  to anon, authenticated using (active or coalesce((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true', false));
create policy "Admin creates products" on public.lk_products for insert to authenticated
  with check ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true');
create policy "Admin updates products" on public.lk_products for update to authenticated
  using ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true')
  with check ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true');
create policy "Admin manages coupons" on public.lk_coupons for all to authenticated
  using ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true')
  with check ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true');
create policy "Admin reads orders" on public.lk_orders for select to authenticated
  using ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true');
create policy "Admin updates orders" on public.lk_orders for update to authenticated
  using ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true')
  with check ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true');

create or replace function public.lk_quote(p_items jsonb, p_coupon text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  entry record;
  line_items jsonb := '[]';
  subtotal_amount integer := 0;
  discount_amount integer := 0;
  coupon_rate integer;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'Sacola inválida.';
  end if;
  if jsonb_array_length(p_items) not between 1 and 40 then
    raise exception 'Selecione de 1 a 40 itens diferentes.';
  end if;

  for entry in
    select l.id, l.size, sum(l.quantity)::integer as quantity,
      sum(sum(l.quantity)) over (partition by l.id) as product_quantity,
      p.name, p.price, p.images[1] as photo, p.stock, p.sizes
    from jsonb_to_recordset(p_items) as l(id text, size integer, quantity integer)
    left join public.lk_products p on p.id = l.id and p.active
    group by l.id, l.size, p.id
    order by l.id, l.size
  loop
    if entry.name is null or entry.size is null or entry.quantity is null or entry.quantity not between 1 and 20
        or not (entry.size = any(entry.sizes)) or entry.product_quantity > entry.stock then
      raise exception 'A disponibilidade mudou. Confira a numeração e a quantidade na sua sacola.';
    end if;
    subtotal_amount := subtotal_amount + entry.price * entry.quantity;
    line_items := line_items || jsonb_build_array(jsonb_build_object(
      'id', entry.id, 'size', entry.size, 'quantity', entry.quantity, 'name', entry.name,
      'price', entry.price, 'photo', entry.photo
    ));
  end loop;

  if coalesce(p_coupon, '') <> '' then
    select discount_percent into coupon_rate from public.lk_coupons
      where code = p_coupon and active and (expires_at is null or expires_at > now());
    if coupon_rate is null then
      raise exception 'Cupom inválido ou expirado.';
    end if;
    discount_amount := (subtotal_amount::bigint * coupon_rate / 100)::integer;
  end if;

  return jsonb_build_object('items', line_items, 'subtotal', subtotal_amount,
    'discount', discount_amount, 'total', subtotal_amount - discount_amount);
end
$$;

create or replace function public.lk_checkout(p_request_id uuid, p_items jsonb, p_coupon text, p_customer jsonb, p_payment text)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved public.lk_orders%rowtype;
  quote jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  select * into saved from public.lk_orders where request_id = p_request_id;
  if not found then
    if (select count(*) from public.lk_orders where customer->>'phone' = p_customer->>'phone'
        and created_at > now() - interval '15 minutes') >= 5 then
      raise exception 'Limite de pedidos atingido. Tente novamente em alguns minutos.';
    end if;
    quote := public.lk_quote(p_items, p_coupon);
    insert into public.lk_orders (request_id, customer, payment, items, coupon, subtotal, discount)
      values (p_request_id, p_customer, p_payment, quote->'items', nullif(p_coupon, ''),
        (quote->>'subtotal')::integer, (quote->>'discount')::integer)
      returning * into saved;
  elsif saved.customer->>'phone' <> p_customer->>'phone' then
    raise exception 'Identificador de pedido inválido.';
  end if;
  return jsonb_build_object('id', saved.id, 'items', saved.items,
    'subtotal', saved.subtotal, 'discount', saved.discount, 'total', saved.total);
end
$$;

revoke execute on function public.lk_quote(jsonb,text),
  public.lk_checkout(uuid,jsonb,text,jsonb,text) from public, anon, authenticated;
grant execute on function public.lk_quote(jsonb,text),
  public.lk_checkout(uuid,jsonb,text,jsonb,text) to service_role;

create or replace function public.lk_order_status()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  line record;
begin
  if new.status = old.status then return new; end if;
  if not ((old.status = 'recebido' and new.status in ('confirmado','cancelado'))
    or (old.status = 'confirmado' and new.status in ('enviado','cancelado'))
    or (old.status = 'enviado' and new.status = 'entregue')) then
    raise exception 'Mudança de status inválida.';
  end if;

  if new.status = 'confirmado' or (new.status = 'cancelado' and old.status = 'confirmado') then
    for line in select id, sum(quantity)::integer as quantity, array_agg(size) as ordered_sizes
      from jsonb_to_recordset(old.items) as i(id text, size integer, quantity integer)
      group by id order by id
    loop
      if new.status = 'confirmado' then
        update public.lk_products set stock = stock - line.quantity
          where id = line.id and active and stock >= line.quantity and sizes @> line.ordered_sizes;
        if not found then raise exception 'Estoque insuficiente para confirmar este pedido.'; end if;
      else
        update public.lk_products set stock = stock + line.quantity where id = line.id;
      end if;
    end loop;
  end if;
  return new;
end
$$;

revoke execute on function public.lk_order_status() from public, anon, authenticated;
create trigger lk_order_status before update of status on public.lk_orders
  for each row execute function public.lk_order_status();

do $storage$
begin
  if to_regclass('storage.buckets') is not null and to_regclass('storage.objects') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('lk-product-images', 'lk-product-images', true, 2000000, array['image/jpeg','image/png','image/webp'])
      on conflict (id) do nothing;
    create policy "LK admin uploads product photos" on storage.objects for insert
      to authenticated with check (bucket_id = 'lk-product-images'
        and (select auth.jwt()->'app_metadata'->>'lk_admin') = 'true');
  end if;
end
$storage$;

