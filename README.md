# Coliz — Monitor do Recém-Nascido

Site estático (HTML + CSS + JS), sem build. Arquivos: `index.html`, `style.css`, `app.js`,
`firebase-config.js`, `logo.svg`, `favicon.svg`, `manifest.webmanifest`, `firestore.rules`.

## Como os dados são salvos
- **Sem login:** tudo é salvo automaticamente no `localStorage` do aparelho.
- **Com login Google:** o app pergunta se pode salvar na nuvem. Se a pessoa disser "agora não",
  continua só no `localStorage`. Se permitir, sincroniza com o Firestore (e mantém cópia local).
- No perfil dá para desligar a nuvem, apagar os dados da nuvem, sair, exportar e importar backup.

## Ativar o login Google + nuvem (Firebase, grátis)
1. https://console.firebase.google.com → **Adicionar projeto**.
2. **Build → Authentication → Começar → Google → Ativar** (escolha o e-mail de suporte).
3. **Build → Firestore Database → Criar banco** (modo produção). Aba **Regras**: cole o conteúdo de `firestore.rules` e publique.
4. **Configurações do projeto (engrenagem) → Seus apps → Web (`</>`)** → registre o app e copie o `firebaseConfig`.
5. Cole os valores em `firebase-config.js`.
6. **Authentication → Configurações → Domínios autorizados** → adicione o endereço do seu site no Netlify
   (ex.: `meusite.netlify.app`). Sem isso o login dá erro "domínio não autorizado".
7. Publique de novo no Netlify.

Os valores do `firebaseConfig` não são segredo; quem protege os dados são as regras do passo 3.

## Publicar no Netlify
- Arraste a pasta inteira em **Deploys** (drag and drop), ou conecte um repositório do GitHub com
  *Publish directory* = `/` e *Build command* vazio.
