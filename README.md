# Nutrious — configuração do app

O site e sua API são publicados **juntos na Vercel**. A Cloudflare fornece somente o modelo de IA pela API Workers AI; não é preciso publicar um Cloudflare Worker. Appwrite guarda contas e dados. Tavily pesquisa preços.

| Serviço | Função no app | Onde configurar |
| --- | --- | --- |
| Vercel | Hospeda o site e as rotas `/api/...` | Projeto importado do GitHub |
| Appwrite | Guarda contas, perfil, cardápio e despensa | Projeto, database e table |
| Cloudflare Workers AI | Gera cardápios e respostas | Account ID e API token na Vercel |
| Tavily | Pesquisa ofertas na internet | API key na Vercel |
| ElevenLabs | Lê em voz alta as respostas da Mila durante as ligações | API key na Vercel |

## 1. Testar a interface sem contas

No terminal, dentro da pasta do projeto:

```bash
npm install
npm run dev
```

Sem variáveis de ambiente, o site abre em **modo demonstração**. Os dados de exemplo ficam apenas no navegador (`localStorage`). O leitor de código de barras consulta a API pública Open Food Facts.

## 2. Guardar contas e dados no Appwrite

Siga [o passo a passo do Appwrite](appwrite.md) para criar o projeto, o database e a table `app_state`. Copie estes quatro valores:

| Variável pública no frontend | Valor do Appwrite |
| --- | --- |
| `VITE_APPWRITE_ENDPOINT` | API Endpoint, terminando em `/v1` |
| `VITE_APPWRITE_PROJECT_ID` | Project ID |
| `VITE_APPWRITE_DATABASE_ID` | Database ID |
| `VITE_APPWRITE_TABLE_ID` | Table ID |

Na Vercel, abra o projeto em **Settings → Environment Variables**, adicione essas quatro variáveis para **Production** e **Preview**, e faça um novo deploy. As variáveis `VITE_` são IDs e endereço, nunca senhas ou tokens. O cadastro e os dados passam por `/api/appwrite` no mesmo domínio do site. Você também pode configurar `APPWRITE_ENDPOINT` e `APPWRITE_PROJECT_ID` no servidor, mas os respectivos valores `VITE_` já bastam.

Para desenvolvimento local, copie `.env.example` para `.env.local`, preencha os valores e reinicie o servidor. Não envie `.env.local` para o GitHub.

## 3. Ativar IA e pesquisa de preços

Em **Vercel → Settings → Environment Variables**, adicione as seguintes variáveis de servidor como **Secret**:

| Variável | Valor |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | ID da sua conta Cloudflare |
| `CLOUDFLARE_API_TOKEN` | Token da Cloudflare com acesso à API Workers AI |
| `TAVILY_API_KEY` | Chave de API da Tavily |
| `ELEVENLABS_API_KEY` | Chave da ElevenLabs para a voz nas ligações com a Mila |

Essas variáveis **não** têm prefixo `VITE_`, portanto não entram no navegador. Não coloque seus valores no GitHub nem envie os tokens pelo chat. Faça um novo deploy após salvá-las.

Para ativar a voz da Mila, crie uma chave em **ElevenLabs → Developers → API Keys** e coloque seu valor em `ELEVENLABS_API_KEY` na Vercel. A chamada lista as vozes disponíveis nessa conta; você pode escolher uma no topo da tela da ligação. `ELEVENLABS_VOICE_ID` é opcional e define a voz inicial (o ID aparece nos detalhes da voz na ElevenLabs). Sem ele, o app usa a primeira voz da conta. `ELEVENLABS_MODEL_ID` também é opcional; o padrão é `eleven_multilingual_v2`, que fala português. A ElevenLabs pode cobrar pelo áudio gerado conforme seu plano. Depois de adicionar a chave, faça um novo deploy na Vercel.

O frontend chama `/api/plan`, `/api/chat` e `/api/offers` no **mesmo domínio da Vercel**. Você **não precisa de `VITE_API_URL`** nem de uma URL `.workers.dev`. A API da Vercel valida a sessão no Appwrite antes de usar Cloudflare ou Tavily; não há JWT para configurar.

## 4. Publicar na Vercel

1. Na Vercel, escolha **Add New → Project** e importe o repositório GitHub `Nutrious`.
2. Confirme o framework **Vite**, o comando de build `npm run build` e a pasta de saída `dist`.
3. Adicione as variáveis de ambiente dos passos 2 e 3 antes do deploy, ou faça um novo deploy depois de adicioná-las.
4. Após publicar, copie o domínio `*.vercel.app` do projeto e adicione seu **hostname** em **Appwrite → Platforms → Web**. Faça o mesmo com qualquer domínio personalizado usado depois. O app usa uma função da Vercel para evitar o bloqueio de origem e de cookies, mas é bom manter a plataforma Web cadastrada.

Para rodar frontend e API juntos localmente, use `npx vercel dev` depois de conectar o projeto Vercel e configurar `.env.local`. `npm run dev` roda somente a interface Vite.

## Significado dos termos

- **API:** parte do app que recebe pedidos do frontend e conversa com serviços externos. Na Vercel, ela fica nas rotas `/api/...`.
- **PWA:** site que pode ser instalado na tela inicial do celular.
- **Sessão:** login guardado em um cookie seguro no domínio do app. A API valida essa sessão no Appwrite; você não precisa configurar nem copiar JWT.
- **Row Security:** proteção do Appwrite que limita cada linha da table ao próprio usuário.
- **`payload`:** coluna de texto da table que guarda o perfil, cardápio, despensa e lista de compras do usuário.
- **`.env.local`:** arquivo local de configuração, ignorado pelo Git. Na Vercel, use **Settings → Environment Variables**.
- **`dist`:** pasta gerada pelo build com os arquivos prontos do site.

## Dados e limites

- Produtos pelo código de barras vêm do Open Food Facts. Nutrientes ausentes aparecem como “Não informado”.
- Calorias e macros das receitas são estimativas. A geração usa um catálogo inicial de 21 alimentos; confirme alergias e restrições antes do consumo.
- Tavily encontra resultados públicos com preço, loja e link. CEP não confirma entrega, estoque nem preço final; confira na loja.
- A lista de compras considera sete dias de refeições, o número de pessoas e o estoque registrado na despensa. Ao escanear um produto, escolha o ingrediente correspondente para descontá-lo da lista. Produtos sem correspondência continuam na despensa, mas não alteram a lista.

## Configuração do projeto Vercel existente

O servidor aceita `VITE_APPWRITE_ENDPOINT` e `VITE_APPWRITE_PROJECT_ID` também para validar o login nas rotas de IA e preços. Se você já criou essas variáveis, não precisa duplicá-las como `APPWRITE_ENDPOINT` e `APPWRITE_PROJECT_ID`. O nome correto da variável Cloudflare é `CLOUDFLARE_ACCOUNT_ID`; o código também reconhece `CLOUDFLARE_ACOUNT_ID` para instalações que já usaram esse nome por engano. Quando puder, padronize o nome na Vercel.
