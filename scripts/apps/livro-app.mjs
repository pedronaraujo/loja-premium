import { MOD, path, novoId, sortearInt, aviso, ManterFoco } from '../util.mjs';
import { sistema } from '../sistemas/index.mjs';
import { obterLoja, alterarLoja } from '../loja.mjs';
import { entradasDoPacote } from '../catalogo.mjs';
import { avisar } from '../socket.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const TIPOS = { compra: 'Compra', venda: 'Venda', roubo: 'Roubo', pechincha: 'Pechincha', encomenda: 'Encomenda', npc: 'Anotação' };

const SILABAS = {
    ini: ['Al', 'Ber', 'Cor', 'Da', 'El', 'Fa', 'Gil', 'Ha', 'Ir', 'Jo', 'Ka', 'Lu', 'Ma', 'Ne', 'Or', 'Pe', 'Qui', 'Ro', 'Sa', 'Te', 'Ul', 'Va', 'Ze', 'Bru', 'Tor', 'Mi', 'Gre', 'Fi'],
    meio: ['ba', 'de', 'li', 'mo', 'ra', 'ne', 'to', 'vi', 'ga', 'ri', 'su', 'la', 'do', 'mi', ''],
    fim: ['n', 'ra', 'lda', 'mir', 'go', 'ta', 'rion', 'lia', 'des', 'nho', 'sa', 'rd', 'vo', 'na', 'lo'],
    sobre: ['da Ponte', 'Ferreira', 'do Moinho', 'Pedregal', 'Barbacinza', 'Mão-Leve', 'da Colina', 'Torresmo', 'Pé-de-Vento', 'Sete-Rios', 'Cardoso', 'Bigorna', 'Ventania', 'Lamparina']
};
const pegar = (a) => a[Math.floor(Math.random() * a.length)];

export function nomeAleatorio() {
    const n = pegar(SILABAS.ini) + pegar(SILABAS.meio) + pegar(SILABAS.fim);
    return Math.random() < 0.6 ? `${n} ${pegar(SILABAS.sobre)}` : n;
}

export class LivroApp extends ManterFoco(HandlebarsApplicationMixin(ApplicationV2)) {
    constructor(lojaId, options = {}) {
        super({ ...options, id: `loja-premium-livro-${lojaId}` });
        this.lojaId = lojaId;
        this.quantos = 20;
    }

    static DEFAULT_OPTIONS = {
        classes: ['loja-premium', 'lp-oficina', 'lp-livro'],
        window: { title: 'Livro-caixa', resizable: true, icon: 'fa-solid fa-book' },
        position: { width: 900, height: 700 },
        actions: {
            gerar: LivroApp.prototype._onGerar,
            nova: LivroApp.prototype._onNova,
            remover: LivroApp.prototype._onRemover,
            ocultar: LivroApp.prototype._onOcultar,
            mostrar: LivroApp.prototype._onMostrar,
            verLivreto: LivroApp.prototype._onVerLivreto,
            limparFalsas: LivroApp.prototype._onLimparFalsas
        }
    };

    static PARTS = { main: { template: path('templates/livro.hbs'), scrollable: ['.lp-livro-lista'] } };

    get title() {
        return `Livro-caixa: ${obterLoja(this.lojaId)?.nome ?? ''}`;
    }

    async _prepareContext() {
        const loja = obterLoja(this.lojaId);
        const s = sistema();
        const t0 = Math.min(...(loja.livro ?? []).map((e) => e.tempoMundo ?? 0), 0);
        const entradas = (loja.livro ?? []).map((e, i) => ({ ...e, i, tipoTxt: TIPOS[e.tipo] ?? e.tipo, valorTxt: e.valor != null ? s.formatarPreco(e.valor) : '', dia: Math.floor(((e.tempoMundo ?? 0) - t0) / 86400) + 1 })).reverse();
        return { loja, entradas, temGeradas: entradas.some((e) => e.gerada), unidade: s.unidade, quantos: this.quantos, nomes: loja.nomesLivro ?? '', tipos: Object.entries(TIPOS).map(([id, nome]) => ({ id, nome })) };
    }

    _onRender(ctx, opts) {
        super._onRender(ctx, opts);
        const el = this.element;
        el.querySelector('[name="quantos"]')?.addEventListener('change', (e) => { this.quantos = Number(e.target.value) || 20; });
        el.querySelector('[name="nomes"]')?.addEventListener('change', (e) => alterarLoja(this.lojaId, (l) => { l.nomesLivro = e.target.value; }));
        for (const inp of el.querySelectorAll('[data-entrada]')) {
            inp.addEventListener('change', (e) => alterarLoja(this.lojaId, (l) => {
                const en = l.livro.find((x) => x.id === e.target.dataset.entrada);
                if (!en) return;
                const c = e.target.dataset.c;
                en[c] = c === 'valor' ? (e.target.value === '' ? null : Number(e.target.value)) : e.target.value;
            }));
        }
    }

