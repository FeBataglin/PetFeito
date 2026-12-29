# PetFeito

Aplicação Angular com Pages Functions, PostgreSQL no Neon e um Worker para notificações da agenda, comunicados e WhatsApp. Todos os endereços de loja usam o mesmo layout. A loja padrão usa `/petfeito` para tutores e `/petfeito/admin` para a equipe. A raiz `/` mantém o acesso administrativo da loja padrão.

## Marca do PetFeito

Use o [logo horizontal](public/marca/petfeito-logo.svg) em fundos claros e o [ícone com contorno](public/marca/petfeito-icone.svg) nos espaços quadrados. Os SVGs têm curvas vetoriais e dispensam fontes externas. O ícone mantém o fundo branco dentro do contorno. A loja pode substituir a marca padrão pela sua em **Configurações**.

Para materiais externos, use o [logo em PNG de 2816 × 912 px](docs/marca/petfeito-logo.png) e o [ícone em PNG de 1024 × 1024 px](docs/marca/petfeito-icone.png). Os tamanhos de 180, 192 e 512 px ficam em [public/marca](public/marca). O [favicon](public/favicon.ico) inclui 16, 32, 48 e 64 px. As imagens de referência originais estão em [docs](docs).

## Organização do Angular

Em `src/app`, os arquivos `app.*` cuidam da inicialização, da navegação e dos fluxos compartilhados entre páginas. O painel do proprietário continua carregado sob demanda pela rota `/master`.

- `core/` reúne os tipos de domínio e o suporte à instalação do PetFeito.
- `shared/` contém componentes reutilizáveis como busca com paginação, seletor de data e notas por estrelas.
- `features/` agrupa os arquivos de cada funcionalidade. Os componentes de uma tela, seus estilos e seus modelos HTML ficam juntos. Por exemplo, `features/announcements/` contém o formulário e o histórico de comunicados.

## Executar no Windows

Use Node.js 24 na raiz do projeto. Para **um banco novo e vazio**, execute [db/001_agenda.sql](db/001_agenda.sql), [db/002_fundos.sql](db/002_fundos.sql), [db/003_google.sql](db/003_google.sql), [db/004_plataforma.sql](db/004_plataforma.sql), [db/005_cadastros_e_envios.sql](db/005_cadastros_e_envios.sql), [db/006_recadastro_tutor.sql](db/006_recadastro_tutor.sql), [db/007_lembretes.sql](db/007_lembretes.sql), [db/008_boletins.sql](db/008_boletins.sql), [db/009_humor_livre.sql](db/009_humor_livre.sql), [db/010_boletins_mensais.sql](db/010_boletins_mensais.sql), [db/011_convite_avaliacao.sql](db/011_convite_avaliacao.sql), [db/012_recuperacao_senha.sql](db/012_recuperacao_senha.sql), [db/013_notificacoes.sql](db/013_notificacoes.sql) e [db/014_comunicados.sql](db/014_comunicados.sql) em ordem, uma vez pelo SQL Editor do Neon. O banco de testes do projeto já recebeu esse esquema. Crie o arquivo local `.dev.vars` com a conexão do banco. O Git ignora esse arquivo.

```dotenv
DATABASE_URL="postgresql://usuario:senha@host/banco?sslmode=require"
```

```powershell
npm.cmd ci
npm.cmd start
```

Abra o endereço indicado pelo Wrangler. A porta padrão é 8788. Reinicie o comando depois de alterar o Angular. A rota `/api/status` verifica o acesso à tabela de agendamentos.

## Entrar com Google

