revoke select on public.lk_products, public.lk_shop_settings from anon;
drop policy "Read active products and manage as admin" on public.lk_products;
create policy "Admin reads inventory" on public.lk_products for select to authenticated
  using ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true');
drop policy "Public reads storefront settings" on public.lk_shop_settings;
create policy "Admin reads storefront settings" on public.lk_shop_settings for select to authenticated
  using ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true');

create function public.lk_storefront()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'description', p.description, 'category', p.category,
        'modalities', p.modalities, 'price', p.price, 'old_price', p.old_price,
        'images', p.images, 'sizes', p.sizes, 'tags', p.tags,
        'featured', p.featured, 'in_stock', p.stock > 0
      ) order by p.featured desc, p.position, p.id)
      from public.lk_products p where p.active
    ), '[]'::jsonb),
    'shop', jsonb_build_object('content', coalesce((
      select jsonb_object_agg(entry.key, entry.value)
      from public.lk_shop_settings s
      cross join lateral jsonb_each(s.content) entry
      where s.id = 1 and entry.key in (
        'brandFirst','brandLast','logo','accent','footerText',
        'showSearch','showQuickView','showFavorites','showModalities','showHero',
        'heroTopLeft','heroTopRight','heroWordmark','heroTitle','heroEmphasis',
        'heroDescription','heroImage','heroAlt','heroButton','showBenefits','benefits',
        'catalogEyebrow','catalogTitle','catalogPageSize','showPriceFilter',
        'showCollection','collectionTitle','collectionIds','showRelated','showShare',
        'favoritesTitle','cartTitle','acceptOrders','pausedText','deliveryNote',
        'payments','whatsappEnabled'
      )
    ), '{}'::jsonb))
  );
$$;
revoke execute on function public.lk_storefront() from public, anon, authenticated;
grant execute on function public.lk_storefront() to service_role;

revoke delete on public.lk_products, public.lk_coupons, public.lk_orders from service_role;
revoke select on public.lk_orders from authenticated;
grant select (id, created_at, status, customer, payment, items, coupon, subtotal, discount, total)
  on public.lk_orders to authenticated;

create index lk_products_storefront_order_idx on public.lk_products (featured desc, position, id) where active;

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
      values (p_request_id, p_customer, p_payment, quote->'items', nullif(p_coupon, ''),
        (quote->>'subtotal')::integer, (quote->>'discount')::integer)
      returning * into saved;
  elsif saved.customer->>'phone' <> p_customer->>'phone' then
    raise exception 'Identificador de pedido inválido.';
  end if;
  return jsonb_build_object('id', saved.id, 'items', saved.items,
    'subtotal', saved.subtotal, 'discount', saved.discount, 'total', saved.total,
    'whatsapp_enabled', settings->'whatsappEnabled' is distinct from 'false'::jsonb,
    'whatsapp_number', contact);
end
$$;

