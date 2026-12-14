# NutriPomar — guia de configuração

O NutriPomar tem três partes que podem ser ligadas **uma de cada vez**:

| Parte | Para que serve | O que configurar |
| --- | --- | --- |
| Appwrite | Guarda contas, perfil, cardápio e despensa de cada usuário | Projeto, database e table |
| Cloudflare Workers AI | Gera cardápios e responde no chat | Worker com binding AI |
| Tavily | Pesquisa ofertas na internet | Chave de API no Worker |

**Comece pelo Appwrite.** O app pode guardar seus dados antes de ligar a IA e a pesquisa de preços.

## 1. Ver o app sem configurar serviços

No terminal, dentro da pasta `nutripomar`, rode:

```bash
npm install
npm run dev
```

`npm install` baixa as bibliotecas necessárias. `npm run dev` inicia o app no computador. Sem configuração, ele abre em **modo demonstração**: os dados ficam somente no navegador (`localStorage`). O leitor de código de barras ainda consulta Open Food Facts, uma base pública de produtos.

## 2. Guardar contas e dados no Appwrite

Siga o [passo a passo com os botões do Appwrite](appwrite.md). Ao terminar, você terá quatro informações:

| Informação | O que é |
| --- | --- |
| Endpoint | Endereço da API do seu projeto Appwrite; termina em `/v1` |
| Project ID | Identifica seu projeto |
| Database ID | Identifica o banco de dados dentro do projeto |
| Table ID | Identifica a tabela `app_state` dentro do database |

Na pasta do app, faça uma cópia de `.env.example` com o nome `.env` e preencha:

```dotenv
VITE_APPWRITE_ENDPOINT=https://SUA_REGIAO.cloud.appwrite.io/v1
VITE_APPWRITE_PROJECT_ID=SEU_PROJECT_ID
VITE_APPWRITE_DATABASE_ID=SEU_DATABASE_ID
VITE_APPWRITE_TABLE_ID=SEU_TABLE_ID
VITE_API_URL=
```

Esses quatro IDs e endereços identificam o projeto; **não são uma senha**. Não coloque uma API key administrativa no `.env`. Reinicie `npm run dev` depois de mudar esse arquivo. Nesse ponto, já é possível criar conta e guardar dados no Appwrite. Os botões de IA e pesquisa de preços ainda pedirão a configuração do próximo passo.

## 3. Ligar cardápios com IA e pesquisa de preços

O **Worker** é um pequeno programa que roda na Cloudflare. Ele verifica se a pessoa está logada no Appwrite antes de chamar Workers AI e Tavily. A chave Tavily fica no Worker e não aparece no navegador.

1. Crie uma conta Cloudflare e habilite **Workers AI**. O arquivo `wrangler.jsonc` já contém o binding `AI`, que conecta o Worker ao modelo de IA.
2. Em `wrangler.jsonc`, preencha `APPWRITE_ENDPOINT` e `APPWRITE_PROJECT_ID` com os mesmos valores do `.env`. Troque `ALLOWED_ORIGIN` pelo endereço exato onde o frontend está aberto, sem barra final.
3. Crie uma chave de API na Tavily. No terminal do projeto, entre na Cloudflare com `npx wrangler login` e cadastre a chave com `npx wrangler secret put TAVILY_API_KEY`. Cole a chave quando o terminal pedir; **não** a coloque no `.env` nem envie no chat.
4. Publique o Worker com `npm run worker:deploy`. O terminal mostrará um endereço `https://...workers.dev`.
5. Coloque esse endereço em `VITE_API_URL` no `.env` e reinicie o frontend. Agora o app pode gerar cardápios, responder no chat e pesquisar preços.

Para desenvolvimento local do Worker, use `npm run worker:dev` e um arquivo `.dev.vars` criado a partir de `.dev.vars.example`. Nesse caso, `VITE_API_URL=http://localhost:8787` funciona somente no mesmo computador.

## 4. Publicar o app para outras pessoas

`npm run build` cria a pasta `dist/`, que contém os arquivos prontos do frontend. Publique essa pasta em um serviço de hospedagem com **HTTPS**. Cadastre o domínio publicado em **Appwrite → Platforms → Web** e atualize `ALLOWED_ORIGIN` no Worker para esse domínio. HTTPS é necessário para câmera e instalação do PWA.

## O que significam outros termos do projeto?

- **PWA:** site que pode ser instalado na tela inicial do celular.
- **JWT:** comprovante temporário de login que o app envia ao Worker. É criado automaticamente; você não precisa copiar nada.
- **Row Security:** opção do Appwrite que permite proteger cada linha da table. Assim, cada usuário acessa apenas seus próprios dados.
- **`payload`:** coluna de texto da table que guarda perfil, cardápio, despensa e lista de compras em uma linha por usuário.
- **`wrangler.jsonc`:** arquivo de configuração do Worker Cloudflare.
- **`VITE_...`:** valores usados pelo frontend. São visíveis no navegador, portanto nunca devem conter senhas ou chaves secretas.

## Dados e limites

- Produtos pelo código de barras vêm do Open Food Facts. Se um nutriente, inclusive açúcar adicionado, estiver ausente, o app mostra “Não informado”.
- Calorias e macros das receitas são estimativas calculadas a partir de ingredientes e quantidades. A IA usa um catálogo inicial de 21 alimentos; confirme alergias e restrições antes do consumo.
- Tavily encontra resultados públicos com preço, loja e link. O CEP orienta a busca, mas disponibilidade, entrega e preço final precisam ser conferidos na loja.
- A lista de compras considera sete dias de refeições, o número de pessoas e as quantidades já registradas na despensa.
