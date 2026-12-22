import { novoId } from './util.mjs';
import { novaLoja, novaSecao, regraPadrao } from './loja.mjs';
import { sistema } from './sistemas/index.mjs';

/*
 * Modelos de loja: seções, regras de sorteio e tema já combinados.
 * Cada linha de regra: [mín, máx, categorias, opções]. "raro" sobe a raridade em relação ao patamar escolhido.
 */
const ARMAS_DH = ['armaPrimaria', 'armaSecundaria'];
const ARMAS_EEM = ['laminas', 'impacto', 'haste', 'distancia', 'flexiveis'];

const MODELOS_DH = [
    { id: 'ferraria', nome: 'Ferraria', icone: 'fa-hammer', tema: 'rustico', titulo: 'Mestre ferreiro', nomes: ['Bigorna Rubra', 'Martelo Cantante', 'Forja do Vau'], secoes: [['Armas', [[6, 9, ARMAS_DH]]], ['Armaduras', [[4, 6, ['armadura']]]], ['Sob o balcão', [[1, 2, [...ARMAS_DH, 'armadura'], { acima: 1 }]], true]] },
    { id: 'boticario', nome: 'Boticário', icone: 'fa-flask', tema: 'natural', titulo: 'Boticário', nomes: ['Raiz e Orvalho', 'O Almofariz', 'Folha de Prata'], secoes: [['Poções e tônicos', [[7, 10, ['consumivel']]]], ['Ervas e curiosidades', [[3, 5, ['item']]]]] },
    { id: 'armazem', nome: 'Armazém geral', icone: 'fa-basket-shopping', tema: 'rustico', titulo: 'Comerciante', nomes: ['Armazém da Encruzilhada', 'Tem de Tudo', 'Carroça Cheia'], secoes: [['Mantimentos', [[5, 7, ['consumivel']]]], ['Utilidades', [[5, 7, ['item']]]], ['Para se defender', [[3, 4, ARMAS_DH], [1, 2, ['armadura']]]]] },
    { id: 'arcano', nome: 'Bazar arcano', icone: 'fa-wand-sparkles', tema: 'arcano', titulo: 'Arcanista', nomes: ['Lua de Vidro', 'O Olho Aberto', 'Sétima Estrela'], secoes: [['Relíquias', [[5, 7, ['item'], { raro: 1 }]]], ['Focos e varinhas', [[4, 6, ARMAS_DH, { magico: 'sim' }]]], ['Elixires', [[4, 6, ['consumivel'], { raro: 1 }]]], ['Cofre selado', [[2, 3, ['item'], { raro: 2 }]], true]] },
    { id: 'nobre', nome: 'Casa de luxo', icone: 'fa-crown', tema: 'nobre', titulo: 'Fornecedor da corte', nomes: ['Coroa e Veludo', 'Casa Valdrey', 'O Leão de Ouro'], secoes: [['Armas de cerimônia', [[4, 6, ARMAS_DH, { acima: 1 }]]], ['Armaduras de gala', [[3, 4, ['armadura'], { acima: 1 }]]], ['Joias e raridades', [[4, 5, ['item'], { raro: 2 }]]]] },
    { id: 'clandestino', nome: 'Mercado clandestino', icone: 'fa-mask', tema: 'clandestino', titulo: 'Ninguém importante', nomes: ['A Porta dos Fundos', 'Lanterna Apagada', 'Sem Perguntas'], secoes: [['Hoje temos', [[3, 4, ARMAS_DH], [3, 4, ['consumivel', 'item']]]], ['Não está aqui', [[2, 3, ['item', 'consumivel'], { raro: 2 }], [1, 2, ARMAS_DH, { acima: 1 }]], true]] },
    { id: 'periferia', nome: 'Banca de rua', icone: 'fa-tent', tema: 'periferia', titulo: 'Ambulante', nomes: ['Banca do Beco', 'Sucata & Sorte', 'Pega e Leva'], secoes: [['Na lona', [[4, 6, ['item'], { raro: -1 }], [3, 4, ['consumivel'], { raro: -1 }], [2, 3, ARMAS_DH]]]] }
];

