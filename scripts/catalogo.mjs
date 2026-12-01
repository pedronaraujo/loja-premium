import { novoId, sortearInt, embaralhar } from './util.mjs';
import { sistema } from './sistemas/index.mjs';

const CACHE = new Map();

/** Entradas classificadas de um compêndio (com cache). */
export async function entradasDoPacote(packId) {
    if (CACHE.has(packId)) return CACHE.get(packId);
    const s = sistema();
    const pack = game.packs.get(packId);
    if (!pack || pack.documentName !== 'Item') return [];
    const idx = await pack.getIndex({ fields: s.camposIndice });
    const lista = [];
    for (const e of idx) {
        if (!s.tiposItem.includes(e.type)) continue;
        e.uuid ??= `Compendium.${packId}.Item.${e._id}`;
        lista.push({ e, info: s.classificar(e, packId) });
    }
    CACHE.set(packId, lista);
    return lista;
}

export function limparCache() {
    CACHE.clear();
}

/** Compêndios de itens disponíveis no mundo, com contagem do que a loja aceita. */
export async function pacotesDisponiveis() {
    const s = sistema();
    const out = [];
    for (const p of game.packs) {
        if (p.documentName !== 'Item') continue;
        if (p.metadata.system && p.metadata.system !== game.system.id) continue;
        const idx = await p.getIndex();
        const n = [...idx].filter((i) => s.tiposItem.includes(i.type)).length;
        if (n) out.push({ id: p.collection, nome: p.title, origem: p.metadata.packageName, quantidade: n });
    }
    return out;
}

/** Monta a entrada da prateleira a partir do índice (ou do documento). */
export function itemDaPrateleira(e, info, extra = {}) {
    const s = sistema();
    return {
        uid: novoId(),
        uuid: e.uuid,
        nome: e.name,
        img: e.img,
        tipo: e.type,
        categoria: info.categoria,
        patamar: info.patamar,
        raridade: info.raridade,
        magico: info.magico,
        resumo: info.resumo,
        preco: s.precoPadrao(info),
        estoque: 1,
        travado: false,
        ...s.extras(e),
        ...extra
    };
}

/** Adiciona à mão um item arrastado (de compêndio, do mundo ou de uma ficha). */
export async function itemDeUuid(uuid) {
    const doc = await fromUuid(uuid);
    if (!doc || doc.documentName !== 'Item') return null;
    const s = sistema();
    if (!s.tiposItem.includes(doc.type)) return null;
    const e = { _id: doc.id, uuid: doc.uuid, name: doc.name, img: doc.img, type: doc.type, system: doc.system.toObject?.() ?? doc.system };
    const pack = doc.pack ?? '';
    return itemDaPrateleira(e, s.classificar(e, pack));
}

function casaLinha(linha, info) {
    if (linha.categorias?.length && !linha.categorias.includes(info.categoria)) return false;
    if (linha.patamares?.length && !linha.patamares.map(Number).includes(Number(info.patamar))) return false;
    if (linha.raridades?.length && !linha.raridades.includes(info.raridade)) return false;
    if (linha.magico === 'sim' && !info.magico) return false;
    if (linha.magico === 'nao' && info.magico) return false;
    return true;
}

/** Quantos itens de cada fonte casariam com uma linha da regra (para mostrar ao mestre). */
export async function contarCandidatos(loja, linha) {
    let n = 0;
    for (const p of loja.fontes) for (const { info } of await entradasDoPacote(p)) if (casaLinha(linha, info)) n++;
    return n;
}

/**
 * Sorteia os itens de uma seção pela regra dela.
 * Itens com cadeado ficam; o resto é trocado. O teto (se houver) limita a soma dos preços.
 */
export async function sortearSecao(loja, secao) {
    const regra = secao.regra;
    const pool = [];
    for (const p of loja.fontes) pool.push(...(await entradasDoPacote(p)));
    const travados = secao.itens.filter((i) => i.travado);
    const usados = new Set(travados.map((i) => i.uuid));
    const novos = [];
    let total = travados.reduce((t, i) => t + (i.preco ?? 0), 0);
    const teto = regra.teto ? Number(regra.teto) : null;
    for (const linha of regra.linhas) {
        const alvo = sortearInt(Number(linha.qtdMin) || 0, Math.max(Number(linha.qtdMin) || 0, Number(linha.qtdMax) || 0));
        let n = 0;
        for (const { e, info } of embaralhar(pool)) {
            if (n >= alvo) break;
            if (usados.has(e.uuid) || !casaLinha(linha, info)) continue;
            const item = itemDaPrateleira(e, info, { estoque: sortearInt(Number(regra.estoqueMin) || 1, Math.max(Number(regra.estoqueMin) || 1, Number(regra.estoqueMax) || 1)) });
            if (teto != null && item.preco != null && total + item.preco > teto) continue;
            usados.add(e.uuid);
            total += item.preco ?? 0;
            novos.push(item);
            n++;
        }
    }
    secao.itens = [...travados, ...novos];
    return { quantidade: novos.length, total };
}
