import { path, ManterFoco, aviso } from '../util.mjs';
import { sistema } from '../sistemas/index.mjs';
import { obterLoja, alterarLoja, lembrar } from '../loja.mjs';
import { entradasDoPacote, itemDaPrateleira, pacotesDisponiveis } from '../catalogo.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const LIMITE = 60;

/** Catálogo: procurar nos compêndios e pôr itens na loja com um clique, já com preço. */
export class CatalogoApp extends ManterFoco(HandlebarsApplicationMixin(ApplicationV2)) {
    constructor(lojaId, secaoId = null, options = {}) {
        super({ ...options, id: `loja-premium-catalogo-${lojaId}` });
        this.lojaId = lojaId;
        this.secaoId = secaoId;
        this.busca = '';
        this.f = { categoria: '', patamar: '', raridade: '', fonte: '' };
        this.limite = LIMITE;
    }

    static DEFAULT_OPTIONS = {
        classes: ['loja-premium', 'lp-oficina'],
        window: { title: 'Adicionar itens', resizable: true, icon: 'fa-solid fa-plus' },
        position: { width: 620, height: 680 },
        actions: {
            por: CatalogoApp.prototype._onPor,
            mais: CatalogoApp.prototype._onMais,
            verItem: CatalogoApp.prototype._onVerItem,
            filtrar: CatalogoApp.prototype._onFiltrar
        }
    };

    static PARTS = { main: { template: path('templates/catalogo.hbs'), scrollable: ['.lp-cat-lista'] } };

    get title() {
        return `Adicionar itens: ${obterLoja(this.lojaId)?.nome ?? ''}`;
    }

    async _entradas(loja) {
        this._pacotes ??= await pacotesDisponiveis();
        const ids = this.f.fonte === '*' ? this._pacotes.map((p) => p.id) : this.f.fonte ? [this.f.fonte] : loja.fontes;
        return (await Promise.all(ids.map((p) => entradasDoPacote(p)))).flat();
    }

    async _prepareContext() {
        const loja = obterLoja(this.lojaId);
        const s = sistema();
        if (!loja) return { vazio: true };
        if (!loja.secoes.some((x) => x.id === this.secaoId)) this.secaoId = loja.secoes[0]?.id;
        const naLoja = new Map();
        for (const sec of loja.secoes) for (const i of sec.itens) naLoja.set(i.uuid, (naLoja.get(i.uuid) ?? 0) + 1);
        const b = this.busca.trim().toLowerCase();
        const { categoria, patamar, raridade } = this.f;
        const lista = (await this._entradas(loja)).filter(({ e, info }) => (!categoria || info.categoria === categoria) && (!patamar || String(info.patamar) === patamar) && (!raridade || info.raridade === raridade) && (!b || e.name.toLowerCase().includes(b) || info.resumo?.toLowerCase().includes(b)))
            .sort((x, y) => x.e.name.localeCompare(y.e.name));
        const cats = Object.fromEntries(s.categorias.map((c) => [c.id, c.nome]));
        const rars = Object.fromEntries(s.raridades.map((c) => [c.id, c.nome]));
        const opcoes = (l, atual) => l.map((x) => ({ ...x, sel: String(x.id) === String(atual) }));
        return {
            loja, busca: this.busca, dh: s.estilo === 'dh',
            secoes: opcoes(loja.secoes.map((x) => ({ id: x.id, nome: x.nome })), this.secaoId),
            fontes: [{ id: '', nome: 'Compêndios desta loja', sel: this.f.fonte === '' }, { id: '*', nome: 'Todos os compêndios', sel: this.f.fonte === '*' }, ...opcoes(this._pacotes, this.f.fonte)],
            categorias: opcoes(s.categorias, categoria), patamares: opcoes([1, 2, 3, 4].map((n) => ({ id: String(n), nome: `Patamar ${n}` })), patamar), raridades: opcoes(s.raridades, raridade),
            itens: lista.slice(0, this.limite).map(({ e, info }) => ({ uuid: e.uuid, nome: e.name, img: e.img, raridade: info.raridade, resumo: info.resumo, meta: [cats[info.categoria], info.patamar ? `Patamar ${info.patamar}` : rars[info.raridade]].filter(Boolean).join(', '), naLoja: naLoja.get(e.uuid) ?? 0 })),
            total: lista.length, resto: Math.max(0, lista.length - this.limite)
        };
    }

    _onRender(ctx, opts) {
        super._onRender(ctx, opts);
        const el = this.element;
        el.querySelector('[name=busca]')?.addEventListener('input', (ev) => {
            this.busca = ev.target.value;
            this.limite = LIMITE;
            clearTimeout(this._t);
            this._t = setTimeout(() => this.render(), 150);
        });
        el.querySelector('[name=secao]')?.addEventListener('change', (ev) => { this.secaoId = ev.target.value; });
        for (const sel of el.querySelectorAll('[data-filtro]')) sel.addEventListener('change', (ev) => { this.f[ev.target.dataset.filtro] = ev.target.value; this.limite = LIMITE; this.render(); });
        for (const l of el.querySelectorAll('[data-uuid][draggable]')) l.addEventListener('dragstart', (ev) => ev.dataTransfer.setData('text/plain', JSON.stringify({ type: 'Item', uuid: l.dataset.uuid })));
    }

    _onFiltrar(_e, t) {
        const { chave, id } = t.dataset;
        this.f[chave] = this.f[chave] === id ? '' : id;
        this.limite = LIMITE;
        this.render();
    }

    _onMais() {
        this.limite += LIMITE;
        this.render();
    }

    async _onVerItem(_e, t) {
        (await fromUuid(t.closest('[data-uuid]').dataset.uuid))?.sheet?.render(true);
    }

    async _onPor(_e, t) {
        const { uuid } = t.closest('[data-uuid]').dataset;
        const achado = (await this._entradas(obterLoja(this.lojaId))).find((x) => x.e.uuid === uuid);
        if (!achado) return aviso('Item não encontrado.', 'warn');
        await alterarLoja(this.lojaId, (l) => {
            lembrar(l, `entrada de ${achado.e.name}`);
            (l.secoes.find((x) => x.id === this.secaoId) ?? l.secoes[0]).itens.push(itemDaPrateleira(achado.e, achado.info));
        });
    }
}
