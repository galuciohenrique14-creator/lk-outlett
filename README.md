# LK OUTLET

Loja de roupas e calçados com vitrine, busca por produto, filtros de categoria, modalidade e preço, favoritos, galeria, tamanhos, sacola e pedidos. O painel permite cadastrar produtos, ajustar estoque, criar cupons e acompanhar pedidos. O catálogo inicial contém 77 calçados e quatro modelos de camisa cadastrados como rascunho, aguardando o preço e o estoque.

## Prévia local

Requer Node.js 22.12 ou superior. Na pasta do projeto, execute:

```powershell
npm ci
npm run dev
```

Abra o endereço mostrado no terminal. Para testar um pedido com dados fictícios, adicione uma chuteira à sacola e use o cupom `LK10` para aplicar 10% de desconto. O link **Admin** no rodapé abre o painel local. Ao iniciar a prévia, o servidor gera o código em `lk-outlet/.local/admin-key.txt`. Abra esse arquivo localmente e use o código no painel. A sessão expira em uma hora. Os dados de teste ficam em PostgreSQL local em `.local/`. O servidor local escuta apenas em `127.0.0.1`.

O estoque baixa quando a loja confirma o pedido. Se o pedido confirmado for cancelado antes do envio, as unidades voltam ao estoque. A prévia usa o preço, a numeração e o estoque exibidos pelo catálogo público de referência. A modalidade dos 77 produtos precisa ser preenchida no painel. Os dados públicos carregados não incluíam essa informação.

```powershell
npm run check
npm run build
```

## Supabase

Crie um projeto separado para a LK OUTLET. Aplique os arquivos de `supabase/migrations/` em ordem de nome e depois `supabase/seed.sql` pelo editor SQL. O último arquivo carrega o catálogo inicial. Confirme os preços, as modalidades e o estoque no painel antes de abrir a loja ao público.

