alter table public.lk_products
  add column clothing_colors text[] not null default '{}',
  add constraint lk_products_clothing_colors_check check (
    cardinality(clothing_colors) = 0 or (
      kind = 'clothing'
      and array_ndims(clothing_colors) = 1
      and cardinality(clothing_colors) <= 20
      and array_position(clothing_colors, null::text) is null
      and array_position(clothing_colors, '') is null
    )
  );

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
    select l.id, l.size, l.color, sum(l.quantity)::integer as quantity,
      sum(sum(l.quantity)) over (partition by l.id) as product_quantity,
      p.name, p.price, p.images[1] as photo, p.stock, p.sizes, p.clothing_sizes, p.clothing_colors, p.kind
    from jsonb_to_recordset(p_items) as l(id text, size jsonb, color text, quantity integer)
    left join public.lk_products p on p.id = l.id and p.active
    group by l.id, l.size, l.color, p.id
    order by l.id, l.size, l.color
  loop
    if entry.name is null or entry.size is null or entry.quantity is null or entry.quantity not between 1 and 20
        or not coalesce((case when entry.kind = 'clothing' then to_jsonb(entry.clothing_sizes)
          else to_jsonb(entry.sizes) end) @> jsonb_build_array(entry.size), false) or entry.product_quantity > entry.stock then
      raise exception 'A disponibilidade mudou. Confira o tamanho e a quantidade na sua sacola.';
    end if;
    if (cardinality(entry.clothing_colors) = 0 and entry.color is not null)
        or (cardinality(entry.clothing_colors) > 0 and (entry.color is null or not (entry.color = any(entry.clothing_colors)))) then
      raise exception 'A cor selecionada não está disponível. Confira a cor na sua sacola.';
    end if;
    subtotal_amount := subtotal_amount + entry.price * entry.quantity;
    line_items := line_items || jsonb_build_array(jsonb_build_object(
      'id', entry.id, 'size', entry.size, 'quantity', entry.quantity, 'name', entry.name,
      'price', entry.price, 'photo', entry.photo
    ) || case when entry.color is null then '{}'::jsonb else jsonb_build_object('color', entry.color) end);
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
        'clothing_colors', p.clothing_colors, 'tags', p.tags,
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
      ) when entry.key in ('faq', 'shortLinks') then (
        select coalesce(jsonb_agg(case when entry.key = 'faq' then jsonb_build_object(
          'question', item.value->'question', 'answer', item.value->'answer'
        ) else jsonb_build_object(
          'label', item.value->'label', 'slug', item.value->'slug', 'destination', item.value->'destination'
        ) end order by item.position), '[]'::jsonb)
        from jsonb_array_elements(case when jsonb_typeof(entry.value) = 'array'
          then entry.value else '[]'::jsonb end) with ordinality item(value, position)
        where jsonb_typeof(item.value) = 'object' and item.position <= case when entry.key = 'faq' then 5 else 8 end
      ) when entry.key = 'analyticsId' and coalesce(entry.value #>> '{}', '') !~ '^G-[A-Z0-9]{5,20}$'
        then to_jsonb(''::text)
      else entry.value end)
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
        'payments','whatsappEnabled',
        'showCases','caseTitle','faqTitle','faq','shortLinks','analyticsId'
      )
    ), '{}'::jsonb))
  );
$$;
