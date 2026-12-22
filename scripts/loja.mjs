import { MOD, novoId, limitar } from './util.mjs';
import { sistema } from './sistemas/index.mjs';

/* ------------------------------------------------------------------ */
/*  Armazenamento: todas as lojas ficam numa configuração do mundo.    */
/* ------------------------------------------------------------------ */

export function todasLojas() {
    return game.settings.get(MOD, 'lojas') ?? {};
}

export function obterLoja(id) {
    const l = todasLojas()[id];
    return l ? foundry.utils.deepClone(l) : null;
}

export function grupos() {
    return game.settings.get(MOD, 'grupos') ?? [];
}

/** Grava uma loja (só o mestre). */
export async function salvarLoja(loja) {
    const todas = foundry.utils.deepClone(todasLojas());
    todas[loja.id] = loja;
    await game.settings.set(MOD, 'lojas', todas);
    return loja;
}

export async function apagarLoja(id) {
    const todas = foundry.utils.deepClone(todasLojas());
    delete todas[id];
    await game.settings.set(MOD, 'lojas', todas);
}

/** Altera uma loja com uma função e grava. */
export async function alterarLoja(id, fn) {
    const loja = obterLoja(id);
    if (!loja) throw new Error('Loja não encontrada.');
    await fn(loja);
    return salvarLoja(loja);
}

/* ------------------------------------------------------------------ */
/*  Desfazer: volta as prateleiras a como estavam antes da última       */
/*  mudança do mestre. Uma compra, venda ou encomenda no meio cancela.  */
/* ------------------------------------------------------------------ */

const DESFAZER = new Map(); // lojaId -> [{ rotulo, secoes, marca }]
const marcaDoLivro = (loja) => `${loja.livro?.length ?? 0}:${loja.livro?.at(-1)?.id ?? ''}:${loja.encomendas?.lista?.length ?? 0}`;

/** Guarda o estado das prateleiras antes de uma mudança. */
export function lembrar(loja, rotulo) {
    const pilha = DESFAZER.get(loja.id) ?? [];
    pilha.push({ rotulo, secoes: foundry.utils.deepClone(loja.secoes), marca: marcaDoLivro(loja) });
    DESFAZER.set(loja.id, pilha.slice(-10));
}

/** Rótulo do que pode ser desfeito agora (ou null). */
export function podeDesfazer(loja) {
    const u = DESFAZER.get(loja.id)?.at(-1);
    return u && u.marca === marcaDoLivro(loja) ? u.rotulo : null;
}

/** Um registro que não mexe nas prateleiras (ex.: entrega de encomendas) não cancela o desfazer. */
export function manterDesfazer(loja) {
    const u = DESFAZER.get(loja.id)?.at(-1);
    if (u) u.marca = marcaDoLivro(loja);
}

export async function desfazer(lojaId) {
    const loja = obterLoja(lojaId);
    if (!loja || !podeDesfazer(loja)) return null;
    const u = DESFAZER.get(lojaId).pop();
    loja.secoes = u.secoes;
    await salvarLoja(loja);
    return u.rotulo;
}

/* ------------------------------------------------------------------ */
/*  Modelo                                                             */
/* ------------------------------------------------------------------ */

export const FALAS_PADRAO = {
    boasVindas: ['Entre, entre! Olhe à vontade.', 'Bem-vindos! Hoje chegou mercadoria nova.', 'Cuidado com as prateleiras, viu?'],
    compra: ['Ótima escolha. Vai durar a vida inteira — a sua, pelo menos.', 'Negócio fechado! Volte sempre.', 'Ah, isso aí vai fazer falta na prateleira.', 'Leve com cuidado, foi feito com carinho.'],
    venda: ['Hum… posso fazer alguma coisa por isso.', 'Já vi melhores, mas fico com ele.', 'Tá bom, tá bom. Negócio fechado.'],
    recusa: ['Não vendo para gente da sua laia.', 'Procure outra loja.', 'Hoje não, nem amanhã.'],
    pechinchaSucesso: ['Você é osso duro de roer… está bem, faço por menos.', 'Só porque fui com a sua cara.'],
    pechinchaFalha: ['Está achando que eu sou bobo?', 'Agora o preço subiu, espertinho.'],
    roubo: ['LADRÃO! Guardas!', 'Eu vi isso! Fora da minha loja!'],
    fechada: ['A loja está fechada para você.'],
    conversa: ['Dizem que a estrada do norte anda perigosa. Leve uma lâmina extra.', 'Meu avô dizia: quem compra barato compra duas vezes.', 'Vi uns encapuzados rondando o poço ontem à noite…', 'Se procura trabalho, o taverneiro sempre sabe de alguém pagando.', 'Esse tempo maluco? Coisa de bruxaria, eu aposto.']
};

