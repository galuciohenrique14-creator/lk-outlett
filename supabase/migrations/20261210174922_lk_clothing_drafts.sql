alter table public.lk_products
  drop constraint lk_products_department_sizes_check,
  add constraint lk_products_department_sizes_check check (
    (kind = 'footwear' and cardinality(sizes) > 0
      and sizes <@ array[33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48]
      and cardinality(clothing_sizes) = 0)
    or
    (kind = 'clothing' and cardinality(sizes) = 0 and cardinality(modalities) = 0
      and (
        (not active and cardinality(clothing_sizes) = 0)
        or (cardinality(clothing_sizes) between 1 and 20
          and array_to_json(clothing_sizes)::text ~ '^\["[A-Z0-9]([A-Z0-9 -]{0,10}[A-Z0-9])?"(,"[A-Z0-9]([A-Z0-9 -]{0,10}[A-Z0-9])?"){0,19}\]$')
      ))
  );

insert into public.lk_products (
  id, name, description, category, kind, modalities, price, images, sizes, clothing_sizes, stock, active, featured, position
)
select id, name,
  'Foto de referência. Confirme o modelo da loja e preencha preço, tamanhos e estoque antes de publicar. Fonte da foto: ' || source,
  category, 'clothing', '{}'::text[], null, array[photo], '{}'::integer[], '{}'::text[], 0, false, false, position
from (values
  ('lk-ref-camiseta-lisa-branca', 'Camiseta lisa branca', 'Camisetas',
    '/media/catalogo/referencias/camiseta-lisa-branca.webp',
    'Marina Podrez / Pexels (https://www.pexels.com/photo/white-t-shirt-hanging-on-a-rack-11671964/).', 1100),
  ('lk-ref-camisa-branca-casual', 'Camisa casual branca', 'Camisas',
    '/media/catalogo/referencias/camisa-branca-casual.webp',
    'Jonathan Borba / Pexels (https://www.pexels.com/photo/minimalist-white-shirt-hanging-on-hanger-28576622/).', 1101),
  ('lk-ref-calca-jeans-azul', 'Calça jeans azul', 'Calças',
    '/media/categorias/calcas.webp',
    'Castorly Stock / Pexels (https://www.pexels.com/photo/folded-denim-jeans-4109797/).', 1102),
  ('lk-ref-calca-cargo', 'Calça cargo', 'Calças',
    '/media/catalogo/referencias/calca-cargo-bege.webp',
    'Maria Merino herrero / Pexels (https://www.pexels.com/photo/model-in-beige-jacket-and-cargo-pants-20520506/).', 1103),
  ('lk-ref-bermuda-cargo-caqui', 'Bermuda cargo cáqui', 'Bermudas',
    '/media/categorias/bermudas.webp',
    'Punker1999 / Wikimedia Commons (https://commons.wikimedia.org/wiki/File:Cargo_shorts.jpg), CC0.', 1104),
  ('lk-ref-bermuda-casual-bege', 'Bermuda casual bege', 'Bermudas',
    '/media/catalogo/referencias/bermuda-casual-bege.webp',
    'Rosalie Gdy / Unsplash (https://unsplash.com/photos/person-in-casual-summer-clothing-Nz0_EDCVUcE).', 1105)
) as drafts(id, name, category, photo, source, position)
on conflict (id) do nothing;
