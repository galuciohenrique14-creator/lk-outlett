alter table public.lk_products
  add column archived_at timestamptz,
  add constraint lk_products_archive_visibility_check check (archived_at is null or not active);

create or replace function public.lk_archive_product(p_id text)
returns boolean
language sql
security invoker
set search_path = ''
as $$
  with removed as (
    update public.lk_products
    set active = false, archived_at = now()
    where id = p_id and archived_at is null
    returning id
  )
  select exists (select 1 from removed);
$$;

revoke all on function public.lk_archive_product(text) from public, anon;
grant execute on function public.lk_archive_product(text) to authenticated;

create table public.lk_catalog_revision (
  id smallint primary key check (id = 1),
  revision bigint not null default 0
);

insert into public.lk_catalog_revision (id) values (1);
alter table public.lk_catalog_revision enable row level security;
revoke all on public.lk_catalog_revision from public, anon, authenticated;
grant select on public.lk_catalog_revision to anon, authenticated, service_role;
create policy "Visitors read the catalog revision"
  on public.lk_catalog_revision for select to anon, authenticated using (id = 1);

create or replace function public.lk_mark_catalog_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.lk_catalog_revision set revision = revision + 1 where id = 1;
  return null;
end
$$;

revoke all on function public.lk_mark_catalog_changed() from public, anon, authenticated;
create trigger lk_products_catalog_changed
  after insert or update or delete on public.lk_products
  for each statement execute function public.lk_mark_catalog_changed();
create trigger lk_shop_settings_catalog_changed
  after update on public.lk_shop_settings
  for each statement execute function public.lk_mark_catalog_changed();
create trigger lk_shop_contact_catalog_changed
  after update on public.lk_shop_contact
  for each statement execute function public.lk_mark_catalog_changed();

do $publication$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables) then
    alter publication supabase_realtime add table public.lk_catalog_revision;
  end if;
end
$publication$;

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
    for line in select id, sum(quantity)::integer as quantity, jsonb_agg(size) as ordered_sizes
      from jsonb_to_recordset(old.items) as i(id text, size jsonb, quantity integer)
      group by id order by id
    loop
      if new.status = 'confirmado' then
        update public.lk_products set stock = stock - line.quantity
          where id = line.id and (active or archived_at is not null) and stock >= line.quantity and (case when kind = 'clothing' then to_jsonb(clothing_sizes)
            else to_jsonb(sizes) end) @> line.ordered_sizes;
        if not found then raise exception 'Confira o estoque e os tamanhos antes de confirmar este pedido.'; end if;
      else
        update public.lk_products set stock = stock + line.quantity where id = line.id;
      end if;
    end loop;
  end if;
  return new;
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
  settings jsonb;
  allowed_payments jsonb;
  contact text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  select content into settings from public.lk_shop_settings where id = 1;
  select whatsapp into contact from public.lk_shop_contact where id = 1;
  select * into saved from public.lk_orders where request_id = p_request_id;
  if not found then
    if settings->'acceptOrders' = 'false'::jsonb then
      raise exception 'A loja pausou novos pedidos.';
    end if;
    allowed_payments := settings->'payments';
    if allowed_payments is not null and not (allowed_payments ? p_payment) then
      raise exception 'Esta forma de pagamento saiu do ar. Atualize a página e selecione outra.';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(p_customer->>'phone', 4174));
    if (select count(*) from public.lk_orders where customer->>'phone' = p_customer->>'phone'
        and created_at > now() - interval '15 minutes') >= 5 then
      raise exception 'Limite de pedidos atingido. Tente novamente em alguns minutos.';
    end if;
    quote := public.lk_quote(p_items, p_coupon);
    insert into public.lk_orders (request_id, customer, payment, items, coupon, subtotal, discount)
      values (p_request_id, p_customer - 'include_delivery', p_payment, quote->'items', nullif(p_coupon, ''),
        (quote->>'subtotal')::integer, (quote->>'discount')::integer)
      returning * into saved;
  elsif saved.customer->>'phone' <> p_customer->>'phone' then
    raise exception 'Identificador de pedido inválido.';
  end if;
  return jsonb_build_object('id', saved.id, 'items', saved.items,
    'payment', saved.payment, 'subtotal', saved.subtotal, 'discount', saved.discount, 'total', saved.total,
    'whatsapp_enabled', settings->'whatsappEnabled' is distinct from 'false'::jsonb,
    'whatsapp_number', contact)
    || case when p_customer->'include_delivery' = 'true'::jsonb
      then jsonb_build_object('delivery', saved.customer - 'phone')
      else '{}'::jsonb end;
end
$$;