Crie a conta da loja em **Authentication → Users**. No editor SQL, substitua o UUID abaixo pelo ID da conta que deve administrar a loja. A conta precisa entrar novamente para atualizar o token depois da mudança.

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"lk_admin": true}'::jsonb
where id = 'UUID_DA_CONTA_ADMIN';
```

O servidor da vitrine lê os produtos ativos e devolve ao cliente somente os campos públicos e a disponibilidade. As políticas de acesso do banco protegem cupons, pedidos e dados de entrega. O checkout verifica preço e estoque no banco. O bucket de imagens aceita uploads pela conta administrativa.

## GitHub e Vercel

Depois de configurar o Supabase, envie o código a um repositório GitHub e importe o repositório na Vercel com o preset Vite. O comando de build é `npm run build`. Configure as variáveis de `.env.example` no projeto da Vercel.

| Variável | Onde obter |
| --- | --- |
| `VITE_SUPABASE_URL` | URL do projeto Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Chave publicável do projeto Supabase |
| `SUPABASE_SECRET_KEY` | Chave secreta do servidor. Configure apenas na Vercel ou em `.env.local`. |
| `LK_STORE_EDGE_TOKEN` | Credencial alternativa do servidor para usar a Edge Function `lk-store`. Use apenas se a função estiver configurada. |
| `STORE_WHATSAPP` | Número comercial da loja com 55 e DDD, apenas dígitos |

O checkout registra a forma de pagamento escolhida. Quando o WhatsApp comercial está ativo, o site abre a conversa após salvar o pedido. A mensagem pronta inclui nome, endereço de entrega, pagamento, total, itens, tamanhos, quantidades e links dos produtos. O pedido fica disponível no painel protegido. O cliente envia a mensagem para combinar pagamento e frete com a loja.

[Políticas de acesso do Supabase](https://supabase.com/docs/guides/database/postgres/row-level-security) · [Configuração de projetos na Vercel](https://vercel.com/docs/project-configuration)


## Componentes da vitrine

A seção **Veja de perto** usa `InteractiveHoverLinks` em `src/components/ui/interactive-hover-links.tsx`. Os links recebem fotos e rotas do catálogo. As fotos aparecem numa grade responsiva. O destaque acompanha o ponteiro em telas com mouse.

As rotas `/produto/:id` usam `SneakerProductHero` em `src/components/ui/sneaker-product-hero.tsx`, carregado sob demanda. A galeria abre com as fotos cadastradas, aceita as teclas de seta e permite ampliar cada foto. A lupa funciona ao manter o ponteiro sobre a foto pressionado. O estoque e o preço vêm do produto. Variações de preço por tamanho e avaliações só aparecem quando são passadas ao componente como dados do catálogo.

O Vite integra Tailwind e TypeScript e resolve o alias `@/` para `src/`. A configuração de shadcn/ui aponta para `src/components/ui/`, o local dos componentes reutilizáveis, e para `src/tailwind.css`, a entrada das classes Tailwind. Os estilos da loja ficam em `src/styles.css`. Motion controla as prévias dos links e GSAP controla o movimento da foto.

[Configuração do shadcn/ui em Vite](https://ui.shadcn.com/docs/installation/vite) · [Tailwind com Vite](https://tailwindcss.com/docs/installation/using-vite)


## Painel da loja

- **Visão geral** mostra produtos publicados, cupons ativos e pedidos com confirmação pendente.
- **Produtos → Novo produto** permite escolher **Roupas** ou **Calçados**. Para roupas, informe uma categoria, como Camisetas ou Calças, e tamanhos separados por vírgula, como `P, M, G, GG`, `36, 38, 40` ou `Único`. Para calçados, informe a numeração e as modalidades que se aplicam.
- Cadastre nome, descrição, marca, preço, estoque e fotos. A primeira foto da galeria aparece no catálogo. Use **Publicar produto** para colocar o item no ar ou desmarque **Publicado** para guardar um rascunho. **Excluir** remove o produto da vitrine e da lista administrativa e mantém os pedidos no histórico.
- **Vitrine** edita tema inicial, identidade, capa, navegação, rodapé, destaques, marcas do catálogo e Instagram.
- **Compras** edita sacola, avisos de entrega, formas de pagamento, WhatsApp comercial e a aceitação de novos pedidos. A pausa é conferida no banco antes de registrar um pedido.
- **Pedidos** mostra itens, pagamento, dados de entrega e status.
- **Cupons** controla descontos, vencimento e ativação.

As alterações são persistidas no banco. Em **Vitrine → Marcas do catálogo**, é possível cadastrar, reordenar, ocultar ou remover marcas, com logo opcional. Vincule os produtos em **Produtos → Editar → Marca**. O perfil e a chamada para seguir ficam em **Vitrine → Instagram**. O tema claro é o padrão inicial. A escolha do visitante pelo seletor de tema fica salva no navegador. O número de WhatsApp salvo em **Compras** tem prioridade sobre `STORE_WHATSAPP`.

Marcas identificadas pelas fotos do catálogo. Referências dos símbolos em [Nike no Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Logo_NIKE.svg) e [Adidas no Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Adidas_Logo.svg).


## Referências visuais da 21st.dev

A implementação adapta os exemplos públicos de Commerce Hero para a capa, Tubelight Navbar para o menu, Bento Grid para a seleção de fotos e Action Search Bar para a busca rápida. O catálogo usa os dados e as fotos da LK OUTLET.

- [Commerce Hero](https://21st.dev/@bankkroll/components/commerce-hero)
- [Tubelight Navbar](https://21st.dev/@ayushmxxn/components/tubelight-navbar)
- [Bento Grid](https://21st.dev/@my/components/bento-grid)
- [Action Search Bar](https://21st.dev/@kokonutd/components/action-search-bar)

Use o ícone de busca no cabeçalho ou **Ctrl + K** no Windows. Na vitrine, o botão de visualização abre a foto, o preço e os tamanhos sem sair do catálogo. Os controles de busca, visualização rápida e destaques estão em **Admin → Vitrine**.


## Segurança e dados da vitrine

O navegador carrega a vitrine pela API do servidor. Produtos ocultos e o estoque numérico permanecem no banco. A loja recebe a disponibilidade e valida quantidade, cupom e pagamento a cada pedido. Os papéis públicos não podem ler as tabelas de gestão diretamente.

A chave secreta do Supabase deve ser configurada no servidor. O build rejeita chaves privilegiadas na variável pública. O painel publicado usa o Supabase Auth com autorização no banco. A prévia local usa um código em arquivo da máquina e cookie de sessão HTTP-only. O arquivo de código, os dados locais e as variáveis de ambiente são excluídos do pacote.

A configuração da Vercel inclui política de conteúdo e bloqueio de incorporação em outros sites. O limite por cliente na API funciona por instância. O limite por telefone é conferido no banco. As alterações de banco devem ser aplicadas no projeto Supabase escolhido antes de publicar a versão atualizada.

[Segurança da Data API no Supabase](https://supabase.com/docs/guides/api/securing-your-api) · [Cabeçalhos de segurança da Vercel](https://vercel.com/docs/headers/security-headers)
