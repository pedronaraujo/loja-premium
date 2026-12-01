# Loja Premium — escopo combinado

Decisões tomadas com o Pedro (30/11/2026). Serve de referência para o desenvolvimento.

## Princípios
- Compatível com vários sistemas por adaptadores. Primeiro: **Daggerheart** e **Land of Eem**.
- 100% em português (pt-BR).
- Itens importados dos compêndios sem ir direto para a loja: entram nas seções pelo sorteio ou arrastados pelo mestre.
- Estéticas diferentes por sistema: Daggerheart na linha do The Stockpile; Land of Eem na linha das fichas ilustradas do Pedro (pergaminho, molduras douradas, abas em hexágono).

## Preços
- **Daggerheart**: armas e armaduras sorteiam um preço dentro da faixa do patamar (livro base, p. 165), com peso maior no meio e quebrado em denominações (ex.: 3 Bolsas e 3 Punhados). Faixas: P1 1–5 Punhados, P2 1–2 Bolsas, P3 5–10 Bolsas, P4 1–2 Baús.
- Itens de saque e consumíveis: raridade calculada pelo número da tabela de rolagem do sistema (1–12 comum, 13–24 incomum, 25–36 raro, 37–60 lendário), com faixa de preço por raridade. O mestre pode mudar à mão.
- Na loja o preço aparece em moedas totais; o inventário continua em Baús/Bolsas/Punhados/Moedas. O saldo do jogador também aparece convertido.
- **Land of Eem**: custo exato do item ("Silver x2" = 2 Prata). Troca de 3:1 (Cobre, Prata, Ouro, Antiga). Itens mágicos vêm sem preço e o mestre define quando aparecerem.

## Lojas
- Perfis salvos por nome: cada loja guarda estoque, humor e histórico.
- Seções livres criadas pelo mestre, cada uma com sua regra de sorteio (linhas com quantidade, tipos, patamares, raridades, mágicos) e teto de valor total opcional. Cadeado mantém itens no ressorteio. Nada muda sozinho.
- Seção secreta: abre sozinha por item no inventário (só para quem tem), humor mínimo ou evento concluído (para todos), botão manual e acesso individual.

## Funcionalidades
- Humor do lojista (0–100) com desconto/acréscimo; Presença (Daggerheart) / Charme (Eem) dá desconto por ponto que cresce com o humor (2% neutro, ~4% com humor alto, ~0 hostil).
- Pechincha: o jogador pede, o mestre aprova numa janela com dificuldade, bônus, vantagem/desvantagem e consequências (preço ±%, humor ±, fechar a loja), vendo o efeito do humor no preço.
- Roubo: aprovação do mestre; se pego, a loja fecha na hora para ele (e para o grupo de lojas), humor cai, prisão anunciada, guardas escolhidos aparecem na cena atual, combate opcional.
- Eventos de mercado (guerra, festival, fome…) com porta de entrada (API) para o futuro módulo de eventos.
- Compra em grupo com votação dos jogadores (maioria ou unanimidade, escolha do mestre).
- Venda pelos jogadores: caixa limitado do lojista, tipos de item que ele compra, 30% padrão, toda venda aprovada pelo mestre (aceitar, recusar, contraproposta).
- Encomendas: paga adiantado e recebe na próxima reposição.
- Regras por ancestralidade (Daggerheart) / povo (Eem): recusar ou cobrar mais.
- Sem serviços e sem reputação individual.
- Comparar com o item equipado; "Combina com você" (arma do maior traço) como selo, separado do brilho de raridade.
- Mensagens no chat em nome do lojista, com falas sorteadas de uma lista que o mestre marca e completa.
- Grupos de lojas (uma loja pode estar em vários): compartilham humor, fechamento por roubo e eventos concluídos; eventos de cenário só se o mestre marcar.
- Livro-caixa: registro de tudo, anotações manuais, "Gerar mais N" registros falsos (nomes da campanha ou aleatórios), e um livreto manuscrito para os jogadores procurarem pistas.
- Token na cena (imagem do lojista por padrão, trocável) que os jogadores abrem com dois cliques quando a loja está aberta.

## Visual
- Daggerheart: 8 temas (Rústico, Arcano, Nobre/realeza, Sombrio, Natural, Luxuoso/artístico, Periferia urbana, Mercado clandestino) e 4 layouts de fachada (Vitrine, Balcão, Letreiro, Compacto).
- Land of Eem: Pergaminho + os mesmos 8 temas na versão ilustrada.
- Montar tema: seletor peça a peça entre as opções dos temas prontos, cor de destaque própria e botão "Sortear tema".
