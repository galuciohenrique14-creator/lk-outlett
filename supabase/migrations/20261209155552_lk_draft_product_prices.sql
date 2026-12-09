alter table public.lk_products
  alter column price drop not null,
  add constraint lk_products_price_required_to_publish
    check (price is not null or (not active and old_price is null));
