import { sorteioCentral, textoPuro } from '../util.mjs';

const TRACOS = { agility: 'Agilidade', strength: 'Força', finesse: 'Acuidade', instinct: 'Instinto', presence: 'Presença', knowledge: 'Conhecimento', spellcast: 'Conjuração' };
const ALCANCES = { melee: 'Corpo a corpo', veryClose: 'Muito perto', close: 'Perto', far: 'Longe', veryFar: 'Muito longe', self: 'Pessoal' };
const CARGA = { oneHanded: 'Uma mão', twoHanded: 'Duas mãos' };

/** Faixas padrão de preço, em moedas (1 Punhado = 10, 1 Bolsa = 100, 1 Baú = 1000). */
export const FAIXAS_PADRAO = {
    equipamento: { 1: [10, 50], 2: [100, 200], 3: [500, 1000], 4: [1000, 2000] },
    consumivel: { comum: [10, 30], incomum: [30, 80], raro: [100, 300], lendario: [500, 1000] },
    item: { comum: [20, 60], incomum: [100, 200], raro: [400, 800], lendario: [1000, 2000] },
    cortes: [12, 24, 36]
};

/** Número de rolagem (1 a 60) de cada item de saque e consumível, lido das tabelas do sistema. */
const RANKS = new Map();

async function carregarRanks() {
    if (RANKS.size) return;
    const pack = game.packs.get('daggerheart.rolltables');
    if (!pack) return;
    const tabelas = await pack.getDocuments();
    for (const t of tabelas) {
        for (const r of t.results) {
            const uuid = r.documentUuid;
            if (uuid) RANKS.set(uuid, r.range?.[0] ?? null);
        }
    }
}

function raridadePorRank(rank, cortes) {
    if (rank == null) return 'comum';
    if (rank <= cortes[0]) return 'comum';
    if (rank <= cortes[1]) return 'incomum';
    if (rank <= cortes[2]) return 'raro';
    return 'lendario';
}

/** Arredonda para a denominação abaixo da faixa: "3 Bolsas e 3 Punhados" em vez de "3 Bolsas". */
function arredondar(valor, max) {
    const passo = max > 1000 ? 100 : max > 100 ? 10 : 1;
    return Math.max(passo, Math.round(valor / passo) * passo);
}

function moedaNomes() {
    const c = game.settings.get('daggerheart', 'Homebrew')?.currency ?? {};
    const n = (k, p) => (c[k]?.label && !/^(Coins|Handfuls|Bags|Chests)$/.test(c[k].label) ? c[k].label : p);
    return { coins: n('coins', 'Moedas'), handfuls: n('handfuls', 'Punhados'), bags: n('bags', 'Bolsas'), chests: n('chests', 'Baús') };
}

const singular = { Moedas: 'Moeda', Punhados: 'Punhado', Bolsas: 'Bolsa', 'Baús': 'Baú' };

