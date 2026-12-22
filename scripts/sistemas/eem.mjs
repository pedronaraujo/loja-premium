import { textoPuro } from '../util.mjs';

/** Valor de cada moeda em Cobre (troca de 3:1). */
const VALOR = { copper: 1, silver: 3, gold: 9, ancient: 27 };
const NOME = { copper: 'Cobre', silver: 'Prata', gold: 'Ouro', ancient: 'Antiga' };
const DE_TEXTO = { copper: 'copper', cobre: 'copper', silver: 'silver', prata: 'silver', gold: 'gold', ouro: 'gold', ancient: 'ancient', antiga: 'ancient' };

const TRACO_CATEGORIA = {
    bladed: 'laminas', blunt: 'impacto', polearm: 'haste', ranged: 'distancia', flexible: 'flexiveis',
    armorLight: 'armaduras', armorMedium: 'armaduras', armorHeavy: 'armaduras', armorPiecemeal: 'armaduras', armorMount: 'armaduras',
    armorSmallShield: 'escudos', armorMediumShield: 'escudos', armorLargeShield: 'escudos',
    clothing: 'roupas', containerSmall: 'recipientes', containerMedium: 'recipientes', containerLarge: 'recipientes',
    tool: 'ferramentas', trinket: 'bugigangas', alchemical: 'alquimicos', consumable: 'consumiveis'
};

const TRACO_NOME = {
    alchemical: 'Alquímico', armorHeavy: 'Armadura pesada', armorLargeShield: 'Escudo grande', armorLight: 'Armadura leve', armorMedium: 'Armadura média',
    armorMediumShield: 'Escudo médio', armorMount: 'Armadura de montaria', armorPiecemeal: 'Armadura improvisada', armorSmallShield: 'Escudo pequeno',
    bladed: 'Lâmina', blunt: 'Impacto', clothing: 'Roupa', consumable: 'Consumível', containerLarge: 'Recipiente grande', containerMedium: 'Recipiente médio',
    containerSmall: 'Recipiente pequeno', flexible: 'Flexível', polearm: 'Haste', ranged: 'À distância', tool: 'Ferramenta', trinket: 'Bugiganga'
};

/** "Silver x2" → 6 (em Cobre). Devolve null se não houver custo. */
const PERICIAS = {
    charm: 'Charme', inspire: 'Inspirar', mettle: 'Brio', perception: 'Percepção',
    athletics: 'Atletismo', intimidate: 'Intimidação', might: 'Potência', vitality: 'Vitalidade',
    nimbleness: 'Agilidade', search: 'Busca', sneak: 'Furtividade', trickery: 'Trapaça',
    lore: 'Conhecimento', realms: 'Terras', tinker: 'Gambiarra', wilderness: 'Sobrevivência'
};

export function lerCusto(texto) {
    const m = String(texto ?? '').trim().toLowerCase().match(/^([a-zà-ú]+)\s*(?:x\s*(\d+))?$/);
    if (!m) return null;
    const chave = DE_TEXTO[m[1]];
    if (!chave) return null;
    return VALOR[chave] * Number(m[2] ?? 1);
}

function eMagico(e, pacote) {
    if (pacote && /magic|magico|mágico/i.test(pacote)) return true;
    return /item m[aá]gico|magic item/i.test(String(e.system?.description ?? ''));
}

