# Agenda do pet shop

Base em Angular com uma Cloudflare Pages Function e PostgreSQL no Neon. O botão **Verificar conexão** consulta a API em `/api/status`. Ela verifica se a tabela de agendamentos está acessível e devolve apenas o resultado da verificação.

## Preparar o banco de testes

1. No console do Neon, selecione um banco vazio dedicado a testes e abra o **SQL Editor** nesse ambiente.
2. Execute [db/001_agenda.sql](db/001_agenda.sql) uma vez. A migração cria tutores, pets, profissionais e agendamentos. Uma restrição impede sobreposição de horários ativos para o mesmo profissional.
3. Em **Connect**, copie a string de conexão desse banco. Na pasta deste projeto, crie o arquivo local `.dev.vars` com a linha abaixo, substituindo o exemplo pelo valor copiado.

```dotenv
DATABASE_URL="postgresql://usuario:senha@host/banco?sslmode=require"
```

O Git ignora esse arquivo. A credencial é lida pela Function.

## Executar no Windows

Use Node.js 24 e execute a partir da pasta `petshop-agenda`.

```powershell
npm.cmd ci
npm.cmd start
```

O comando inicial compila o Angular e inicia o servidor local do Pages. Abra o endereço mostrado no terminal e clique em **Verificar conexão**. Reinicie o comando após editar a interface ou a configuração. A resposta HTTP 200 em `/api/status` confirma a consulta. O código 503 indica configuração pendente ou falha de acesso ao banco.

## Publicar uma prévia no Cloudflare Pages

1. Em **Workers & Pages**, abra seu projeto Pages. Copie o nome exato para o campo `name` de [wrangler.jsonc](wrangler.jsonc).
2. Em **Settings → Variables and Secrets**, selecione **Preview** e salve a conexão do Neon de testes como segredo com o nome `DATABASE_URL`.
3. Na pasta do projeto, execute os comandos abaixo. O login abre a autorização da Cloudflare no navegador. Use uma branch de prévia diferente da branch de produção configurada no Pages.

```powershell
npx.cmd wrangler login
npm.cmd run build
npx.cmd wrangler pages deploy dist/petshop-agenda/browser --branch=homologacao
```

Abra a URL da prévia e use **Verificar conexão**. Para produção, prepare outro banco, execute a mesma migração e configure o segredo em **Production** antes de publicar na branch de produção.

[Segredos nas Pages Functions](https://developers.cloudflare.com/pages/functions/bindings/) · [Driver do Neon](https://neon.com/docs/serverless/serverless-driver)