export const daggerheart = {
    id: 'daggerheart',
    estilo: 'dh',
    nomeCarisma: 'Presença',
    nomePovo: 'Ancestralidade',
    tiposAtor: ['character'],
    tiposItem: ['weapon', 'armor', 'consumable', 'loot'],
    usaPatamar: true,
    usaRaridade: true,
    categorias: [
        { id: 'armaPrimaria', nome: 'Armas primárias' },
        { id: 'armaSecundaria', nome: 'Armas secundárias' },
        { id: 'armadura', nome: 'Armaduras' },
        { id: 'consumivel', nome: 'Consumíveis' },
        { id: 'item', nome: 'Itens' }
    ],
    raridades: [
        { id: 'comum', nome: 'Comum' },
        { id: 'incomum', nome: 'Incomum' },
        { id: 'raro', nome: 'Raro' },
        { id: 'lendario', nome: 'Lendário' }
    ],
    camposIndice: ['type', 'system.tier', 'system.secondary', 'system.burden', 'system.attack', 'system.armor', 'system.baseThresholds', 'system.description'],
    pacotesPadrao: ['daggerheart.weapons', 'daggerheart.armors', 'daggerheart.consumables', 'daggerheart.loot'],

    async preparar() {
        await carregarRanks();
    },

    faixas() {
        const s = game.settings.get('loja-premium', 'faixasDaggerheart');
        return foundry.utils.mergeObject(foundry.utils.deepClone(FAIXAS_PADRAO), s ?? {}, { inplace: false });
    },

    /** Lê uma entrada do índice do compêndio e devolve os dados da loja. */
    classificar(e) {
        const sys = e.system ?? {};
        const f = this.faixas();
        let categoria, patamar = null, raridade, magico = false, resumo = '', faixa;
        if (e.type === 'weapon') {
            categoria = sys.secondary ? 'armaSecundaria' : 'armaPrimaria';
            patamar = sys.tier ?? 1;
            const atk = sys.attack ?? {};
            const dano = atk.damage?.main ?? atk.damage?.parts?.[0];
            const tipos = [...(dano?.type ?? [])];
            magico = tipos.includes('magical');
            const v = dano?.value ?? {};
            const formula = v.custom?.enabled ? v.custom.formula : `${v.dice ?? ''}${v.bonus ? `+${v.bonus}` : ''}`;
            resumo = [TRACOS[atk.roll?.trait], ALCANCES[atk.range], formula ? `${formula} ${magico ? 'mág.' : 'fís.'}` : null, CARGA[sys.burden]].filter(Boolean).join(' · ');
            faixa = f.equipamento[patamar];
        } else if (e.type === 'armor') {
            categoria = 'armadura';
            patamar = sys.tier ?? 1;
            const th = sys.baseThresholds ?? {};
            resumo = [`Armadura ${sys.armor?.max ?? '?'}`, th.major ? `Limiares ${th.major}/${th.severe}` : null].filter(Boolean).join(' · ');
            faixa = f.equipamento[patamar];
        } else {
            categoria = e.type === 'consumable' ? 'consumivel' : 'item';
            magico = true;
            raridade = raridadePorRank(RANKS.get(e.uuid), f.cortes);
            faixa = f[categoria][raridade];
            const d = textoPuro(sys.description);
            resumo = d.length > 110 ? `${d.slice(0, 107).trim()}…` : d;
        }
        if (!raridade) raridade = ['comum', 'comum', 'incomum', 'raro', 'lendario'][patamar] ?? 'comum';
        return { categoria, patamar, raridade, magico, resumo, faixa };
    },

    /** O que o item faz, para a ficha ao passar o mouse. */
    ficha(doc) {
        const sys = doc.system ?? {};
        const loc = (t) => (t ? game.i18n.localize(t) : '');
        const atributos = [];
        const habilidades = [];
        const ligadas = { acoes: new Set(), efeitos: new Set() };
        const recursos = sys.itemFeatures ?? {};
        const conf = doc.type === 'armor' ? CONFIG.DH?.ITEM?.armorFeatures : CONFIG.DH?.ITEM?.weaponFeatures;
        for (const [k, f] of Object.entries(recursos)) {
            const c = conf?.[f?.value ?? k];
            (f?.actionIds ?? []).forEach((id) => ligadas.acoes.add(id));
            (f?.effectIds ?? []).forEach((id) => ligadas.efeitos.add(id));
            habilidades.push({ nome: loc(c?.label) || k, texto: textoPuro(loc(c?.description)) });
        }
        if (doc.type === 'weapon') {
            const atk = sys.attack ?? {};
            const dano = atk.damage?.main ?? atk.damage?.parts?.[0];
            const v = dano?.value ?? {};
            const formula = v.custom?.enabled ? v.custom.formula : `${v.dice ?? ''}${v.bonus ? `+${v.bonus}` : ''}`;
            const magico = [...(dano?.type ?? [])].includes('magical');
            atributos.push(['Tipo', sys.secondary ? 'Arma secundária' : 'Arma primária'], ['Traço', TRACOS[atk.roll?.trait]], ['Alcance', ALCANCES[atk.range]],
                ['Dano', formula ? `${formula} ${magico ? 'mágico' : 'físico'}` : null], ['Carga', CARGA[sys.burden]]);
        } else if (doc.type === 'armor') {
            const th = sys.baseThresholds ?? {};
            atributos.push(['Armadura', sys.armor?.max], ['Limiares', th.major ? `${th.major} / ${th.severe}` : null]);
        }
        // Ações e efeitos próprios do item (os de recursos já entraram acima)
        for (const [id, a] of Object.entries(sys.actions ?? {})) {
            if (ligadas.acoes.has(id) || ligadas.acoes.has(a?._id)) continue;
            const texto = textoPuro(a?.description);
            if (a?.name || texto) habilidades.push({ nome: a?.name ?? 'Ação', texto });
        }
        for (const e of doc.effects ?? []) {
            if (ligadas.efeitos.has(e.id)) continue;
            const texto = textoPuro(e.description);
            if (habilidades.some((h) => h.nome.toLowerCase() === String(e.name).toLowerCase())) continue;
            if (texto) habilidades.push({ nome: e.name, texto });
        }
        const d = textoPuro(sys.description);
        return { atributos, habilidades, descricao: d.length > 420 ? `${d.slice(0, 417).trim()}…` : d };
    },

    /** Preço sorteado dentro da faixa, com peso no meio. */
    precoPadrao(info) {
        if (!info.faixa) return null;
        const [min, max] = info.faixa;
        return arredondar(sorteioCentral(min, max), max);
    },

    descricaoCurta(doc) {
        return textoPuro(doc.system?.description).slice(0, 160);
    },

    /* ---------------------------------- Moeda ---------------------------------- */
    unidade: 'moedas',

    saldo(actor) {
        const g = actor?.system?.gold ?? {};
        return (g.chests || 0) * 1000 + (g.bags || 0) * 100 + (g.handfuls || 0) * 10 + (g.coins || 0);
    },

    /** Atualização da ficha para um novo total, mantendo a moeda em denominações. */
    atualizacaoSaldo(total) {
        total = Math.max(0, Math.round(total));
        const chests = Math.floor(total / 1000);
        const bags = Math.floor((total % 1000) / 100);
        const handfuls = Math.floor((total % 100) / 10);
        const coins = total % 10;
        return { 'system.gold.chests': chests, 'system.gold.bags': bags, 'system.gold.handfuls': handfuls, 'system.gold.coins': coins };
    },

    formatarPreco(total) {
        if (total == null) return 'Sem preço';
        return `${Number(total).toLocaleString('pt-BR')} moedas`;
    },

    /** Preço com o desenho da moeda, para os modelos (HTML seguro). */
    precoHTML(total) {
        if (total == null) return '<span class="lp-sem-preco">Sem preço</span>';
        return `<span class="lp-valor" aria-label="${this.formatarPreco(total)}"><i class="lp-moeda-ic" aria-hidden="true"></i>${Number(total).toLocaleString('pt-BR')}</span>`;
    },

    /** Dinheiro de um personagem, com o desenho da moeda. */
    saldoHTML(actor) {
        return this.precoHTML(this.saldo(actor));
    },

    /** O que sobra depois de pagar. */
    trocoHTML(actor, valor) {
        return this.precoHTML(Math.max(0, this.saldo(actor) - valor));
    },

    formatarDenominacoes(total) {
        const n = moedaNomes();
        const partes = [];
        const add = (q, nome) => q && partes.push(`${q} ${q === 1 ? singular[nome] ?? nome : nome}`);
        add(Math.floor(total / 1000), n.chests);
        add(Math.floor((total % 1000) / 100), n.bags);
        add(Math.floor((total % 100) / 10), n.handfuls);
        add(total % 10, n.coins);
        return partes.join(' · ') || `0 ${n.coins}`;
    },

    /* ------------------------------- Personagem -------------------------------- */
    carisma(actor) {
        return Number(actor?.system?.traits?.presence?.value ?? 0);
    },

    povo(actor) {
        return actor?.system?.ancestry?.name ?? actor?.items?.find((i) => i.type === 'ancestry')?.name ?? '';
    },

    async listaPovos() {
        const pack = game.packs.get('daggerheart.ancestries');
        const idx = pack ? await pack.getIndex() : [];
        return [...idx].filter((i) => i.type === 'ancestry').map((i) => i.name).sort();
    },

    /** Arma que usa o maior traço do personagem. */
    combina(actor, item) {
        if (!actor || !['armaPrimaria', 'armaSecundaria'].includes(item.categoria) || !item.traco) return false;
        const tr = actor.system?.traits ?? {};
        const maior = Math.max(...Object.values(tr).map((t) => t?.value ?? -99));
        return (tr[item.traco]?.value ?? -99) >= maior;
    },

    equipado(actor, categoria) {
        if (!actor) return null;
        if (categoria === 'armadura') return actor.items.find((i) => i.type === 'armor' && i.system.equipped) ?? null;
        if (categoria === 'armaPrimaria') return actor.items.find((i) => i.type === 'weapon' && i.system.equipped && !i.system.secondary) ?? null;
        if (categoria === 'armaSecundaria') return actor.items.find((i) => i.type === 'weapon' && i.system.equipped && i.system.secondary) ?? null;
        return null;
    },

    /** Dados extras do índice que a loja guarda na prateleira. */
    extras(e) {
        return { traco: e.system?.attack?.roll?.trait ?? null };
    },

    /** Chance de passar num teste (2d12, par igual é crítico; vantagem soma 1d6, desvantagem tira). */
    chance({ valor = 0, dificuldade = 12, modificador = 0, vantagem = 0 }) {
        const extras = vantagem ? [1, 2, 3, 4, 5, 6].map((x) => x * Math.sign(vantagem)) : [0];
        let ok = 0;
        for (let a = 1; a <= 12; a++) for (let b = 1; b <= 12; b++) for (const x of extras) if (a === b || a + b + x + valor + modificador >= dificuldade) ok++;
        return ok / (144 * extras.length);
    },

    /** Testes que o personagem pode fazer. */
    testes(actor) {
        return Object.entries(TRACOS).filter(([k]) => k !== 'spellcast').map(([id, nome]) => ({ id, nome, valor: Number(actor?.system?.traits?.[id]?.value ?? 0) }));
    },

    /** O bônus dado pelo mestre entra na própria rolagem. */
    rolagemLevaBonus: true,

    /** Abre a rolagem do sistema (experiências, vantagem, Esperança), com o traço já escolhido. */
    rolar(actor, { traco, dificuldade, modificador = 0, vantagem = 0, titulo }) {
        const roll = { type: 'trait', trait: traco };
        if (dificuldade != null) roll.difficulty = Number(dificuldade);
        if (vantagem) roll.advantage = Math.sign(vantagem);
        if (modificador) roll.baseModifiers = [{ label: 'Bônus do mestre', value: Number(modificador) }];
        return actor.rollTrait(traco, { title: titulo, roll });
    },

    /** Avisa quando este personagem rolar os dados de Dualidade, pela loja ou pela ficha. Devolve como parar. */
    ouvirRolagem(actor, fn) {
        const id = Hooks.on('daggerheart.postRollDuality', (config) => {
            const quem = config?.actor?.id ?? config?.source?.actor?.split('.').at(-1);
            if (quem !== actor.id || !config.evaluated) return;
            fn({
                nome: config.item?.name ?? TRACOS[config.roll?.trait],
                ler: () => {
                    const r = config.message?.rolls?.[0] ?? config.evaluated;
                    return { total: r.total, critico: !!r.isCritical, detalhe: r.isCritical ? 'crítico' : r.withHope ? 'com Esperança' : 'com Medo' };
                }
            });
        });
        return () => Hooks.off('daggerheart.postRollDuality', id);
    },
    tracos: TRACOS
};
