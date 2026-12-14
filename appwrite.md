# Appwrite: passo a passo para o NutriPomar

Você configura apenas **um projeto**, **um database** e **uma table**. No painel atual do Appwrite, use **table**; não procure uma opção chamada “collection”.

## A. Criar o espaço para os dados

1. Entre no [Appwrite Cloud](https://cloud.appwrite.io/) e abra seu projeto NutriPomar.
2. No menu lateral, clique em **Databases**. Se ainda não houver um database, clique em **Create database**, escolha um nome como `nutripomar` e confirme.
3. Abra o database. Clique em **Create table**, digite `app_state` como nome e confirme. A table será o lugar onde o app guardará os dados dos usuários.
4. Abra a table e vá em **Columns → Add column**. Crie uma coluna com **key** `payload`, tipo **mediumtext**, marcada como **Required**. Não selecione **Array**. Espere o status da coluna ficar disponível.

## B. Proteger os dados dos usuários

5. Na table, vá em **Settings** e ligue **Row Security**. Isso permite dar permissões diferentes a cada linha.
6. Ainda em **Settings → Permissions**, adicione **Create** para **Users** (pessoas logadas). Não dê **Read**, **Update** ou **Delete** para todos. O app dá essas três permissões somente ao dono quando cria a linha.
7. No menu **Auth**, confira se o login por **Email/Password** está habilitado.

## C. Copiar as quatro informações para o app

8. Abra **Project Settings** e copie o **Project ID** e o **API Endpoint**. O endpoint deve terminar em `/v1`.
9. Abra o database e copie o **Database ID** em suas configurações. Abra a table e copie o **Table ID** em suas configurações. Se você escolheu IDs personalizados ao criar, use exatamente esses IDs.
10. Em **Platforms → Add platform → Web**, adicione o hostname do endereço da Vercel onde você abre o app. Para testes locais, adicione também `localhost`.

Os quatro valores vão para as variáveis de ambiente da Vercel, conforme o [README](README.md#2-guardar-contas-e-dados-no-appwrite). Você pode me enviar **Endpoint, Project ID, Database ID e Table ID** para eu preencher a configuração pública. Não envie senha nem API key.

**Nota:** o domínio do Appwrite precisa aceitar cookies de sessão no domínio do app. Para uma publicação estável, use um domínio Appwrite personalizado sob o mesmo domínio principal do frontend.
