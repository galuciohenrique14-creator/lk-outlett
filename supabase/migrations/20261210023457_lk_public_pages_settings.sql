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
