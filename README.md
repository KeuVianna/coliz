# Coliz — Monitor do Recém-Nascido

Site estático (HTML + CSS + JS), sem build. Arquivos: `index.html`, `style.css`, `app.js`,
`firebase-config.js`, `who-data.js`, `logo.svg`, `favicon.svg`, `manifest.webmanifest`, `firestore.rules`.

## Bebês e crescimento
- **Vários bebês (gêmeos):** botões 1º, 2º… no topo; cada um tem mamadas, sono, fraldas, medidas e histórico próprios. Água da mamãe é compartilhada.
- **Aba Crescimento:** idade, idade gestacional ao nascer e hoje, idade corrigida (prematuros), comparação de peso/comprimento/perímetro cefálico com a referência da OMS (abaixo / na média / acima), curva, alergias e doenças.
- **Histórico:** cada medida, alergia ou doença é uma nova atualização; nada anterior é apagado. O app compara datas e intervalos e sugere possíveis explicações conforme a idade.
- `who-data.js`: parâmetros LMS da OMS (0–24 meses). Dados antigos (1 bebê) são migrados automaticamente, local e na nuvem.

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
