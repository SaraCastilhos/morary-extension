# Morary — Extensão de Navegador (Fase 2)

> Um espaço silencioso para respirar, se entender e seguir. Extensão **Manifest V3** construída com **WXT + React + TypeScript + Tailwind CSS**, 100% local e sem permissões invasivas.

Este repositório é o **código da extensão real** — separado da landing page ([Morary_Projeto-de-Empreendedorismo](https://github.com/SaraCastilhos/Morary_Projeto-de-Empreendedorismo)), que continua servindo o site institucional e a futura Política de Privacidade.

---

## O que a extensão entrega (Fases 1 e 2)

- **Modo Escuro acolhedor (`src/lib/theme.ts` + `src/styles/tokens.css`)**
  - Três opções em Ajustes (**Automático**, **Claro** e **Escuro**) + alternância rápida no topo
  - Paleta verde-musgo noturna (sem preto puro agressivo) sincronizada em todas as telas
- **Background Service Worker (`src/entrypoints/background.ts`)**
  - Pausas programáveis (1h, 2h, 3h ou desligado) via `chrome.alarms`
  - **Horários mais puxados** (fim da tarde / noite) sem repetir no mesmo dia
  - Janela de **Não Perturbe** (inclusive atravessando a meia-noite)
  - Avisos nativos gentis + badge discreto no ícone + atalho global **`Alt+Shift+M`**
- **Sons relaxantes contínuos (`src/entrypoints/offscreen/`)**
  - Motor de áudio via **Web Audio API** dentro de um `chrome.offscreen` document (100% offline, 0 KB de arquivos MP3)
  - 4 paisagens: *Chuva calma*, *Ruído marrom*, *Vento nas folhas* e *Fundo noturno*
  - Volume suave, timer com fade-out via `chrome.alarms` e reprodução contínua mesmo com o painel fechado
- **Pausa guiada (`src/features/breathing/`)**
  - **Respiração Acalmar (4-4-6)** e **Equilibrar / Quadrada (4-4-4-4)** com explicação clara e etapas destacadas ao vivo
  - **Aterramento 5-4-3-2-1** interativo para voltar ao presente
  - Reflexões leves e acolhedoras locais
- **Diário privado (`src/features/journal/` + `src/entrypoints/mic-setup/`)**
  - Escrita livre ou guiada por perguntas opcionais
  - **Fala emocional (áudio local)**: gravação com `MediaRecorder` armazenada em **`IndexedDB`** (`src/lib/audioDb.ts`) + aba dedicada `mic-setup.html` para pedir permissão de microfone sem fechar o popup
- **Humor & Privacidade (`src/features/mood/`, `src/features/settings/`)**
  - Registro de humor (emoji + intensidade + nota curta), gráfico semanal e observação gentil local
  - Zero `host_permissions` (`<all_urls>`), exportar JSON e apagar tudo (incluindo áudios do IndexedDB)

---

## Como rodar e testar

```bash
npm install
npm run compile   # checagem TypeScript
npm run build     # gera .output/chrome-mv3/
npm run dev       # modo desenvolvimento com reload
```

Para carregar no Chrome / Edge / Brave:
1. Abra `chrome://extensions` (ou `edge://extensions`).
2. Ative o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione `.output/chrome-mv3/`.
4. *(Se já estiver carregada, basta clicar em ↻ no card do Morary.)*

---

## Próximos passos (Fase 3 — Lançamento)

- Página de Política de Privacidade na landing page do Morary
- Variações dedicadas do ícone para os 4 estados do companheiro
- Screenshots, banner e publicação na **Chrome Web Store**, **Edge Add-ons** e **Firefox AMO**
