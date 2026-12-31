window.WAR_CHANGELOG = [
  {
    version: "v2026.12.29-build0059",
    html: "Adicionada identificação opcional de <strong>cor do exército</strong> e <strong>nickname</strong> na Sala ao Vivo, com marcação automática de atacante/defensor ao tocar nos dados, bolinhas de cor nos históricos de batalhas e trocas, lista de jogadores conectados e avisos de turno na mesa."
  },
  {
    version: "v2026.12.29-build0058",
    html: "Adicionada a <strong>Sala ao Vivo (P2P)</strong> em tempo real entre celulares com código de sala, link direto e <strong>QR Code</strong> automático, além de reconexão automática após recarregar a página (F5). Melhoramos o aviso dos efeitos especiais para aparecer diretamente sobre o quadro de <strong>Resultado da Batalha</strong>, adicionamos rachadura nos dados amarelos na <strong>Conquista Esmagadora</strong>, mudamos o <strong>Ver ordem original</strong> para funcionar enquanto segura o botão (ocultando os placares durante a espiada), corrigimos a persistência do histórico ao reabrir o app e garantimos dados quadrados em navegadores antigos."
  },
  {
    version: "v2026.12.29-build0057",
    html: "Criada a funcionalidade <strong>Calculadora de Reforços</strong> (territórios, continentes e integração com trocas). Corrigido disparo repetido de efeitos ao reordenar, isolamento do Modo Demonstração para não sobrescrever dados salvos, simetria na regra da <strong>Muralha Divina (111×666)</strong>, texto <strong>Ordenado</strong> no botão e fechamento de modais com a tecla <code>Esc</code>."
  },
  {
    version: "v2026.12.29-build0056",
    html: "Efeito <strong>Bunker Trap</strong> renomeado para <strong>Estalingrado</strong> em todo o código, com migração automática de estados salvos antigos."
  },
  {
    version: "v2026.12.29-build0055",
    html: "Corrigido o nome do efeito para <strong>Estalingrado</strong> em todo o código, com migração automática de estados salvos antigos (<code>trap_banker</code> / <code>banker_trap</code>)."
  },
  {
    version: "v2026.12.29-build0054",
    html: "Padronizado o nome do efeito para <strong>Estalingrado</strong> (classes CSS <code>stalingrado</code> / <code>stalingrado-die</code>, chave <code>stalingrado</code>, sons, vibração, demo e textos), com migração automática de estado salvo antigo."
  },
  {
    version: "v2026.12.29-build0053",
    html: "Corrigido o bug visual em que classes CSS de efeitos anteriores (como borda amarela de <strong>Blindado</strong> ou fundo de <strong>Massacre</strong>) permaneciam no quadro de resultado da batalha quando o novo resultado não tinha efeito especial."
  },
  {
    version: "v2026.12.29-build0052",
    html: "O modo <strong>Demo: Tudo</strong> agora aguarda um toque em qualquer lugar da tela para avançar ao próximo efeito, em vez de trocar automaticamente."
  },
  {
    version: "v2026.12.29-build0051",
    html: "Alteradas as cores dos efeitos no quadro de batalha: <strong>Fiasco Coletivo</strong> agora usa amarelo (defesa) e <strong>Humilhação</strong> agora usa roxo (fracasso do ataque)."
  },
  {
    version: "v2026.12.29-build0050",
    html: "Removidos do CSS, metadados, sons e vibração os efeitos órfãos (<code>espelho</code>, <code>fio</code>, <code>trinca</code> e <code>escada</code>), e alterada a cor de <strong>Conquista</strong> para vermelho para destacar a vitória do ataque."
  },
  {
    version: "v2026.12.29-build0049",
    html: "Corrigida a regra do efeito <strong>Conquista</strong>: agora ele dispara apenas quando o ataque elimina todos os dados da defesa (<code>defLoss === dados da defesa</code>) e não cai em nenhum outro efeito especial."
  },
  {
    version: "v2026.12.29-build0048",
    html: "O botão <strong>Ordenar</strong> agora muda de cor para cinza quando vira <strong>Desordenar</strong> (igual ao botão de reset), deixando mais claro quando a batalha está travada. Também adicionamos o efeito <strong>Conquista</strong> como última opção quando o ataque vence ao menos um dado sem cair em nenhum outro efeito especial — disponível também no <strong>Modo Demonstração</strong>."
  },
  {
    version: "v2026.12.29-build0047",
    html: "Separamos as <strong>Notas de Versão</strong> para mostrar apenas as novidades de forma clara e criamos a área de <strong>Configurações</strong> (no ícone de engrenagem no topo), reunindo os efeitos de batalha, o Modo Demonstração, a Auditoria dos dados e o registro de diagnóstico. Também liberamos efeitos especiais em batalhas com quantidades diferentes de dados (como 3 contra 1 ou 2 contra 3) e adicionamos novas animações: <strong>Conquista Esmagadora</strong>, <strong>Davi × Golias</strong>, <strong>Milagre no Empate</strong> e <strong>Humilhação</strong> — todas disponíveis para testar no <strong>Modo Demonstração</strong>."
  },
  {
    version: "v2026.12.28-build0044",
    html: "Removemos alguns efeitos menos usados e deixamos a <strong>Muralha Divina (111×666)</strong> ainda mais marcante, com onda dourada dupla, brilho intenso nos dados amarelos, rachadura nos dados vermelhos, som mais encorpado e vibração mais forte."
  },
  {
    version: "v2026.12.28-build0043",
    html: "Adicionamos o <strong>Modo Demonstração</strong> para você testar na hora cada evento raro e ver todas as animações (incluindo a opção <strong>Demo: Tudo</strong> em sequência automática)."
  },
  {
    version: "v2026.12.28-build0042",
    html: "Melhoramos as animações visuais dos eventos raros: brasas no <strong>Blitzkrieg</strong>, ondas douradas na <strong>Muralha Divina</strong> e poeira cinza no <strong>Fiasco Coletivo</strong>."
  },
  {
    version: "v2026.12.28-build0041",
    html: "Adicionamos eventos raros e divertidos para momentos épicos da partida, com animações, sons, vibração e um selo especial no histórico."
  },
  {
    version: "v2026.12.28-build0040",
    html: "Ajustamos a transição das caveirinhas ao lado dos dados perdedores para ficar mais suave quando o resultado muda."
  },
  {
    version: "v2026.12.28-build0039",
    html: "As caveirinhas laterais agora aparecem em sequência com uma animação suave ao revelar o resultado da batalha."
  },
  {
    version: "v2026.12.28-build0038",
    html: "Trocamos o ícone antigo ao lado dos dados perdedores por uma <strong>caveirinha</strong> mais fácil de enxergar."
  },
  {
    version: "v2026.12.28-build0037",
    html: "Adicionamos um marcador ao lado dos dados derrotados para identificar rapidamente quem perdeu exércitos."
  },
  {
    version: "v2026.12.28-build0036",
    html: "Aumentamos o tamanho das bolinhas dos dados para facilitar a leitura durante a partida."
  },
  {
    version: "v2026.12.28-build0035",
    html: "Os dados perdedores agora ficam rachados nos efeitos especiais de <strong>Massacre</strong> e <strong>Blindado</strong>."
  },
  {
    version: "v2026.12.28-build0034",
    html: "Agora você pode ligar ou desligar os <strong>Efeitos de batalha</strong> quando quiser, e sua escolha fica salva no aparelho."
  },
  {
    version: "v2026.12.28-build0033",
    html: "O efeito de <strong>Massacre (3/3 ATK)</strong> ficou mais impactante, com onda de choque, pulso nos dados vermelhos e um som mais grave e agradável."
  },
  {
    version: "v2026.12.28-build0032",
    html: "Adicionamos os efeitos especiais <strong>Massacre (3/3 ATK)</strong> e <strong>Blindado (3/3 DEF)</strong> quando um lado vence todos os duelos."
  },
  {
    version: "v2026.12.28-build0031",
    html: "Corrigimos o texto de referência estatística da Auditoria 3×3 para <strong>~63% Ataque • ~37% Defesa</strong>."
  },
  {
    version: "v2026.12.28-build0030",
    html: "Agora é possível escolher entre 1.000, 5.000 ou <strong>10.000 batalhas</strong> na Auditoria 3×3."
  },
  {
    version: "v2026.12.28-build0029",
    html: "Corrigimos o botão <strong>Ordenar</strong> para voltar a ficar disponível depois de clicar em <strong>Desordenar</strong>."
  },
  {
    version: "v2026.12.28-build0028",
    html: "Organizamos e corrigimos a numeração das Notas de Versão."
  },
  {
    version: "v2026.12.28-build0027",
    html: "Destacamos a troca atual e deixamos o valor da próxima troca melhor alinhado com os botões."
  },
  {
    version: "v2026.12.28-build0026",
    html: "O botão <strong>Ordenar</strong> agora fica desativado logo após usar <strong>Rolar Tudo</strong>, já que os dados já saem ordenados."
  },
  {
    version: "v2026.12.28-build0025",
    html: "Corrigimos o destaque de vitória e derrota ao usar <strong>Rolar Tudo</strong>, mantendo as cores e bordas consistentes."
  },
  {
    version: "v2026.12.28-build0024",
    html: "Ao voltar para a ordem original (<strong>Desordenar</strong>), removemos os destaques de vencedor dos dados para evitar confusão, mantendo o placar oficial."
  },
  {
    version: "v2026.12.28-build0023",
    html: "O destaque de vitória e derrota passou a acompanhar os dados corretamente ao alternar entre <strong>Ordenar</strong> e <strong>Desordenar</strong>."
  },
  {
    version: "v2026.12.28-build0022",
    html: "Dados vazios agora mostram um cadeado quando a batalha está travada, evitando toques acidentais."
  },
  {
    version: "v2026.12.28-build0021",
    html: "Limpar um dado também limpa o resultado anterior da batalha. Adicionamos a opção de gravar um registro de ações para ajudar a identificar problemas."
  },
  {
    version: "v2026.12.28-build0020",
    html: "Mesmo ao ver a ordem original dos dados no <strong>Desordenar</strong>, o resultado oficial da batalha continua visível."
  },
  {
    version: "v2026.12.28-build0019",
    html: "Após ordenar, o botão muda para <strong>Desordenar</strong> e os dados ficam travados para evitar alterações por engano."
  },
  {
    version: "v2026.12.28-build0018",
    html: "Agora, segurar um dado já lançado serve para limpá-lo, em vez de rolá-lo novamente."
  },
  {
    version: "v2026.12.28-build0017",
    html: "Melhoramos o círculo de progresso ao segurar um dado, ajustamos o título para não cortar no celular e deixamos o topo mais limpo."
  },
  {
    version: "v2026.12.28-build0016",
    html: "Adicionamos proteção contra toques acidentais: para mexer em um dado já lançado é preciso segurar o botão, e o texto da tela não é mais selecionado sem querer."
  },
  {
    version: "v2026.12.28-build0015",
    html: "Deixamos os textos das trocas mais claros, ajustamos o horário de início da partida para não cortar os minutos e refinamos a vibração."
  },
  {
    version: "v2026.12.28-build0014",
    html: "Adicionamos o <strong>Histórico de Batalhas</strong>, salvo automaticamente ao confirmar <strong>Rolar Tudo</strong> ou <strong>Resetar</strong>."
  },
  {
    version: "v2026.12.28-build0013",
    html: "Criamos a janela de <strong>Notas de Versão</strong>, acessível tocando no número da versão no topo da tela."
  },
  {
    version: "v2026.12.28-build0012",
    html: "Adicionamos o botão de <strong>vibração</strong> no topo, com respostas diferentes para cada ação."
  },
  {
    version: "v2026.12.28-build0011",
    html: "Adicionamos efeitos sonoros com botão para silenciar no topo, salvando sua preferência no aparelho."
  },
  {
    version: "v2026.12.28-build0010",
    html: "Ajustamos o tamanho e o alinhamento do botão de resetar dados, inclusive na hora da confirmação."
  },
  {
    version: "v2026.12.28-build0009",
    html: "Pequenos ajustes visuais na interface."
  },
  {
    version: "v2026.12.28-build0008",
    html: "Melhoramos a fluidez ao atualizar os dados na tela."
  },
  {
    version: "v2026.12.28-build0007",
    html: "Versão inicial da série atual."
  }
];
