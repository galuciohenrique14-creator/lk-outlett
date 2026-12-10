create schema lk_security;
revoke all on schema lk_security from public, anon, authenticated;
grant usage on schema lk_security to service_role;

create table lk_security.checkout_quota (
  bucket timestamptz not null,
  fingerprint text not null,
  accepted_orders integer not null check (accepted_orders > 0),
  primary key (bucket, fingerprint)
);

alter table lk_security.checkout_quota enable row level security;
revoke all on lk_security.checkout_quota from public, anon, authenticated;
grant select, insert, update, delete on lk_security.checkout_quota to service_role;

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
  delivery_customer jsonb := p_customer - array['include_delivery', 'checkout_rate_key'];
  rate_key text := p_customer->>'checkout_rate_key';
  quota_bucket timestamptz;
  quota_count integer;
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
    if coalesce(rate_key, '') ~ '^[a-f0-9]{64}$' then
      quota_bucket := date_bin(interval '15 minutes', now(), '2000-01-01 00:00:00+00'::timestamptz);
      delete from lk_security.checkout_quota where bucket < quota_bucket;
      insert into lk_security.checkout_quota as quota (bucket, fingerprint, accepted_orders)
        values (quota_bucket, rate_key, 1)
        on conflict (bucket, fingerprint) do update set accepted_orders = quota.accepted_orders + 1
        returning accepted_orders into quota_count;
      if quota_count > 18 then
        raise exception 'Limite de pedidos atingido. Tente novamente em alguns minutos.';
      end if;
    end if;
    insert into public.lk_orders (request_id, customer, payment, items, coupon, subtotal, discount)
      values (p_request_id, delivery_customer, p_payment, quote->'items', nullif(p_coupon, ''),
        (quote->>'subtotal')::integer, (quote->>'discount')::integer)
      returning * into saved;
  elsif saved.customer is distinct from delivery_customer or saved.payment is distinct from p_payment
      or saved.coupon is distinct from nullif(p_coupon, '') then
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

create or replace function public.lk_storefront()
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
        'modalities', p.modalities, 'brand_id', p.brand_id, 'price', p.price, 'old_price', p.old_price,
        'images', p.images, 'kind', p.kind, 'sizes', p.sizes, 'clothing_sizes', p.clothing_sizes,
        'tags', p.tags,
        'featured', p.featured, 'in_stock', p.stock > 0
      ) order by p.featured desc, p.position, p.id)
      from public.lk_products p where p.active
    ), '[]'::jsonb),
    'whatsapp_number', (select whatsapp from public.lk_shop_contact where id = 1),
    'shop', jsonb_build_object('content', coalesce((
      select jsonb_object_agg(entry.key, case when entry.key = 'storefrontBrands' then (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', brand.value->>'id', 'name', brand.value->>'name',
          'image', brand.value->>'image', 'visible', brand.value->'visible'
        ) order by brand.position), '[]'::jsonb)
        from jsonb_array_elements(case when jsonb_typeof(entry.value) = 'array'
          then entry.value else '[]'::jsonb end) with ordinality brand(value, position)
        where brand.value->'visible' = 'true'::jsonb
      ) else entry.value end)
      from public.lk_shop_settings s
      cross join lateral jsonb_each(s.content) entry
      where s.id = 1 and entry.key in (
        'brandFirst','brandLast','logo','accent','footerText','footerLocation','footerHours','footerInstagram',
        'footerStoreHeading','footerContactHeading','footerPaymentHeading','footerTopLabel',
        'navStoreLabel','navCategoriesLabel','siteSubtitle','defaultTheme','showFooter',
        'showBrands','brandSectionTitle','storefrontBrands','showInstagram','instagramText','instagramButton',
        'showSearch','showQuickView','showFavorites','showModalities','showHero',
        'heroTopLeft','heroTopRight','heroWordmark','heroTitle','heroEmphasis',
        'heroDescription','heroImage','heroAlt','heroButton',
        'showClothingHero','clothingHeroImage','showChristmasHero','christmasHeroImage',
        'christmasHeroTitle','christmasHeroEmphasis','christmasHeroDescription','showBenefits','benefits',
        'catalogEyebrow','catalogTitle','catalogPageSize','showPriceFilter',
        'showCollection','collectionTitle','collectionIds','showRelated','showShare',
        'favoritesTitle','cartTitle','acceptOrders','pausedText','deliveryNote',
        'payments','whatsappEnabled'
      )
    ), '{}'::jsonb))
  );
$$;