1. No [Google Auth Platform](https://console.cloud.google.com/auth/clients), configure o público e crie um cliente OAuth do tipo **Aplicativo da Web**. Se o aplicativo estiver em testes, inclua as contas de teste.
2. Em **Origens JavaScript autorizadas**, adicione a origem exata do navegador, como `http://localhost:8788`, e a origem HTTPS da loja publicada. Para testes locais, inclua também `http://localhost`. A tela de login redireciona os acessos por `127.0.0.1` para `localhost` quando o Google está configurado. O botão usa uma janela pop-up.
3. Salve `GOOGLE_CLIENT_ID="seu-id.apps.googleusercontent.com"` em `.dev.vars` e reinicie `npm.cmd start`. Configure a mesma variável no Pages e publique novamente para ativar o acesso online. A integração usa somente o ID público do cliente.

O cadastro com Google é opcional. O administrador precisa de um convite para o e-mail verificado da conta Google. Quem já tem senha deve confirmá-la uma vez para fazer a vinculação. Novos tutores completam nome e WhatsApp. O painel do proprietário tem credenciais próprias de e-mail e senha.

## Primeiro acesso do proprietário

Com o site em execução, abra outro terminal no projeto e rode `npm.cmd run master`. Abra `.wrangler/ativar-master.html` no navegador e defina o e-mail e a senha do superadministrador. O arquivo é privado e fica fora do Git. O link expira em 48 horas. Gerar outro link invalida o anterior. Depois da ativação, o comando não substitui a conta. Para um site publicado, configure `APP_URL` com a origem HTTPS e use a conexão do banco correspondente ao gerar o arquivo.

Entre em `/master` para acessar o painel. A sessão dura 12 horas. A conta do proprietário fica separada dos acessos das lojas.

Na **Visão geral**, escolha 7, 30 ou 90 dias. A data de referência é o início agendado do serviço em Brasília, incluindo hoje. A comparação usa os dias imediatamente anteriores, em igual quantidade. O total inclui cancelados e atendimentos em aberto (agendados ou confirmados). As situações das lojas, tutores e pets refletem o cadastro atual. O Clube Pitanga (`petfeito-demo`) só entra nos indicadores e na lista ao marcar **Incluir demonstração**.

Selecione uma barra para conferir a composição daquela data. A janela de 90 dias agrupa seis dias em cada barra. Em **Pontos de atenção**, selecione uma condição para abrir as lojas correspondentes. O alerta de cancelamentos destaca lojas ativas com mais da metade dos agendamentos cancelados no período. A ficha de cada loja reúne dados de contato, atividade e ações administrativas.

## Entregar uma loja

1. Em **Nova loja**, preencha o nome, o identificador, o responsável, o e-mail e o WhatsApp com DDD. Na loja padrão de um banco vazio, use **Definir responsável**.
2. Envie o convite privado ao responsável. O link é de uso único, vinculado ao endereço informado e válido por 48 horas. **Reenviar convite** invalida o link anterior.
3. O responsável abre o convite, ativa a conta, personaliza a loja e cadastra os serviços. Em **Equipe**, ele pode convidar outros administradores, revogar convites e desativar acessos. Para reativar um funcionário, convide-o novamente.
4. Divulgue o endereço dos tutores, por exemplo `/amigo-fiel`. A equipe entra em `/amigo-fiel/admin`. O caminho antigo `/amigo-fiel/tutor` continua disponível.
5. Acompanhe as lojas em `/master`. Suspender uma loja encerra as sessões dela e pausa a fila de WhatsApp. Após a reativação, os usuários precisam entrar novamente.

O mesmo e-mail usa uma credencial compartilhada entre lojas. Uma pessoa pode administrar uma loja e ser tutora em outra. Cada loja mantém seu próprio perfil, WhatsApp, preferências, pets e agenda. Cada e-mail tem um perfil por loja. O primeiro administrador de cada loja existente passa a ser o responsável.

### Envio de convites

Para envio automático, configure no Pages a origem pública HTTPS em `APP_URL`, o remetente verificado em `EMAIL_FROM` e a chave do Resend como segredo `RESEND_API_KEY`. Exemplo de origem e remetente para substituir pelos valores reais

```dotenv
APP_URL="https://app.exemplo.com.br"
EMAIL_FROM="PetFeito <convites@exemplo.com.br>"
```

Sem essa configuração ou se o envio falhar, use **Copiar convite** e entregue o link em particular. Um convite com `localhost` só serve no computador em que o site está rodando. O aceite pelo serviço de e-mail indica que recebeu o pedido de envio, sem confirmar a entrega na caixa de entrada.

### Confirmação de cadastro

Com o Resend configurado, o PetFeito envia uma confirmação ao concluir o cadastro de tutor por senha ou Google, aceitar um convite de administrador ou ativar o painel do proprietário. O e-mail inclui o endereço de acesso ao perfil. A conta já está ativa e o envio em segundo plano não exige validação por link. Entrar novamente não dispara outra confirmação.

### Recuperação de senha

Use **Esqueci minha senha** em `/master`, `/identificador/admin` ou `/identificador`. Informe o e-mail que tem acesso naquele perfil. Quem só usa o Google deve continuar com o Google. A senha do proprietário é independente. Ao redefinir a senha de administrador ou tutor, a mudança vale para todos os vínculos do mesmo e-mail nas lojas. A troca encerra as sessões da conta afetada e dispara um aviso por e-mail.

Aplique [db/012_recuperacao_senha.sql](db/012_recuperacao_senha.sql) uma vez em bancos que já receberam a migração 011. O banco de testes do projeto já recebeu a migração.

O envio usa a mesma configuração do Resend descrita acima. Em produção, cadastre `APP_URL` com a origem HTTPS do PetFeito, `EMAIL_FROM` com o remetente verificado e `RESEND_API_KEY` como segredo no Cloudflare Pages. Em desenvolvimento, configure as três variáveis no arquivo privado `.dev.vars` e reinicie `npm.cmd start`. Para a porta padrão, use `APP_URL="http://localhost:8788"`. Com uma chave válida, esse ambiente envia e-mails reais. Sem configuração, a tela informa que o envio está indisponível.

Cada link vale por 30 minutos e pode ser usado uma vez. Aguarde 90 segundos entre pedidos. Só o último link emitido para a mesma conta permanece válido. A API limita a 12 pedidos a cada 15 minutos por origem. A confirmação de solicitação é genérica e não comprova a entrega. Se houver falha no provedor, consulte os registros das funções e os eventos de entrega do Resend.

O teste `node --test tests/recovery.test.mjs` usa `TEST_DATABASE_URL` apontando para um banco de testes PostgreSQL com pgcrypto e permissão para criar esquemas. Ele cria e remove um esquema isolado e simula o envio de e-mails.

## Loja de demonstração

No banco de testes do projeto, o **Clube Pitanga** já está pronto. Com o servidor local em execução, use os primeiros dois acessos do arquivo local `.wrangler/acessos-demo.txt`. O Git ignora esse arquivo. Guarde as senhas somente no ambiente de testes.

- [Administrador](http://localhost:8788/petfeito-demo/admin) — entre como Marina Salles. Em **Boletins → Para criar**, escolha o mês da carga e procure Romeu. Experimente o modelo **Banho tranquilo para gatos**. Em **Avaliações**, confira as médias e filtre por mês ou serviço.
- [Tutor](http://localhost:8788/petfeito-demo#boletins) — entre como Helena Duarte para ver o lembrete de Nina em **Boletins** ou avaliar uma visita em **Avaliações**. Para comparar os dois perfis ao mesmo tempo, use uma janela privativa para um deles.

A carga inicial inclui 15 tutores, 24 pets com fotos, 12 serviços, 66 agendamentos e 28 boletins por atendimento. A carga mensal acrescenta modelos, visitas, boletins e avaliações de dois meses. Os contatos são fictícios e os comunicados de exemplo são gravados com o envio desativado. Mantenha a integração de WhatsApp desligada nesse ambiente ao simular novas reservas e publicações.

Para criar essa loja em **outro banco de testes**, aplique as migrações, confira a conexão em `.dev.vars` e execute `npm.cmd run demo` e depois `npm.cmd run demo:mensal` uma vez. A segunda carga atua no Clube Pitanga (`petfeito-demo`), usa as fotos cadastradas e grava os boletins sem criar mensagens. O primeiro script utiliza [fotos do Unsplash](https://unsplash.com/license) e guarda cópias locais em `.wrangler/fotos-demo`. O script não sobrescreve a loja, os e-mails ou o arquivo de acessos existentes.

## Fluxo da loja

1. O administrador define nome, logo, três a cinco cores, dias e horário em **Configurações**. Em **Serviços**, cadastra os serviços e a duração em minutos.
2. O tutor cria sua conta no endereço da loja, informa o WhatsApp brasileiro com DDD e escolhe se autoriza avisos e promoções. Pode alterar isso em **Minha conta**. A conta pode ter vários pets.
3. A agenda usa o horário de Brasília. Os inícios são oferecidos a cada 15 minutos. A duração deve caber no expediente e existe uma vaga por vez na loja. A restrição de sobreposição do banco protege reservas simultâneas.
4. O tutor pode confirmar ou cancelar uma reserva futura. O administrador pode confirmar uma reserva pendente mesmo após o início previsto. Somente um atendimento confirmado pode ser concluído, a partir do horário de início. A conclusão libera a avaliação pelo tutor. A equipe prepara os boletins separadamente em **Boletins**.
5. Em **Comunicados**, o administrador escolhe entre aviso e promoção e seleciona todos os tutores com autorização correspondente ou pessoas específicas. A seleção individual é mantida ao pesquisar ou trocar de página. Marcar **Todos que autorizaram** inclui todos os elegíveis da loja, inclusive os que não aparecem na página atual. As imagens são redimensionadas no navegador e armazenadas no Neon nesta versão.

### Aparência da loja

Em **Configurações → Aparência**, escolha Jardim, Pitanga, Oceano ou Lavanda. Ajuste de três a cinco cores pelo seletor ou pelo código hexadecimal e escolha os fundos do menu e dos cartões. A prévia mostra o resultado antes de salvar. **Restaurar cores** recupera a paleta salva da loja. **Descartar** também desfaz as alterações de identidade e funcionamento ainda não salvas.

### Boletins mensais

Em **Boletins → Para criar**, escolha o mês atual ou um anterior e busque o pet. Os pets com mais visitas concluídas aparecem primeiro. Cada pet pode ter um boletim por mês na loja. **Publicados** mostra o mês selecionado e **Histórico** inclui também os boletins anteriores por atendimento.

Escolha o modelo da loja ou de um serviço. Em **Editar critérios**, personalize de um a oito nomes e use **Salvar modelo** para reutilizá-los. Ao publicar, desmarque a opção de reutilizar os critérios se a alteração valer apenas para esse pet. As notas dadas e os textos são exclusivos de cada boletim.

Inclua de uma a três fotos e dê ao menos uma nota de uma a cinco estrelas. Os critérios sem nota ficam de fora. O recado e o humor são opcionais. Use **Outro** para escrever um humor de até 40 caracteres.

**Incluir lembrete para o tutor** começa desmarcado. Se necessário, escolha um tema e ajuste o texto ou escreva um lembrete livre. Confira a prévia. O lembrete acompanha o boletim e seu aviso ao tutor cadastrado, sem agendar outro envio. A consulta das fotos exige uma sessão autorizada.

No boletim publicado, o administrador e o tutor podem selecionar **Compartilhar Story**, escolher uma foto e conferir a arte. A imagem PNG de 1080 × 1920 inclui o humor, quando preenchido, e as avaliações feitas. O recado, o lembrete e os dados do tutor ficam de fora. O navegador gera o arquivo sem criar um link público. **Compartilhar** abre a escolha de aplicativo nos dispositivos compatíveis. **Baixar imagem** salva o arquivo para publicar manualmente.

O tutor pode consultar as fotos, as avaliações e o recado em **Boletins** assim que a equipe publica o boletim. O aviso pelo WhatsApp é opcional e o link dele abre o boletim no topo da lista após o login.

### Avaliações privadas

Ao entrar, o tutor recebe um convite para avaliar a visita concluída mais recente, se ainda não a avaliou. **Ignorar** dispensa o convite para essa visita em todos os dispositivos. Fechar com o X adia a escolha até a próxima entrada. O sistema não abre convites para visitas anteriores. O menu mostra a quantidade de avaliações disponíveis, inclusive as dispensadas.

O tutor pode avaliar cada visita concluída uma vez, pela **Agenda** ou por **Avaliações**. Ele dá notas separadas de uma a cinco estrelas para atendimento e serviço e pode escrever um comentário. Só a equipe da loja tem acesso à análise e aos comentários. Em **Avaliações**, os filtros de mês do atendimento, serviço e busca se aplicam à lista, às médias e à distribuição das notas. A contagem de notas até três considera cada visita uma vez, mesmo se as duas notas forem baixas.

#### Sugestões de melhoria

Em **Avaliações**, o administrador vê até três ações sugeridas para o conjunto filtrado. **Ver avaliações** abre os relatos relacionados ao tema. **Voltar à análise** mantém a busca, o mês e o serviço escolhidos.

O PetFeito usa expressões em português e notas da própria loja. Cada tema recebe um ponto por tutor diferente e outro por visita com alguma nota até 3. A mesma visita pode contribuir para temas diferentes. Na ausência de temas reconhecidos, notas até 3 geram sugestões de revisão de atendimento e serviço. As regras podem perder contexto, como em ironias. Confira os relatos antes de mudar uma rotina.

A análise é feita no banco e no servidor do PetFeito, sem envio dos relatos a um serviço de IA. Para conferir as regras com exemplos fictícios em memória no PostgreSQL, execute `node --env-file=.dev.vars --test tests/review-suggestions.test.mjs`. As consultas de teste usam dados literais e não modificam a base.

### Busca e paginação

A busca ignora diferenças entre maiúsculas, minúsculas e acentos. Cada lista tem seu próprio filtro. A agenda do dia e os serviços aparecem por inteiro. As outras listas exibem os resultados em páginas, com controles de navegação quando necessário.

O servidor consulta pets, mensagens, avaliações e boletins por página, com acesso restrito à loja e ao perfil conectado. A busca percorre todo o histórico autorizado. As demais listas usam os dados já carregados no navegador. Quando há mais de oito tutores ou pets para escolher, o formulário abre uma lista com busca e paginação.

### Agendamento e exclusão de cadastros

O administrador seleciona o tutor antes de escolher um pet. O tutor vê apenas os próprios pets. Ao clicar em um horário, revise o resumo e selecione **Confirmar agendamento**. O sistema só reserva o horário depois dessa confirmação. As reservas antigas ainda pendentes também podem ser confirmadas pela agenda.

Na **Agenda**, use o botão de três pontos ao lado do atendimento. Ele aparece quando há ações disponíveis para seu perfil. No celular, o painel abre na parte de baixo da tela e mostra o pet, o horário, o serviço e o tutor.

Para alterar o horário combinado com o tutor, o administrador escolhe **Reagendar** nesse menu. A opção aparece para agendamentos com pet ativo nos estados **Agendado** e **Confirmado**. Selecione uma data e uma vaga futura, confira o horário anterior e o novo e escolha **Confirmar reagendamento**. A agenda abre no novo dia. O tutor já vê a reserva confirmada com o mesmo pet, serviço e duração.

O sistema libera a vaga anterior ao salvar. Uma tentativa de trocar para um horário que ficou ocupado preserva a reserva. A fila mantém o histórico, descarta os envios pendentes do horário antigo e agenda uma nova confirmação e os lembretes ainda aplicáveis. A entrega pelo WhatsApp depende da integração da loja.

Em **Pets** ou **Tutores**, o administrador pode excluir um cadastro da própria loja. A exclusão é lógica e preserva o histórico de atendimentos. Excluir um tutor encerra as sessões nessa loja e inclui todos os seus pets. Os agendamentos em aberto são cancelados, e os envios pendentes correspondentes são descartados. A conta global e os acessos a outras lojas são mantidos.

O tutor excluído pode se cadastrar novamente na mesma loja com a conta Google vinculada ou a senha atual do PetFeito. O formulário solicita os dados e as preferências de contato. O novo cadastro recebe outro identificador e começa sem pets, agendamentos, boletins ou mensagens anteriores. Um administrador desativado continua precisando de um novo convite.

## Publicar o site

Configure o segredo `DATABASE_URL` no Cloudflare Pages em **Settings → Variables and Secrets**. Use bancos separados para Preview e Production. Confira o nome do projeto em [wrangler.jsonc](wrangler.jsonc). Para uma prévia, use uma branch diferente da branch de produção.

```powershell
npx.cmd wrangler login
npm.cmd run build
npx.cmd wrangler pages deploy dist/petfeito/browser --branch=homologacao
```

## Comunicados e e-mail do Resend

Em **Comunicados**, a publicação sempre fica no PetFeito para os tutores da loja que autorizaram o tipo escolhido. **Notificação push** e **E-mail** começam desmarcados. A autorização de avisos e promoções é independente dos lembretes da agenda. Em **Minha conta**, o tutor pode alterar as preferências. O histórico do admin mostra o estado das cópias por destinatário. A aceitação pelo provedor ainda não confirma a leitura.

Aplique [db/014_comunicados.sql](db/014_comunicados.sql) se o banco já tiver a migração 013. A publicação e o registro dos destinos são atômicos. O Pages tenta as primeiras dez entregas em segundo plano. O Worker agendado continua a fila e tenta novamente em falhas temporárias. Para processar o restante localmente, `npm.cmd run lembretes` envia as cópias pendentes e também os lembretes reais. Use dados de teste. O botão de atualizar só consulta o histórico.

O remetente de teste `onboarding@resend.dev` permite [enviar somente para o próprio endereço da conta do Resend](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain). O PetFeito mantém o e-mail de comunicados desativado com esse remetente. Para habilitar outros destinatários, o responsável pela plataforma configura um remetente comum às lojas.

1. Adicione o domínio ou subdomínio de envio em [Domains](https://resend.com/domains). Configure no provedor DNS os registros solicitados e aguarde a [verificação pelo Resend](https://resend.com/docs/dashboard/domains/introduction).
2. Use um remetente desse domínio em `EMAIL_FROM`, como `PetFeito <avisos@envio.exemplo.com.br>`. A chave `RESEND_API_KEY` precisa permitir o envio por esse domínio. A aplicação usa a configuração do servidor e não consulta a lista de domínios com a chave de envio.
3. Atualize o arquivo local `.dev.vars` e reinicie os processos locais. Na hospedagem, configure os mesmos valores no Pages e no Worker, com a origem pública HTTPS em `APP_URL`. Use os campos de segredo para a chave.
4. Antes de divulgar, teste com um tutor autorizado e um endereço real controlado pela equipe. Os endereços fictícios `.invalid` não entram na fila de e-mail.

## Notificações da agenda

O tutor pode ativar notificações na **Agenda** ou em **Minha conta**. A permissão vale para aquele navegador e a inscrição é vinculada ao tutor da loja. Sair explicitamente da conta desativa o push desta loja no aparelho. Outros aparelhos, outras lojas e a opção de e-mail são independentes. Fechar a aba mantém as notificações ativas.

- **Enviar teste** pede ao servidor um push apenas para o dispositivo atual. A aceitação pelo serviço de push não garante a exibição na tela. Confira as permissões do navegador e do sistema operacional.
- **Ver exemplo** mostra uma notificação de demonstração no próprio aparelho. Em **Minha conta**, os interruptores de notificações do aparelho e de e-mail salvam as preferências assim que você os altera. A seção **PetFeito na tela inicial** fica no fim da página e oferece a instalação ou as instruções para o navegador.
- Em **Minha conta**, o tutor também pode ativar os e-mails da agenda. Com o remetente de teste do Resend, use o e-mail da própria conta do Resend.
- Para instalar no iPhone com iOS 16.4 ou posterior, abra a loja no Safari, toque em **Compartilhar → Adicionar à Tela de Início** e abra o ícone antes de ativar. Em outros navegadores compatíveis, use a opção de instalar no menu ou em **Minha conta**. Use HTTPS no celular. No computador de desenvolvimento, use `http://localhost:8788/petfeito-demo`.

### Ambiente

1. Aplique [db/013_notificacoes.sql](db/013_notificacoes.sql) uma vez após a migração 012. A base de teste do Clube Pitanga já recebeu essa migração.
2. Com o arquivo privado `.dev.vars` existente, rode `npm.cmd run push:keys` antes de `npm.cmd start`. O comando preserva a chave existente. Use uma URL HTTPS de contato ou um endereço com o prefixo `mailto:` em `VAPID_SUBJECT`.
3. O teste e a confirmação ao reservar ou reagendar são enviados pelo Pages. Para processar os lembretes localmente, execute `npm.cmd run lembretes` em outro terminal. O comando consulta a base configurada a cada minuto e faz envios reais aos destinatários que ativaram os canais. Encerre com Ctrl+C.
4. Em produção, publique o Pages e o Worker [worker/wrangler.jsonc](worker/wrangler.jsonc) com o mesmo `DATABASE_URL`, `VAPID_SUBJECT` e segredo `VAPID_PRIVATE_KEY` (JSON da chave privada, sem as aspas externas do dotenv). Use chaves próprias de produção e mantenha-as estáveis. Para e-mail, configure `APP_URL`, `EMAIL_FROM` e o segredo `RESEND_API_KEY` em ambos. Use bases distintas para teste e produção.

A rotina do Worker executa a cada minuto. A agenda usa o horário de Brasília. O primeiro lembrete sai na véspera, às 17h ou ajustado ao expediente da loja, e o segundo sai três horas antes. O processo considera somente horários futuros ativos, ignora lembretes vencidos, evita repetir a mesma entrega por destino e remove inscrições expiradas. Os canais funcionam mesmo sem conexão com o WhatsApp.

## WhatsApp

Ao confirmar a reserva, o PetFeito solicita o envio imediato da confirmação ao WhatsApp do tutor. O agendador processa dois lembretes, ambos com o modelo `lembrete`.

- **Véspera** — Às 17h de Brasília do dia anterior, inclusive para serviços na segunda-feira. Se necessário, o horário é ajustado para ficar dentro do expediente, entre a abertura e meia hora antes do fechamento. O aviso vence no fechamento.
- **Três horas antes** — Para um serviço às 10h, o horário do aviso é 7h. Esse lembrete independe do expediente. Há uma janela de 15 minutos para processar o envio e eventuais novas tentativas.

Horários que já passaram no momento da reserva são pulados. Cancelar ou concluir o atendimento descarta confirmações e lembretes pendentes.

A integração do WhatsApp permanece disponível para a agenda e os boletins. Os avisos e promoções publicados em **Comunicados** não são processados por essa integração.

### Configurar os envios

1. No ambiente de servidor, configure o segredo `WHATSAPP_LOJAS` com um objeto JSON. Substitua a chave de exemplo pelo identificador exato da loja usado na URL. Preencha a versão da API, o ID do número de telefone, o token da Meta, o endereço HTTPS da loja para os tutores e os nomes dos modelos. Use apenas os modelos aprovados da sua conta. Nunca inclua o token no Angular ou no Git.
2. Para testes locais, coloque o JSON inteiro em uma única linha entre aspas simples, no formato `WHATSAPP_LOJAS='{"amigo-fiel":{...}}'`, dentro de `.dev.vars`. Reinicie `npm.cmd start`. Quando a loja estiver configurada, as novas reservas e os boletins poderão gerar **envios reais**.
3. Rode `npm.cmd run whatsapp` para verificar os dados de configuração e as contagens sem enviar mensagens. Confira os destinatários antes de iniciar o agendador. Ele também processa pendências anteriores, inclusive dados de teste.
4. Para processar a fila e os lembretes localmente, execute `npm.cmd run whatsapp -- --enviar` em outro terminal. Use Ctrl+C para encerrar.
5. Em produção, configure `DATABASE_URL` e `WHATSAPP_LOJAS` no Worker e no Pages. O Pages tenta antecipar até dez mensagens novas por operação usando [waitUntil](https://developers.cloudflare.com/pages/functions/api-reference/). O Worker processa o restante, os lembretes e as novas tentativas. Ambos devem apontar para o mesmo banco do ambiente. Use credenciais e destinatários de teste separados no desenvolvimento.

Exemplo de JSON com dados fictícios

```json
{
  "amigo-fiel": {
    "version": "v27.0",
    "phoneId": "123456789",
    "token": "TOKEN_DA_META",
    "url": "https://seu-dominio/amigo-fiel",
    "templates": {
      "confirmacao": "confirmacao",
      "lembrete": "lembrete",
      "boletim": "boletim"
    }
  }
}
```

Cadastre modelos de texto aprovados pela Meta em `pt_BR`, com parâmetros posicionais no corpo. O primeiro é o nome do tutor e o segundo é o texto da mensagem. O modelo do boletim inclui um terceiro parâmetro para o link. Confira os destinatários e a fila antes de ativar o Worker. As mensagens de teste pendentes também são elegíveis para envio se o Worker apontar para esse banco.

```powershell
npx.cmd wrangler deploy --config worker/wrangler.jsonc
npx.cmd wrangler secret put DATABASE_URL --config worker/wrangler.jsonc
npx.cmd wrangler secret put WHATSAPP_LOJAS --config worker/wrangler.jsonc
```

O agendador reserva até dez mensagens por minuto com bloqueio de linhas. Após uma resposta HTTP 429, tenta novamente em cinco minutos, até três tentativas. O estado **Aceita pelo WhatsApp** registra o recebimento da solicitação pela Meta. A confirmação de entrega ao aparelho depende de webhooks. Falhas e processamentos interrompidos exigem conferência antes de qualquer reenvio.

[Modelos de texto da Meta](https://www.postman.com/meta/whatsapp-business-platform/request/o65u5m5/send-message-template-text) · [Cron Triggers do Cloudflare](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
