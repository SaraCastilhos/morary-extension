/**
 * Micro-reflexões leves e acolhedoras (100% locais, sem API externa).
 * Tom fiel à proposta do Morary: gentil, humano e sem cobranças.
 */
export const REFLECTIONS: string[] = [
  'Você não precisa resolver todo o dia agora. Só o próximo passo — ou apenas esta respiração.',
  'Solte os ombros por um instante. Às vezes a tensão mora no corpo antes mesmo de virar pensamento.',
  'Descansar por dois minutos não atrasa o que importa. Só devolve fôlego para seguir com mais clareza.',
  'Nem todo pensamento urgente é verdadeiro. Observe o que aparece, sem precisar acreditar em tudo.',
  'Sempre existe o "depois". Se agora não for um bom momento, tudo bem continuar devagar.',
  'Pequenas pausas evitam grandes exaustões. Você merece cuidar de si antes de chegar no limite.',
  'Repare no som mais distante que consegue ouvir agora. Voltar para o presente costuma acalmar a pressa.',
  'Fazer o possível de hoje já é o bastante. Seu ritmo não precisa competir com o de ninguém.',
  'Se você falaria com carinho para um amigo cansado, ofereça um pouco dessa gentileza a você também.',
  'Inspire devagar, como quem abre uma janela. Deixe sair o excesso na expiração.',
  'Sentir ansiedade não significa que algo está errado com você — é apenas o corpo tentando proteger demais.',
  'Que tal beber um gole de água e piscar longe da tela por dez segundos?',
  'Nem toda aba precisa ficar aberta agora — nem no navegador, nem na cabeça.',
  'Um dia difícil é só um capítulo, não o livro inteiro. Vá com calma.',
  'Pausar é um ato silencioso de cuidado. Você não precisa provar produtividade o tempo todo.',
];

/** Mensagens curtas para as notificações de intervalo e horários críticos. */
export const INVITE_MESSAGES = {
  interval: [
    'Já faz um tempinho na tela. Que tal respirar com calma por 1 minuto?',
    'Uma pausa pequena agora pode deixar o resto do dia mais leve.',
    'Ei, sem pressa: quer fazer um check-in rápido de como você está?',
  ],
  critical: [
    'O fim do dia costuma pesar mais. Quer tirar um momento silencioso para respirar?',
    'Chegando naquele horário mais corrido. Tudo bem desacelerar um pouquinho agora.',
    'Um convite gentil para fechar a tela por um instante e ouvir seu corpo.',
  ],
  test: ['Este é um convite de teste do Morary. Quando quiser, é só respirar um pouco.'],
};

export function pickRandom<T>(items: T[], exclude?: T): T {
  if (items.length <= 1) return items[0];
  const candidates = exclude ? items.filter((item) => item !== exclude) : items;
  const pool = candidates.length > 0 ? candidates : items;
  return pool[Math.floor(Math.random() * pool.length)];
}
