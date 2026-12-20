/**
 * Micro-reflexões leves, naturais e acolhedoras (100% locais).
 * Linguagem simples, próxima de uma conversa calma — sem frases artificiais.
 */
export const REFLECTIONS: string[] = [
  'Você não precisa resolver o dia inteiro agora. Só o próximo passo — ou só respirar um pouco.',
  'Solta os ombros por um segundo. A gente nem percebe quando trava eles.',
  'Parar dois minutos não atrapalha nada. Às vezes é o que ajuda a voltar com a cabeça no lugar.',
  'Nem todo pensamento apressado precisa de resposta agora. Dá para deixar ele passar.',
  'Se agora não der, tudo bem. Sempre existe o depois.',
  'Bebe um gole de água e olha para longe da tela por alguns segundos.',
  'Fazer o que deu para fazer hoje já está bom. Amanhã você continua.',
  'Que tal se tratar com a mesma paciência que você teria com alguém de quem gosta?',
  'Nem toda aba precisa ficar aberta agora — nem no navegador, nem na cabeça.',
  'Inspira devagar, como se abrisse uma janela. Na saída do ar, deixa o peso ir junto.',
  'Um dia cansativo não diz nada sobre o resto da sua semana. Vai com calma.',
  'Presta atenção no som mais longe que você consegue ouvir agora. Isso costuma ajudar a voltar pro presente.',
  'Sentir ansiedade cansa, mas não significa que você está fazendo algo errado.',
  'Você não precisa estar produtivo o tempo todo para merecer descansar.',
  'Só de parar um pouco aqui já é um cuidado bonito com você.',
];

/** Mensagens curtas para as notificações de intervalo e horários críticos. */
export const INVITE_MESSAGES = {
  interval: [
    'Já faz um tempinho na tela. Quer respirar um pouco?',
    'Pausa rápida? Dois minutinhos só para aliviar os ombros.',
    'Oi, sem pressa: como você está se sentindo agora?',
  ],
  critical: [
    'O fim do dia costuma pesar mais. Quer parar um pouquinho para respirar?',
    'Chegando naquela hora mais corrida. Tudo bem desacelerar agora.',
    'Antes de seguir, que tal um minutinho mais quieto?',
  ],
  test: ['Oi! Esse é um aviso de teste do Morary. Quando quiser, é só pausar por aqui.'],
};

export function pickRandom<T>(items: T[], exclude?: T): T {
  if (items.length <= 1) return items[0];
  const candidates = exclude ? items.filter((item) => item !== exclude) : items;
  const pool = candidates.length > 0 ? candidates : items;
  return pool[Math.floor(Math.random() * pool.length)];
}
