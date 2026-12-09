alter table public.lk_products
  add column brand_id text check (brand_id ~ '^[a-z0-9][a-z0-9-]{0,35}$');

update public.lk_shop_settings
set content = '{
  "defaultTheme":"light",
  "storefrontBrands":[
    {"id":"nike","name":"Nike","image":"/media/marcas/nike.svg","visible":true},
    {"id":"adidas","name":"Adidas","image":"/media/marcas/adidas.svg","visible":true}
  ]
}'::jsonb || content || case when coalesce(content->>'footerInstagram', '') = ''
  then '{"footerInstagram":"lk.outlet_00"}'::jsonb else '{}'::jsonb end,
  revision = revision + case when content = '{}'::jsonb then 0 else 1 end
where id = 1;

-- The initial assignments reflect visible marks in the imported photos.
update public.lk_products set brand_id = 'nike'
where brand_id is null and id in ('p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p10', 'p13', 'p14', 'p21', 'p22', 'p23', 'p24', 'p27', 'p28', 'p29', 'p30', 'p31', 'p32', 'p33', 'p34', 'p36', 'p37', 'p38', 'p40', 'p41', 'p42', 'p43', 'p44', 'p45', 'p46', 'p47', 'p49', 'p51', 'p53', 'p54', 'p55', 'p56', 'p57', 'p58', 'p59', 'p60', 'p61', 'p63', 'p64', 'p65', 'p66', 'p67', 'p68', 'p69');

update public.lk_products set brand_id = 'adidas'
where brand_id is null and id in ('p9', 'p11', 'p12', 'p16', 'p17', 'p18', 'p48', 'p70', 'p71', 'p72', 'p73', 'p74', 'p75', 'p76', 'p77');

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
        'images', p.images, 'sizes', p.sizes, 'tags', p.tags,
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

create or replace function public.lk_save_shop(p_revision integer, p_content jsonb, p_whatsapp text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_revision integer;
  configured_payments jsonb := p_content->'payments';
  configured_brands jsonb := p_content->'storefrontBrands';
begin
  if coalesce(jsonb_typeof(p_content), '') <> 'object'
    or coalesce(jsonb_typeof(configured_payments), '') <> 'array'
    or configured_payments = '[]'::jsonb
    or not (configured_payments <@ '["Pix","Dinheiro na entrega","Cartão","Cartão de crédito na entrega","Cartão de débito na entrega"]'::jsonb)
    or p_content ?| array['whatsapp','phone','password','secret'] then
    raise exception 'Confira as configurações da loja e selecione uma forma de pagamento.';
  end if;

  if configured_brands is not null then
    if jsonb_typeof(configured_brands) <> 'array' then
      raise exception 'Confira a lista de marcas.';
    end if;
    if jsonb_array_length(configured_brands) > 20 or exists (
      select 1 from jsonb_array_elements(configured_brands) as item(brand)
      where jsonb_typeof(brand) <> 'object'
        or jsonb_typeof(brand->'id') is distinct from 'string'
        or coalesce(brand->>'id', '') !~ '^[a-z0-9][a-z0-9-]{0,35}$'
        or jsonb_typeof(brand->'name') is distinct from 'string'
        or char_length(trim(coalesce(brand->>'name', ''))) not between 1 and 48
        or jsonb_typeof(brand->'image') is distinct from 'string'
        or jsonb_typeof(brand->'visible') is distinct from 'boolean'
    ) or exists (
      select 1 from jsonb_array_elements(configured_brands) as item(brand)
      group by brand->>'id' having count(*) > 1
    ) then
      raise exception 'Confira a lista de marcas.';
    end if;
  end if;

  if p_content ? 'defaultTheme' and coalesce(p_content->>'defaultTheme', '') not in ('light', 'dark') then
    raise exception 'Selecione um tema válido.';
  end if;

  update public.lk_shop_settings set content = p_content, revision = revision + 1
  where id = 1 and revision = p_revision
  returning revision into new_revision;
  if not found then
    raise exception 'Não foi possível salvar. Reabra o painel para carregar a configuração atual.';
  end if;

  update public.lk_shop_contact set whatsapp = nullif(p_whatsapp, '') where id = 1;
  if not found then
    raise exception 'Sem permissão para salvar o contato.';
  end if;
  return new_revision;
end
$$;