    /** Gera entradas falsas de NPCs no meio do livro, para esconder a pista. */
    async _onGerar() {
        const loja = obterLoja(this.lojaId);
        const lista = (loja.nomesLivro ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
        const pool = [];
        for (const sec of loja.secoes) pool.push(...sec.itens.map((i) => ({ nome: i.nome, preco: i.preco })));
        if (pool.length < 10) for (const p of loja.fontes) for (const { e, info } of (await entradasDoPacote(p)).slice(0, 200)) pool.push({ nome: e.name, preco: sistema().precoPadrao(info) });
        if (!pool.length) return aviso('A loja não tem itens para inventar compras.', 'warn');
        const tempos = (loja.livro ?? []).map((e) => e.tempoMundo ?? 0);
        const fim = Math.max(game.time.worldTime, ...tempos);
        const ini = Math.min(fim - 86400 * 12, ...tempos);
        const novas = [];
        for (let i = 0; i < this.quantos; i++) {
            const it = pegar(pool);
            const venda = Math.random() < 0.25;
            const qtd = Math.random() < 0.2 ? sortearInt(2, 4) : 1;
            const quem = lista.length && Math.random() < 0.7 ? pegar(lista) : nomeAleatorio();
            const base = it.preco ?? sortearInt(5, 60);
            const valor = Math.max(1, Math.round(base * qtd * (venda ? 0.3 : 1) * (0.85 + Math.random() * 0.3)));
            novas.push({ id: novoId(), tipo: venda ? 'venda' : 'compra', quem, texto: `${qtd > 1 ? `${qtd}× ` : ''}${it.nome}`, valor, quando: Date.now(), tempoMundo: Math.round(ini + Math.random() * (fim - ini)), gerada: true });
        }
        await alterarLoja(this.lojaId, (l) => {
            l.livro = [...(l.livro ?? []), ...novas].sort((a, b) => (a.tempoMundo ?? 0) - (b.tempoMundo ?? 0));
        });
        aviso(`${novas.length} registros inventados misturados ao livro. Edite o que quiser.`);
    }

    async _onNova() {
        await alterarLoja(this.lojaId, (l) => { l.livro.push({ id: novoId(), tipo: 'npc', quem: 'Alguém', texto: 'Comprou…', valor: null, quando: Date.now(), tempoMundo: game.time.worldTime }); });
    }

    async _onRemover(_e, t) {
        await alterarLoja(this.lojaId, (l) => { l.livro = l.livro.filter((x) => x.id !== t.dataset.id); });
    }

    async _onOcultar(_e, t) {
        await alterarLoja(this.lojaId, (l) => { const en = l.livro.find((x) => x.id === t.dataset.id); if (en) en.oculto = !en.oculto; });
    }

    async _onLimparFalsas() {
        await alterarLoja(this.lojaId, (l) => { l.livro = l.livro.filter((x) => !x.gerada); });
    }

    _onMostrar() {
        avisar('livreto', { lojaId: this.lojaId }, game.users.filter((u) => !u.isGM && u.active).map((u) => u.id));
        aviso('Livreto mostrado aos jogadores.');
    }

    _onVerLivreto() {
        new LivretoApp(this.lojaId).render(true);
    }
}

/** O livro como os jogadores veem: páginas manuscritas, para procurar com os olhos. */
export class LivretoApp extends HandlebarsApplicationMixin(ApplicationV2) {
    constructor(lojaId, options = {}) {
        super({ ...options, id: `loja-premium-livreto-${lojaId}` });
        this.lojaId = lojaId;
        this.pagina = 0;
    }

    static DEFAULT_OPTIONS = {
        classes: ['loja-premium', 'lp-livreto-janela'],
        window: { title: 'Livro de registros', resizable: true, icon: 'fa-solid fa-book-open' },
        position: { width: 940, height: 680 },
        actions: {
            antes: LivretoApp.prototype._onAntes,
            depois: LivretoApp.prototype._onDepois
        }
    };

    static PARTS = { main: { template: path('templates/livreto.hbs') } };

    static POR_PAGINA = 9;

    get title() {
        return `Livro de registros: ${obterLoja(this.lojaId)?.nome ?? ''}`;
    }

    async _prepareContext() {
        const loja = obterLoja(this.lojaId);
        const s = sistema();
        const visiveis = (loja.livro ?? []).filter((e) => !e.oculto);
        const n = LivretoApp.POR_PAGINA;
        const totalPag = Math.max(1, Math.ceil(visiveis.length / n));
        const par = Math.min(this.pagina, Math.max(0, Math.ceil(totalPag / 2) - 1));
        this.pagina = par;
        const t0 = Math.min(...visiveis.map((e) => e.tempoMundo ?? 0), 0);
        const mapa = (e) => ({
            dia: Math.floor(((e.tempoMundo ?? 0) - t0) / 86400) + 1,
            quem: e.quem, texto: e.texto,
            verbo: e.tipo === 'venda' ? 'vendeu' : e.tipo === 'compra' ? 'levou' : e.tipo === 'encomenda' ? 'encomendou' : '',
            valor: e.valor != null ? s.formatarDenominacoes(e.valor) : '',
            inclinacao: ((e.id.charCodeAt(0) % 5) - 2) * 0.3,
            recuo: (e.id.charCodeAt(1) % 4) * 4
        });
        const esq = visiveis.slice(par * 2 * n, par * 2 * n + n).map(mapa);
        const dir = visiveis.slice(par * 2 * n + n, par * 2 * n + 2 * n).map(mapa);
        return { loja, esq, dir, paginaTxt: `${par * 2 + 1}–${par * 2 + 2} de ${totalPag}`, temAntes: par > 0, temDepois: (par + 1) * 2 < totalPag, eem: s.estilo === 'eem' };
    }

    _onAntes() { this.pagina--; this.render(); }
    _onDepois() { this.pagina++; this.render(); }
}
