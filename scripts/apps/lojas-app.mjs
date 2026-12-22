import { MOD, path, novoId, esc, ManterFoco } from '../util.mjs';
import { sistema } from '../sistemas/index.mjs';
import { todasLojas, obterLoja, salvarLoja, apagarLoja, alterarLoja, grupos, humorRotulo } from '../loja.mjs';
import { variaveisTema, estiloInline } from '../temas.mjs';
import { confirmar } from '../dialogo.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Lista de lojas: o mestre cria e organiza; o jogador vê as abertas. */
export class LojasApp extends ManterFoco(HandlebarsApplicationMixin(ApplicationV2)) {
    constructor(options = {}) {
        super(options);
        this.busca = '';
        this.grupo = '';
    }

    static DEFAULT_OPTIONS = {
        id: 'loja-premium-lojas',
        classes: ['loja-premium', 'lp-oficina'],
        window: { title: 'Lojas', resizable: true, icon: 'fa-solid fa-store' },
        position: { width: 760, height: 620 },
        actions: {
            nova: LojasApp.prototype._onNova,
            abrir: LojasApp.prototype._onAbrir,
            gerenciar: LojasApp.prototype._onGerenciar,
            duplicar: LojasApp.prototype._onDuplicar,
            apagar: LojasApp.prototype._onApagar,
            alternar: LojasApp.prototype._onAlternar,
            cena: LojasApp.prototype._onCena,
            estante: LojasApp.prototype._onEstante
        }
    };

    static PARTS = { main: { template: path('templates/lojas.hbs'), templates: [path('templates/partes/fachada-vazia.hbs')], scrollable: ['.lp-hub-lista'] } };

    async _prepareContext() {
        const isGM = game.user.isGM;
        const s = sistema();
        const b = this.busca.trim().toLowerCase();
        const todas = Object.values(todasLojas()).filter((l) => l.sistema === game.system.id && (isGM || l.aberta));
        const gs = grupos().filter((g) => todas.some((l) => l.grupos?.includes(g.id)));
        const lojas = todas
            .filter((l) => (!this.grupo || l.grupos?.includes(this.grupo)) && (!b || [l.nome, l.lojista.nome, ...(l.tags ?? [])].some((t) => t?.toLowerCase().includes(b))))
            .sort((x, y) => (isGM ? y.aberta - x.aberta : 0) || x.nome.localeCompare(y.nome))
            .map((l) => {
                const vars = s ? variaveisTema(l, s.estilo) : {};
                const n = l.secoes.reduce((t, x) => t + (isGM || !x.secreta ? x.itens.length : 0), 0);
                return { id: l.id, loja: { id: l.id }, nome: l.nome, imagem: l.imagem, retrato: l.lojista.retrato, lojista: l.lojista.nome, aberta: l.aberta, meta: [n === 1 ? '1 item' : `${n} itens`, humorRotulo(l.humor)].join(', '), encomendas: isGM ? l.encomendas?.lista?.length ?? 0 : 0, estilo: estiloInline(vars), classes: `lp-estilo-${s?.estilo} ${vars.classes ?? ''}`, temCena: !!game.scenes.get(l.cena?.sceneId) };
            });
        return { isGM, lojas, suportado: !!s, busca: this.busca, muitas: todas.length > 5 || !!gs.length, nenhuma: !todas.length, grupos: gs.map((g) => ({ ...g, sel: g.id === this.grupo })) };
    }

    _onRender(ctx, opts) {
        super._onRender(ctx, opts);
        this.element.querySelector('[name=busca]')?.addEventListener('input', (ev) => { this.busca = ev.target.value; clearTimeout(this._t); this._t = setTimeout(() => this.render(), 150); });
        this.element.querySelector('[name=grupo]')?.addEventListener('change', (ev) => { this.grupo = ev.target.value; this.render(); });
    }

    _onNova() {
        game.modules.get(MOD).api.novaLojaAssistente();
    }

    _onAbrir(_e, t) {
        game.modules.get(MOD).api.abrirLoja(t.dataset.id);
    }

    _onEstante(_e, t) {
        game.modules.get(MOD).api.abrirEstante(t.dataset.id);
    }

    _onGerenciar(_e, t) {
        game.modules.get(MOD).api.gerenciar(t.dataset.id);
    }

    async _onDuplicar(_e, t) {
        const l = obterLoja(t.dataset.id);
        const nova = foundry.utils.deepClone(l);
        Object.assign(nova, { id: novoId(), nome: `${l.nome} (cópia)`, livro: [], aberta: false, barrados: [], pechinchas: {}, encomendas: { ...l.encomendas, lista: [] } });
        delete nova.cena;
        await salvarLoja(nova);
    }

    async _onApagar(_e, t) {
        const l = obterLoja(t.dataset.id);
        const ok = await confirmar(l, { titulo: 'Apagar loja', texto: `<p>Apagar <b>${esc(l.nome)}</b>, com os itens e o livro-caixa? Não dá para desfazer.</p>`, sim: 'Apagar', icone: 'fa-solid fa-trash', perigo: true });
        if (ok) await apagarLoja(t.dataset.id);
    }

    async _onCena(_e, t) {
        await game.scenes.get(obterLoja(t.dataset.id)?.cena?.sceneId)?.view();
    }

    async _onAlternar(_e, t) {
        await alterarLoja(t.dataset.id, (l) => { l.aberta = !l.aberta; });
    }
}
