import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

/**
 * Configuração central da extensão Morary (Manifest V3).
 *
 * O WXT usa este arquivo + a pasta `src/entrypoints/` para gerar
 * automaticamente o `manifest.json` final em `.output/chrome-mv3/`.
 *
 * Decisão importante de privacidade e aprovação na loja:
 * - ZERO `host_permissions` (`<all_urls>`). O Morary não lê nem altera
 *   o conteúdo das páginas que a pessoa visita.
 * - Apenas as 5 permissões estritamente necessárias:
 *   - `alarms`: agenda pausas, horários críticos e timer dos sons mesmo com o worker dormindo.
 *   - `storage`: salva humor, diário (texto), ajustes e estado localmente (`chrome.storage.local`).
 *   - `notifications`: envia convites gentis de pausa.
 *   - `sidePanel`: abre o espaço completo de pausa na lateral do navegador.
 *   - `offscreen`: mantém os sons relaxantes tocando em segundo plano (Web Audio API)
 *     mesmo depois que o popup ou painel lateral é fechado.
 */
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: 'Morary — Bem-Estar Emocional',
    short_name: 'Morary',
    description:
      'Um espaço silencioso para respirar, se entender e seguir. Pausas guiadas, sons calmos, diário privado e registro de humor.',
    permissions: ['alarms', 'storage', 'notifications', 'sidePanel', 'offscreen'],
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      128: 'icon/128.png',
    },
    action: {
      default_title: 'Morary — Companheiro de bem-estar',
    },
    // Atalho global configurável pelo usuário em chrome://extensions/shortcuts
    // Evitamos Ctrl+Shift+* para não conflitar com atalhos nativos do navegador.
    commands: {
      'trigger-pause': {
        suggested_key: {
          default: 'Alt+Shift+M',
          mac: 'Alt+Shift+M',
        },
        description: 'Abrir o Morary para uma pausa agora',
      },
    },
  },
});