export function novaLoja(dados = {}) {
    const s = sistema();
    const id = novoId();
    const falas = Object.fromEntries(Object.entries(FALAS_PADRAO).map(([k, v]) => [k, v.map((texto) => ({ id: novoId(), texto, ativa: true }))]));
    return foundry.utils.mergeObject({
        id,
        sistema: game.system.id,
        nome: 'Nova loja',
        subtitulo: '',
        tags: [],
        imagem: '',
        lojista: { nome: 'Lojista', retrato: '', titulo: '', falas },
        tokenImg: '',
        tema: { base: s?.estilo === 'eem' ? 'pergaminho' : 'rustico', pecas: null, destaque: '' },
        layout: 'vitrine',
        aberta: false,
        barrados: [],
        humor: 50,
        humorVariacao: 25,
        humorACada: s?.estilo === 'eem' ? 9 : 100,
        carismaPorPonto: 2,
        eventos: [],
        grupos: [],
        regrasPovo: [],
        guardas: [],
        fontes: [...(s?.pacotesPadrao ?? [])],
        secoes: [
            { id: novoId(), nome: 'Balcão', secreta: false, condicoes: { itemNome: '', humorMin: null, eventoId: '' }, liberada: false, acesso: [], regra: regraPadrao(), itens: [] }
        ],
        venda: { ativa: true, percentual: 30, categorias: [], aprovacao: true },
        caixa: { limitado: true, valor: s?.estilo === 'eem' ? 60 : 500 },
        compraGrupo: { ativa: true, aprovacao: 'maioria' },
        pechincha: { ativa: true },
        roubo: { ativo: true },
        encomendas: { ativa: true, lista: [] },
        pechinchas: {},
        livro: [],
        nomesLivro: '',
        criada: Date.now()
    }, dados, { inplace: false });
}

export function regraPadrao() {
    return { linhas: [{ id: novoId(), qtdMin: 3, qtdMax: 5, categorias: [], patamares: [], raridades: [], magico: 'qualquer' }], teto: null, estoqueMin: 1, estoqueMax: 3 };
}

export function novaSecao(nome = 'Nova seção', secreta = false) {
    return { id: novoId(), nome, secreta, condicoes: { itemNome: '', humorMin: null, eventoId: '' }, liberada: false, acesso: [], regra: regraPadrao(), itens: [] };
}

/* ------------------------------------------------------------------ */
/*  Preço                                                              */
/* ------------------------------------------------------------------ */

export function humorRotulo(h) {
    if (h < 20) return 'Hostil';
    if (h < 40) return 'Desconfiado';
    if (h < 60) return 'Neutro';
    if (h < 80) return 'Amigável';
    return 'Prestativo';
}

/** Multiplicador do humor: 100 dá o desconto máximo, 0 o acréscimo máximo. */
export function fatorHumor(loja) {
    return 1 - ((loja.humor - 50) / 50) * (loja.humorVariacao / 100);
}

/** Desconto por ponto de Presença/Charme: vale o dobro com humor 100 e zero com humor 0. */
export function pctCarisma(loja, actor) {
    const s = sistema();
    if (!actor || !s) return 0;
    const pontos = s.carisma(actor);
    return pontos * loja.carismaPorPonto * (loja.humor / 50);
}

export function eventosAtivos(loja) {
    return (loja.eventos ?? []).filter((e) => e.ativo);
}

function pctEventos(loja, item) {
    return eventosAtivos(loja).reduce((t, e) => (e.categorias?.length && !e.categorias.includes(item.categoria) ? t : t + Number(e.pct || 0)), 0);
}

/** Regra do lojista para este personagem: primeiro a regra pessoal, depois a de ancestralidade/povo. */
export function regraPovo(loja, actor) {
    const s = sistema();
    if (!actor || !s) return null;
    const regras = loja.regrasPovo ?? [];
    const pessoal = regras.find((r) => r.tipo === 'personagem' && r.actorId === actor.id);
    if (pessoal) return { ...pessoal, povo: actor.name };
    const povo = s.povo(actor).toLowerCase();
    return regras.find((r) => (r.tipo ?? 'povo') === 'povo' && r.povo && r.povo.toLowerCase() === povo) ?? null;
}

export function pechinchaAtiva(loja, actor) {
    const p = actor ? loja.pechinchas?.[actor.id] : null;
    if (!p) return 0;
    if (p.expira && game.time.worldTime > p.expira) return 0;
    return Number(p.pct || 0);
}

