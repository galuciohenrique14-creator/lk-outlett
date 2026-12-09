alter table public.lk_orders drop constraint lk_orders_payment_check;
alter table public.lk_orders add constraint lk_orders_payment_check
  check (payment in ('Pix','Dinheiro na entrega','Cartão','Cartão de crédito na entrega','Cartão de débito na entrega'));

-- Update the original defaults while retaining custom branding and payment settings.
update public.lk_shop_settings
set content = content || '{"accent":"#e5e7eb"}'::jsonb, revision = revision + 1
where id = 1 and content->>'accent' = '#e6fa68';

update public.lk_shop_settings
set content = content || '{"logo":"/media/lk-outlet-logo.jpg"}'::jsonb, revision = revision + 1
where id = 1 and content->>'logo' = '';

update public.lk_shop_settings
set content = content || '{"footerText":"Estilo que veste sua essência."}'::jsonb, revision = revision + 1
where id = 1 and content->>'footerText' = 'Chuteiras para jogar com identidade.';

update public.lk_shop_settings
set content = content || '{"payments":["Pix","Dinheiro na entrega","Cartão"]}'::jsonb, revision = revision + 1
where id = 1 and content->'payments' =
  '["Pix","Dinheiro na entrega","Cartão de crédito na entrega","Cartão de débito na entrega"]'::jsonb;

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
        'modalities', p.modalities, 'price', p.price, 'old_price', p.old_price,
        'images', p.images, 'sizes', p.sizes, 'tags', p.tags,
        'featured', p.featured, 'in_stock', p.stock > 0
      ) order by p.featured desc, p.position, p.id)
      from public.lk_products p where p.active
    ), '[]'::jsonb),
    'whatsapp_number', (select whatsapp from public.lk_shop_contact where id = 1),
    'shop', jsonb_build_object('content', coalesce((
      select jsonb_object_agg(entry.key, entry.value)
      from public.lk_shop_settings s
      cross join lateral jsonb_each(s.content) entry
      where s.id = 1 and entry.key in (
        'brandFirst','brandLast','logo','accent','footerText','footerLocation','footerHours','footerInstagram',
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
begin
  if coalesce(jsonb_typeof(p_content), '') <> 'object'
    or coalesce(jsonb_typeof(configured_payments), '') <> 'array'
    or configured_payments = '[]'::jsonb
    or not (configured_payments <@ '["Pix","Dinheiro na entrega","Cartão","Cartão de crédito na entrega","Cartão de débito na entrega"]'::jsonb)
    or p_content ?| array['whatsapp','phone','password','secret'] then
    raise exception 'Confira as configurações da loja e selecione uma forma de pagamento.';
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
    'payment', saved.payment, 'subtotal', saved.subtotal, 'discount', saved.discount, 'total', saved.total,
    'whatsapp_enabled', settings->'whatsappEnabled' is distinct from 'false'::jsonb,
    'whatsapp_number', contact);
end
$$;
