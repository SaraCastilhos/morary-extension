# Morary — Extensão de Navegador (MVP · Fase 1)

> Um espaço silencioso para respirar, se entender e seguir. Extensão **Manifest V3** construída com **WXT + React + TypeScript + Tailwind CSS**, 100% local e sem permissões invasivas.

Este repositório é o **código da extensão real** — separado de propósito do repositório da landing page ([Morary_Projeto-de-Empreendedorismo](https://github.com/SaraCastilhos/Morary_Projeto-de-Empreendedorismo)), que continua servindo o site institucional e a futura Política de Privacidade.

---

## O que esta Fase 1 já entrega

- **Background Service Worker (`src/entrypoints/background.ts`)**
  - Pausas em intervalos configuráveis (1h, 2h, 3h ou desligado) usando `chrome.alarms`
  - Verificação de **horários críticos** (fim da tarde / noite) sem repetir no mesmo dia
  - Janela de **Não Perturbe** (trata inclusive virada de meia-noite)
  - Notificações gentis com dois botões: **"Fazer uma pausa"** e **"Agora não (depois)"**
  - Atalho global **`Alt+Shift+M`** para abrir o espaço de pausa na hora
  - Badge discreto no ícone quando o Morary está em estado **Convite**
- **Popup rápido (`src/entrypoints/popup/`)**
  - Estado atual do companheiro (Neutro, Convite, Relaxado, Silencioso)
  - Registro rápido de humor em 1 clique
  - Botão para abrir o Side Panel completo ou escolher *"Depois"* sem culpa
- **Side Panel completo (`src/entrypoints/sidepanel/`)**
  - **Pausa:** respiração guiada sincronizada com o mascote (**4-4-6** e **Box 4-4-4-4**) + reflexões leves locais
  - **Humor:** registro completo (emoji + intensidade + nota breve), gráfico semanal e insight gentil gerado localmente
  - **Ajustes:** intervalo, horários críticos, modo silencioso, botão **Testar convite agora**, exportar JSON e apagar todos os dados
- **Privacidade Local-First**
  - Zero `host_permissions` (`<all_urls>`)
  - Zero conta, zero servidor, zero CDN externo (fontes Playfair Display e DM Sans empacotadas localmente)

---

## Estrutura de pastas

```text
morary-extension/
├── wxt.config.ts                     # Configuração Manifest V3 (permissões e atalho)
├── public/
│   ├── companion/morary.png          # Ilustração do companheiro
│   └── icon/                         # Ícones 16, 32, 48 e 128px
└── src/
    ├── entrypoints/
    │   ├── background.ts             # Service Worker (alarms, notificações, atalho)
    │   ├── popup/                    # Janelinha rápida ao clicar no ícone
    │   └── sidepanel/                # Painel lateral fixo (Pausa, Humor, Ajustes)
    ├── components/
    │   └── CompanionAvatar.tsx       # Mascote nos 4 estados + escala de respiração
    ├── features/
    │   ├── breathing/BreathingView.tsx
    │   ├── mood/MoodView.tsx
    │   └── settings/SettingsView.tsx
    ├── data/reflections.ts           # Micro-reflexões e mensagens de convite
    ├── lib/
    │   ├── types.ts                  # Tipos de domínio e constantes
    │   └── storage.ts                # Persistência em chrome.storage.local
    └── styles/tokens.css             # Tokens HSL e animações do Morary
```

---

## Como rodar e testar no navegador

### 1. Instalar dependências (primeira vez)
```bash
npm install
```

### 2. Gerar o build de produção
```bash
npm run build
```
O WXT gera a extensão pronta na pasta `.output/chrome-mv3/`.

### 3. Carregar no Chrome / Edge / Brave
1. Abra `chrome://extensions` (ou `edge://extensions`).
2. Ative o **Modo do desenvolvedor** no canto superior direito.
3. Clique em **Carregar sem compactação** (*Load unpacked*).
4. Selecione a pasta `.output/chrome-mv3/`.
5. Fixe o ícone do **Morary** na barra do navegador e clique nele!

### 4. Modo desenvolvimento (com reload automático)
```bash
npm run dev
```

### 5. Conferir tipos TypeScript
```bash
npm run compile
```

---

## Próximos passos (Fase 2)

- Sons relaxantes contínuos (Web Audio API + `chrome.offscreen`) com timer
- Escrita guiada e gravação de voz emocional (`IndexedDB` + onboarding de microfone)
- Técnica de aterramento **5-4-3-2-1**
- Variações visuais dedicadas do ícone para cada um dos 4 estados
- Página de Política de Privacidade + publicação na Chrome Web Store, Edge Add-ons e Firefox AMO