export const eem = {
    id: 'land-of-eem-rpg',
    estilo: 'eem',
    nomeCarisma: 'Charme',
    nomePovo: 'Povo',
    tiposAtor: ['player'],
    tiposItem: ['gear'],
    usaPatamar: false,
    usaRaridade: false,
    categorias: [
        { id: 'laminas', nome: 'Lâminas' }, { id: 'impacto', nome: 'Impacto' }, { id: 'haste', nome: 'Haste' },
        { id: 'distancia', nome: 'À distância' }, { id: 'flexiveis', nome: 'Flexíveis' }, { id: 'armaduras', nome: 'Armaduras' },
        { id: 'escudos', nome: 'Escudos' }, { id: 'roupas', nome: 'Roupas' }, { id: 'recipientes', nome: 'Recipientes' },
        { id: 'ferramentas', nome: 'Ferramentas' }, { id: 'bugigangas', nome: 'Bugigangas' }, { id: 'alquimicos', nome: 'Alquímicos' },
        { id: 'consumiveis', nome: 'Consumíveis' }, { id: 'outros', nome: 'Outros' }
    ],
    raridades: [],
    camposIndice: ['type', 'system.traitType', 'system.cost', 'system.slots', 'system.description'],
    pacotesPadrao: ['land-of-eem-rpg.mundane-items'],

    async preparar() {},

    classificar(e, pacote) {
        const sys = e.system ?? {};
        const magico = eMagico(e, pacote);
        const custo = lerCusto(sys.cost);
        const resumo = [TRACO_NOME[sys.traitType] ?? null, sys.slots != null ? `${sys.slots} ${sys.slots === 1 ? 'espaço' : 'espaços'}` : null].filter(Boolean).join(' · ');
        return { categoria: TRACO_CATEGORIA[sys.traitType] ?? 'outros', patamar: null, raridade: magico ? 'magico' : null, magico, resumo, custo, traitNome: TRACO_NOME[sys.traitType] ?? '—', espacos: sys.slots ?? null };
    },

    /** O Land of Eem traz o custo exato no item. Itens mágicos vêm sem preço. */
    precoPadrao(info) {
        return info.custo ?? null;
    },

    /** O que o item faz, para a ficha ao passar o mouse. */
    ficha(doc) {
        const sys = doc.system ?? {};
        const lista = (v) => (Array.isArray(v) ? v.map((x) => x?.name ?? x?.label ?? x).filter((x) => typeof x === 'string').join(', ') : null);
        const atributos = [
            ['Tipo', TRACO_NOME[sys.traitType]],
            ['Espaços', sys.slots],
            ['Custo de tabela', lerCusto(sys.cost) != null ? this.formatarPreco(lerCusto(sys.cost)) : sys.cost || null],
            ['Marcas', lista(sys.tags) || lista(sys.qualities) || null]
        ];
        const habilidades = [];
        for (const e of doc.effects ?? []) {
            const texto = textoPuro(e.description);
            if (texto) habilidades.push({ nome: e.name, texto });
        }
        const d = textoPuro(sys.description);
        return { atributos, habilidades, descricao: d.length > 420 ? `${d.slice(0, 417).trim()}…` : d };
    },

    descricaoCurta(doc) {
        return textoPuro(doc.system?.description).slice(0, 160);
    },

    /* ---------------------------------- Moeda ---------------------------------- */
    unidade: 'cobre',

    saldo(actor) {
        const c = actor?.system?.coins ?? {};
        return Object.entries(VALOR).reduce((t, [k, v]) => t + (c[k] || 0) * v, 0);
    },

    /** Devolve o troco em moedas, preferindo as maiores. */
    atualizacaoSaldo(total) {
        total = Math.max(0, Math.round(total));
        const out = {};
        for (const k of ['ancient', 'gold', 'silver', 'copper']) {
            out[`system.coins.${k}`] = Math.floor(total / VALOR[k]);
            total %= VALOR[k];
        }
        return out;
    },

    /** Paga ou recebe mexendo o mínimo nas moedas que o personagem já tem (troco nas menores). */
    atualizacaoDelta(actor, delta) {
        const c = { copper: 0, silver: 0, gold: 0, ancient: 0, ...(actor?.system?.coins ?? {}) };
        const ordem = ['copper', 'silver', 'gold', 'ancient'];
        if (delta >= 0) {
            let r = delta;
            for (const k of [...ordem].reverse()) { const q = Math.floor(r / VALOR[k]); c[k] += q; r -= q * VALOR[k]; }
        } else {
            let p = -delta;
            for (const k of ordem) { const q = Math.min(c[k], Math.floor(p / VALOR[k])); c[k] -= q; p -= q * VALOR[k]; }
            while (p > 0) {
                const k = ordem.find((x) => c[x] > 0 && VALOR[x] >= p) ?? ordem.find((x) => c[x] > 0);
                if (!k) break;
                c[k] -= 1;
                let troco = VALOR[k] - p;
                p = Math.max(0, p - VALOR[k]);
                for (const m of [...ordem].reverse()) { if (VALOR[m] >= VALOR[k]) continue; const q = Math.floor(troco / VALOR[m]); c[m] += q; troco -= q * VALOR[m]; }
            }
        }
        return Object.fromEntries(ordem.map((k) => [`system.coins.${k}`, c[k]]));
    },

    formatarPreco(total) {
        if (total == null) return 'Sem preço';
        return this.formatarDenominacoes(total);
    },

    /** Preço com o desenho de cada moeda, para os modelos (HTML seguro). */
    precoHTML(total) {
        if (total == null) return '<span class="lp-sem-preco">Sem preço</span>';
        let t = Math.max(0, Math.round(total));
        const q = {};
        for (const k of ['ancient', 'gold', 'silver', 'copper']) {
            q[k] = Math.floor(t / VALOR[k]);
            t %= VALOR[k];
        }
        return this.moedasHTML(q, this.formatarPreco(total));
    },

    /** Um punhado de moedas, do jeito que está na ficha (sem trocar por maiores). */
    moedasHTML(moedas, texto = '') {
        const partes = [];
        for (const k of ['ancient', 'gold', 'silver', 'copper']) {
            const q = moedas[k] || 0;
            if (q) partes.push(`<span class="lp-den"><i class="lp-moeda-ic lp-ic-${k}" aria-hidden="true"></i>${q}</span>`);
        }
        return `<span class="lp-valor" aria-label="${texto}">${partes.join('') || '<span class="lp-den"><i class="lp-moeda-ic lp-ic-copper"></i>0</span>'}</span>`;
    },

    saldoHTML(actor) {
        return this.moedasHTML(actor?.system?.coins ?? {}, this.formatarPreco(this.saldo(actor)));
    },

    trocoHTML(actor, valor) {
        const m = this.atualizacaoDelta(actor, -Math.min(valor, this.saldo(actor)));
        return this.moedasHTML(Object.fromEntries(Object.entries(m).map(([k, v]) => [k.split('.').at(-1), v])));
    },

    formatarDenominacoes(total) {
        const partes = [];
        let t = Math.round(total);
        for (const k of ['ancient', 'gold', 'silver', 'copper']) {
            const q = Math.floor(t / VALOR[k]);
            t %= VALOR[k];
            if (q) partes.push(`${q} ${NOME[k]}`);
        }
        return partes.join(', ') || '0 Cobre';
    },

    moedasDetalhe(actor) {
        const c = actor?.system?.coins ?? {};
        return ['copper', 'silver', 'gold', 'ancient'].map((k) => ({ chave: k, nome: NOME[k], quantidade: c[k] || 0 }));
    },

    /* ------------------------------- Personagem -------------------------------- */
    carisma(actor) {
        return Number(actor?.system?.skills?.charm ?? 0);
    },

    povo(actor) {
        return actor?.system?.folk ?? '';
    },

    async listaPovos() {
        const nomes = new Set(game.actors.filter((a) => a.type === 'player').map((a) => a.system.folk).filter(Boolean));
        return [...nomes].sort();
    },

    combina() {
        return false;
    },

    equipado() {
        return null;
    },

    extras(e) {
        return { traitNome: TRACO_NOME[e.system?.traitType] ?? '—', espacos: e.system?.slots ?? null };
    },

    /** Chance de passar num teste (1d12; com vantagem fica o maior de dois, com desvantagem o menor). */
    chance({ valor = 0, dificuldade = 9, modificador = 0, vantagem = 0 }) {
        const p = Math.min(1, Math.max(0, (13 - (dificuldade - valor - modificador)) / 12));
        return vantagem > 0 ? 1 - (1 - p) ** 2 : vantagem < 0 ? p * p : p;
    },

    /** Testes que o personagem pode fazer. */
    testes(actor) {
        return Object.entries(PERICIAS).map(([id, nome]) => ({ id, nome, valor: Number(actor?.system?.skills?.[id] ?? 0) }));
    },

    /** O diálogo do sistema não recebe bônus de fora: a janela do teste soma depois. */
    rolagemLevaBonus: false,

    /** Abre a rolagem de perícia do sistema. Sem ela, rola 1d12 + perícia. */
    async rolar(actor, { traco, titulo, vantagem = 0 }) {
        const dados = await import(foundry.utils.getRoute('systems/land-of-eem-rpg/system/dice.js')).catch(() => null);
        if (dados?.rollSkill) return dados.rollSkill(actor, traco, true);
        const dado = vantagem > 0 ? '2d12kh' : vantagem < 0 ? '2d12kl' : '1d12';
        const roll = await new Roll(`${dado} + ${Number(actor?.system?.skills?.[traco] ?? 0)}`).evaluate();
        return roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${titulo} (${PERICIAS[traco] ?? traco})` });
    },

    /** Avisa quando este personagem rolar algo no chat, pela loja ou pela ficha. Devolve como parar. */
    ouvirRolagem(actor, fn) {
        const id = Hooks.on('createChatMessage', (msg) => {
            if (msg.author?.id !== game.user.id || msg.speaker?.actor !== actor.id || !msg.rolls?.length) return;
            fn({ nome: null, ler: () => ({ total: msg.rolls[0].total, critico: false, detalhe: '' }) });
        });
        return () => Hooks.off('createChatMessage', id);
    }
};
