# Pequeno Dom — versão 1.2

App de vida espiritual. O código fica neste repositório, o **Google Sheets é só o banco de dados** e o app instalado abre pelo **GitHub Pages**.

```
GitHub (este repositório)
 ├─ apps-script/          servidor: Apps Script (API + versão dentro do Google)
 ├─ apps-script-publico/  app público dos links compartilhados
 ├─ web/                  peças do app instalável (config da API, manifest, ícones, service worker)
 ├─ tools/                build-web.js monta o site em dist/; gerar-icones.js gera os ícones
 ├─ tests/                testes do servidor, da segurança e das telas
 └─ .github/workflows/    testes, publicação do site e envio ao Apps Script
          │
          ▼
GitHub Pages (app no celular/computador) ──fetch──► Apps Script /exec (doPost) ──► Google Sheets "Pequeno Dom - Dados"
```

- **Os dados nunca saem do seu Google.** O site só tem as telas; toda leitura e gravação passa pelo Apps Script, que exige login.
- A API só aceita, sem sessão, as funções de entrar/instalar; todo o resto passa pelo `rpc`, que valida a sessão e o perfil.
- O link antigo do Apps Script continua funcionando igual.

## 0. Ligar o site (uma vez)

1. No GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Em **Actions**, rode **Publicar site** (ou faça qualquer mudança na `main`).
3. O app fica em `https://grasimorais09-crypto.github.io/pequeno-dom/`. Abra no celular e use **Instalar no aparelho** (ou "Adicionar à tela inicial" no iPhone).

Se um dia você criar uma **nova implantação** no Apps Script (link /exec diferente), troque o endereço em `web/config.js`.

## 1. Atualizar o servidor (Apps Script)

**Manual:** copie os arquivos de `apps-script/` para o projeto em script.google.com (mesmos nomes), rode `setupApp` e faça **Implantar → Gerenciar implantações → lápis → Nova versão** (Executar como: Eu · Acesso: Qualquer pessoa).

**Automático (opcional):** o workflow *Atualizar Apps Script* envia o código e atualiza a implantação sozinho quando estes segredos existem em **Settings → Secrets and variables → Actions**:

| Segredo | Onde pegar |
|---|---|
| `CLASPRC_JSON` | no computador: `npx @google/clasp login`, depois copie o conteúdo de `~/.clasprc.json` |
| `SCRIPT_ID` | Apps Script → Configurações do projeto → ID do script |
| `DEPLOYMENT_ID` | Implantar → Gerenciar implantações → ID da implantação atual |

Também é preciso ligar a API em https://script.google.com/home/usersettings. Sem esses segredos, o workflow apenas avisa e não faz nada.

## Primeira instalação

1. Rode `setupApp` no editor e copie o **CÓDIGO DE INSTALAÇÃO** do registro de execução.
2. Abra o app, informe o código, seu nome, e-mail e senha: você vira a **Administradora**.
3. Em **Configurações → Usuários**, cadastre as pessoas; cada uma recebe um código de primeiro acesso.

## Desenvolvimento

```
npm install && npx playwright install chromium
npm test            # servidor, segurança, comentários, importação da Bíblia
npm run test:e2e    # telas no Google e no site (desktop e celular)
npm run build       # gera dist/
```

## 2. Bíblia NVI (YouVersion Platform)

A NVI é da Biblica, Inc. e não pode ser copiada para a planilha. A YouVersion Platform oferece o texto licenciado, de graça para uso não comercial.

1. Acesse **platform.youversion.com**, crie uma conta e registre um app para obter a **App Key**.
2. No Pequeno Dom: **Configurações > Bíblia** → cole a App Key → **Salvar chave**.
3. Escolha **Nova Versão Internacional (NVI)** na lista → **Usar esta versão**.
4. Clique em **Testar leitura (diagnóstico)**. O esperado é algo como "36 versículos reconhecidos em João 3".
   - Se aparecer 0 ou 1, ou se a NVI não estiver na lista, copie o resultado do diagnóstico e envie. O formato exato da API foi deduzido da documentação pública e ainda precisa ser confirmado com a sua chave.