const MODELOS_EEM = [
    { id: 'armazem', nome: 'Armazém', icone: 'fa-basket-shopping', tema: 'pergaminho', titulo: 'Comerciante', nomes: ['Armazém do Brejo', 'Tem de Tudo', 'Carroça Cheia'], secoes: [['Ferramentas', [[4, 6, ['ferramentas']]]], ['Roupas e bolsas', [[3, 5, ['roupas', 'recipientes']]]], ['Mantimentos', [[3, 5, ['consumiveis']]]]] },
    { id: 'ferraria', nome: 'Ferraria', icone: 'fa-hammer', tema: 'rustico', titulo: 'Mestre ferreiro', nomes: ['Bigorna Rubra', 'Martelo Cantante', 'Forja do Vau'], secoes: [['Armas', [[6, 8, ARMAS_EEM]]], ['Armaduras e escudos', [[4, 6, ['armaduras', 'escudos']]]]] },
    { id: 'boticario', nome: 'Alquimista', icone: 'fa-flask', tema: 'natural', titulo: 'Alquimista', nomes: ['Raiz e Orvalho', 'O Almofariz', 'Caldeirão Torto'], secoes: [['Alquimia', [[4, 6, ['alquimicos']]]], ['Consumíveis', [[4, 6, ['consumiveis']]]]] },
    { id: 'bugigangas', nome: 'Loja de bugigangas', icone: 'fa-hat-wizard', tema: 'arcano', titulo: 'Colecionadora', nomes: ['Coisas e Loisas', 'O Sapo Empalhado', 'Gaveta Sem Fundo'], secoes: [['Bugigangas', [[6, 9, ['bugigangas']]]], ['Prateleira alta', [[1, 2, [], { magico: 'sim' }]], true]] },
    { id: 'periferia', nome: 'Banca de rua', icone: 'fa-tent', tema: 'periferia', titulo: 'Ambulante', nomes: ['Banca do Beco', 'Sucata & Sorte', 'Pega e Leva'], secoes: [['Na lona', [[8, 10, []]]]] },
    { id: 'clandestino', nome: 'Mercado clandestino', icone: 'fa-mask', tema: 'clandestino', titulo: 'Ninguém importante', nomes: ['A Porta dos Fundos', 'Lanterna Apagada', 'Sem Perguntas'], secoes: [['Hoje temos', [[5, 7, [...ARMAS_EEM, 'ferramentas']]]], ['Não está aqui', [[2, 3, ['alquimicos', 'bugigangas']]], true]] }
];

const VAZIA = { id: 'vazia', nome: 'Começar do zero', icone: 'fa-plus', tema: null, titulo: '', nomes: ['Nova loja'], secoes: [] };

export function modelos() {
    return [...(sistema()?.estilo === 'eem' ? MODELOS_EEM : MODELOS_DH), VAZIA];
}

const LOJISTAS = ['Marta Fole-Quente', 'Odete Lamparina', 'Bento Três-Dentes', 'Ilda Ventania', 'Rufo Barbacinza', 'Zuleica Pé-de-Vento', 'Tobias Cardoso', 'Nena Torresmo', 'Aurélio Sete-Rios', 'Dona Quitéria', 'Górdio Pedregal', 'Safira Mão-Leve'];
const pegar = (a) => a[Math.floor(Math.random() * a.length)];
export const nomeDeLojista = () => pegar(LOJISTAS);
export const nomeDeLoja = (modeloId) => pegar(modelos().find((m) => m.id === modeloId)?.nomes ?? VAZIA.nomes);

const RARIDADES = ['comum', 'incomum', 'raro', 'lendario'];
const limite = (n) => Math.min(4, Math.max(1, n));

/** Patamar do grupo (Daggerheart), para sugerir ao criar a loja. */
export function patamarDoGrupo() {
    const pcs = game.actors.filter((a) => a.hasPlayerOwner && a.type === 'character').map((a) => Number(a.system?.tier) || 1);
    return pcs.length ? limite(Math.max(...pcs)) : 1;
}

/** Cria a loja (sem salvar) a partir de um modelo. */
export function lojaDoModelo(modeloId, { nome, lojista, patamar = 1 } = {}) {
    const m = modelos().find((x) => x.id === modeloId) ?? VAZIA;
    const dh = sistema().estilo === 'dh';
    const loja = novaLoja({ nome: nome || nomeDeLoja(m.id) });
    loja.lojista.nome = lojista || nomeDeLojista();
    loja.lojista.titulo = m.titulo;
    if (m.tema) loja.tema.base = m.tema;
    if (!m.secoes.length) return loja;
    loja.secoes = m.secoes.map(([nomeSecao, linhas, secreta = false]) => {
        const sec = novaSecao(nomeSecao, secreta);
        sec.regra = {
            ...regraPadrao(),
            linhas: linhas.map(([qtdMin, qtdMax, categorias, o = {}]) => {
                const equip = dh && categorias.length && categorias.every((c) => [...ARMAS_DH, 'armadura'].includes(c));
                const r = limite(patamar + (o.raro ?? 0)) - 1;
                return {
                    id: novoId(), qtdMin, qtdMax, categorias, magico: o.magico ?? 'qualquer',
                    patamares: equip ? [limite(patamar + (o.acima ?? 0))] : [],
                    raridades: dh && !equip && categorias.length ? RARIDADES.slice(Math.max(0, r - 1), r + 1) : []
                };
            })
        };
        return sec;
    });
    return loja;
}
