create table public.lk_shop_settings (
  id smallint primary key default 1 check (id = 1),
  revision integer not null default 0,
  content jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object')
);

create table public.lk_shop_contact (
  id smallint primary key default 1 check (id = 1),
  whatsapp text check (whatsapp ~ '^55[0-9]{10,11}$')
);

insert into public.lk_shop_settings (id) values (1);
insert into public.lk_shop_contact (id) values (1);

alter table public.lk_shop_settings enable row level security;
alter table public.lk_shop_contact enable row level security;
revoke all on public.lk_shop_settings, public.lk_shop_contact from public, anon, authenticated;
grant select on public.lk_shop_settings to anon, authenticated, service_role;
grant update (content, revision) on public.lk_shop_settings to authenticated;
grant select on public.lk_shop_contact to authenticated, service_role;
grant update (whatsapp) on public.lk_shop_contact to authenticated;

create policy "Public reads storefront settings"
  on public.lk_shop_settings for select to anon, authenticated using (true);
create policy "Store admin updates storefront settings"
  on public.lk_shop_settings for update to authenticated
  using ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true')
  with check ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true');
create policy "Store admin reads WhatsApp"
  on public.lk_shop_contact for select to authenticated
  using ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true');
create policy "Store admin updates WhatsApp"
  on public.lk_shop_contact for update to authenticated
  using ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true')
  with check ((select auth.jwt()->'app_metadata'->>'lk_admin') = 'true');

create function public.lk_save_shop(p_revision integer, p_content jsonb, p_whatsapp text)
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
    or not (configured_payments <@ '["Pix","Dinheiro na entrega","Cartão de crédito na entrega","Cartão de débito na entrega"]'::jsonb)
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

revoke execute on function public.lk_save_shop(integer,jsonb,text) from public, anon, authenticated;
grant execute on function public.lk_save_shop(integer,jsonb,text) to authenticated;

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