5. (Recomendado) Clique em **Importar Bíblia Livre**. Isso ativa a busca por palavras dentro da Bíblia; os resultados abrem na NVI.

## 3. Assistente IA (Gemini)

1. Crie uma chave em **aistudio.google.com/apikey**.
2. **Privacidade:** no plano gratuito do Gemini, o Google pode usar os textos enviados para melhorar os produtos, e pessoas podem revisá-los. Para um diário pessoal, **ative o faturamento** no projeto da chave; o custo do uso pessoal é baixo e, com isso, os textos não são usados para treinar modelos.
3. **Configurações > Assistente IA** → marque o aviso → cole a chave → **Salvar** → **Ativar IA**.
4. Clique em **Atualizar índice agora** para habilitar a busca por significado. Se quiser, ative a atualização automática.

A IA só age quando você clica em um botão ✦, e nada é aplicado sem a sua aprovação.

## 4. App público para compartilhar

1. Em script.google.com, crie um **novo projeto** chamado `Pequeno Dom - Público`.
2. Cole `Publico.gs` no arquivo de código e crie um arquivo HTML chamado `Publico` com o conteúdo de `Publico.html`.
3. **Implantar > Nova implantação > App da Web** · Executar como: **Eu** · Quem pode acessar: **Qualquer pessoa**.
4. Copie a URL e cole em **Configurações > Compartilhamento** no Pequeno Dom.

Esse projeto só consegue mostrar o item compartilhado a partir do token do link. Ele não tem outras funções acessíveis.

## 5. Roteiro para conferir

- [ ] Abrir o link numa janela anônima: deve aparecer só a tela de login
- [ ] Criar um usuário Membro, fazer o primeiro acesso com o código e conferir que ele vê o mesmo conteúdo
- [ ] Bloquear o usuário e conferir que ele sai e não consegue entrar
- [ ] Instalar o atalho no celular (Configurações > botão "Instalar no aparelho" no menu)
- [ ] Agenda: criar, editar e excluir um compromisso e conferir no Google Calendar
- [ ] Diário: criar uma anotação, editar e ver **Versões (1)**; restaurar a versão anterior
- [ ] Mover para a lixeira e restaurar em Configurações > Lixeira
- [ ] Bíblia: abrir João 3, favoritar, destacar, anotar, criar uma coleção
- [ ] Conectar a anotação a um versículo e a um estudo
- [ ] IA: "Sugerir categoria..." numa anotação → aprovar → salvar
- [ ] Escritos: criar o projeto *Entre o Medo e a Fé*, um capítulo, revisar com IA, ver versões, exportar PDF
- [ ] Testemunho: duas experiências, ordenar por data, gerar roteiro de 5 min
- [ ] Buscar "medo" por palavras e por significado
- [ ] Compartilhar uma anotação, abrir o link numa janela anônima e depois revogar
- [ ] **Configurações > Backup > Testar backup** (deve aparecer "✓ Backup verificado")
- [ ] Restaurar uma aba a partir do backup e desfazer usando o backup de segurança
- [ ] Alternar o modo escuro e abrir no celular

## Limites conhecidos

- **Tamanho de texto:** cada campo aceita até 49.000 caracteres (cerca de 8 mil palavras). Capítulos maiores precisam ser divididos.
- **Formato da YouVersion:** a leitura dos versículos foi feita a partir da documentação. O diagnóstico do passo 2 confirma se está certa.
- **Busca dentro da Bíblia:** usa o índice da Bíblia Livre, porque a YouVersion não permite copiar a Bíblia inteira.
- **Tempo de resposta:** o Apps Script leva de 1 a 3 segundos por operação. A importação da Bíblia Livre leva cerca de 1 minuto.
- **Dados:** continuam na planilha *Pequeno Dom - Dados*. Exportações e backups ficam na pasta *Pequeno Dom* do seu Drive.