/** Preço final de um item para um personagem, com as partes do cálculo. */
export function precoFinal(loja, item, actor) {
    if (item.preco == null) return { preco: null, partes: [] };
    const partes = [];
    let pct = 0;
    const ev = pctEventos(loja, item);
    if (ev) partes.push({ nome: 'Eventos', pct: ev });
    pct += ev;
    const hum = Math.round((fatorHumor(loja) - 1) * 100);
    if (hum) partes.push({ nome: `Humor (${humorRotulo(loja.humor)})`, pct: hum });
    pct += hum;
    const car = -Math.round(pctCarisma(loja, actor));
    if (car) partes.push({ nome: sistema()?.nomeCarisma ?? 'Carisma', pct: car });
    pct += car;
    const pech = pechinchaAtiva(loja, actor);
    if (pech) partes.push({ nome: 'Pechincha', pct: pech });
    pct += pech;
    const rp = regraPovo(loja, actor);
    if (rp?.acao === 'sobretaxa') {
        partes.push({ nome: `Sobretaxa (${rp.povo})`, pct: Number(rp.pct || 0) });
        pct += Number(rp.pct || 0);
    }
    pct = Math.max(-90, pct);
    const preco = Math.max(item.preco > 0 ? 1 : 0, Math.round(item.preco * (1 + pct / 100)));
    return { preco, pct, partes };
}

/* ------------------------------------------------------------------ */
/*  Seções e visibilidade                                              */
/* ------------------------------------------------------------------ */

/** A seção aparece para este personagem? Humor e evento liberam para todos, o item só para quem o tem. */
export function secaoVisivel(loja, secao, actor, isGM = game.user.isGM) {
    if (!secao.secreta) return true;
    if (isGM) return true;
    if (secao.liberada) return true;
    if (actor && secao.acesso?.includes(actor.id)) return true;
    const c = secao.condicoes ?? {};
    if (c.humorMin != null && c.humorMin !== '' && loja.humor >= Number(c.humorMin)) return true;
    if (c.eventoId && loja.eventos?.find((e) => e.id === c.eventoId)?.concluido) return true;
    if (c.itemNome && actor?.items?.some((i) => i.name.toLowerCase() === c.itemNome.toLowerCase())) return true;
    return false;
}

export function lojaFechadaPara(loja, actor) {
    if (!loja.aberta) return true;
    return !!(actor && loja.barrados?.includes(actor.id));
}

/* ------------------------------------------------------------------ */
/*  Grupos de lojas                                                    */
/* ------------------------------------------------------------------ */

/** Lojas que compartilham algum grupo com esta (sem ela). */
export function lojasDoGrupo(loja) {
    if (!loja.grupos?.length) return [];
    return Object.values(todasLojas()).filter((l) => l.id !== loja.id && l.grupos?.some((g) => loja.grupos.includes(g)));
}

/** Aplica uma mudança de humor na loja e no grupo. */
/** Pontos de humor que uma compra rende: 1 a cada X gastos na mesma compra (a sobra não acumula). */
export function humorDaCompra(loja, total) {
    const cada = Number(loja.humorACada ?? (sistema()?.estilo === 'eem' ? 9 : 100));
    if (!cada || cada <= 0) return 0;
    return Math.floor(total / cada);
}

export function variarHumor(loja, delta) {
    loja.humor = limitar(Math.round(loja.humor + delta), 0, 100);
}

/** Espalha humor, barramento e eventos concluídos para as lojas do grupo. */
export async function propagarGrupo(lojaOrigem, { humor = 0, barrar = null, evento = null } = {}) {
    const outras = lojasDoGrupo(lojaOrigem);
    if (!outras.length) return;
    const todas = foundry.utils.deepClone(todasLojas());
    for (const o of outras) {
        const l = todas[o.id];
        if (humor) l.humor = limitar(Math.round(l.humor + humor), 0, 100);
        if (barrar && !l.barrados.includes(barrar)) l.barrados.push(barrar);
        if (evento) {
            const ja = l.eventos.find((e) => e.origemId === evento.id);
            if (ja) Object.assign(ja, { ativo: evento.ativo, concluido: evento.concluido });
            else l.eventos.push({ ...foundry.utils.deepClone(evento), id: novoId(), origemId: evento.id });
        }
    }
    await game.settings.set(MOD, 'lojas', todas);
}

/* ------------------------------------------------------------------ */
/*  Livro-caixa                                                        */
/* ------------------------------------------------------------------ */

export function registrar(loja, entrada) {
    loja.livro ??= [];
    loja.livro.push({ id: novoId(), quando: Date.now(), tempoMundo: game.time.worldTime, ...entrada });
    if (loja.livro.length > 500) loja.livro.splice(0, loja.livro.length - 500);
}
