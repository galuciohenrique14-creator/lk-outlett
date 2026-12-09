alter table public.lk_products
  add column kind text not null default 'footwear',
  add column clothing_sizes text[] not null default '{}',
  drop constraint lk_products_sizes_check,
  add constraint lk_products_department_sizes_check check (
    (kind = 'footwear' and cardinality(sizes) > 0
      and sizes <@ array[33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48]
      and cardinality(clothing_sizes) = 0)
    or
    (kind = 'clothing' and cardinality(sizes) = 0 and cardinality(modalities) = 0
      and cardinality(clothing_sizes) between 1 and 20
      and array_to_json(clothing_sizes)::text ~ '^\["[A-Z0-9]([A-Z0-9 -]{0,10}[A-Z0-9])?"(,"[A-Z0-9]([A-Z0-9 -]{0,10}[A-Z0-9])?"){0,19}\]$')
  );

-- Refresh the previous default copy while preserving edits made in the panel.
update public.lk_shop_settings shop
set content = shop.content || changed.fields, revision = shop.revision + 1
from (
  select jsonb_object_agg(defaults.key, defaults.current_value) as fields
  from public.lk_shop_settings s
  cross join (values
    ('siteSubtitle', '"Chuteiras & Sneakers"'::jsonb, '"Roupas e Calçados"'::jsonb),
    ('heroTopLeft', '"Futsal & Society"'::jsonb, '"Roupas & calçados"'::jsonb),
    ('heroTopRight', '"Chuteiras selecionadas"'::jsonb, '"Coleção LK OUTLET"'::jsonb),
    ('heroTitle', '"Jogue com"'::jsonb, '"Vista sua"'::jsonb),
    ('heroDescription', '"Do futsal ao society.\nEncontre seu próximo par."'::jsonb, '"Peças para o dia a dia e calçados para o seu jogo."'::jsonb),
    ('benefits', '["Futsal e society","Numeração 36–43","Pedidos pelo WhatsApp"]'::jsonb, '["Roupas e calçados","Tamanhos por produto","Pedidos pelo WhatsApp"]'::jsonb),
    ('catalogTitle', '"Chuteiras em destaque"'::jsonb, '"Roupas e calçados"'::jsonb)
  ) as defaults(key, previous_value, current_value)
  where s.id = 1 and s.content->defaults.key = defaults.previous_value
) changed
where shop.id = 1 and changed.fields is not null;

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
      p.name, p.price, p.images[1] as photo, p.stock, p.sizes, p.clothing_sizes, p.kind
    from jsonb_to_recordset(p_items) as l(id text, size jsonb, quantity integer)
    left join public.lk_products p on p.id = l.id and p.active
    group by l.id, l.size, p.id
    order by l.id, l.size
  loop
    if entry.name is null or entry.size is null or entry.quantity is null or entry.quantity not between 1 and 20
        or not coalesce((case when entry.kind = 'clothing' then to_jsonb(entry.clothing_sizes)
          else to_jsonb(entry.sizes) end) @> jsonb_build_array(entry.size), false) or entry.product_quantity > entry.stock then
      raise exception 'A disponibilidade mudou. Confira o tamanho e a quantidade na sua sacola.';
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
          where id = line.id and active and stock >= line.quantity and (case when kind = 'clothing' then to_jsonb(clothing_sizes)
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
        'heroDescription','heroImage','heroAlt','heroButton','showBenefits','benefits',
        'catalogEyebrow','catalogTitle','catalogPageSize','showPriceFilter',
        'showCollection','collectionTitle','collectionIds','showRelated','showShare',
        'favoritesTitle','cartTitle','acceptOrders','pausedText','deliveryNote',
        'payments','whatsappEnabled'
      )
    ), '{}'::jsonb))
  );
$$;
