import { MOD, path, ManterFoco, aviso } from '../util.mjs';
import { sistema } from '../sistemas/index.mjs';
import { salvarLoja } from '../loja.mjs';
import { sortearSecao } from '../catalogo.mjs';
import { variaveisTema, estiloInline } from '../temas.mjs';
import { modelos, lojaDoModelo, nomeDeLoja, nomeDeLojista, patamarDoGrupo } from '../modelos.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Criar uma loja pronta para usar: escolher o tipo, conferir os nomes, abrir. */
export class NovaLojaApp extends ManterFoco(HandlebarsApplicationMixin(ApplicationV2)) {
    constructor(options = {}) {
        super(options);
        this.modelo = modelos()[0].id;
        this.patamar = patamarDoGrupo();
        this.nome = nomeDeLoja(this.modelo);
        this.lojista = nomeDeLojista();
        this.mexeu = false;
    }

    static DEFAULT_OPTIONS = {
        id: 'loja-premium-nova',
        classes: ['loja-premium', 'lp-oficina'],
        window: { title: 'Nova loja', resizable: true, icon: 'fa-solid fa-store' },
        position: { width: 720, height: 'auto' },
        actions: {
            modelo: NovaLojaApp.prototype._onModelo,
            patamar: NovaLojaApp.prototype._onPatamar,
            sortearNome: NovaLojaApp.prototype._onSortearNome,
            criar: NovaLojaApp.prototype._onCriar
        }
    };

    static PARTS = { main: { template: path('templates/nova-loja.hbs') } };

    async _prepareContext() {
        const s = sistema();
        return {
            modelos: modelos().map((m) => ({ ...m, sel: m.id === this.modelo, estilo: m.tema ? estiloInline(variaveisTema({ tema: { base: m.tema } }, s.estilo)) : '', conteudo: m.secoes.length ? m.secoes.filter((x) => !x[2]).map((x) => x[0]).join(', ') : 'Uma seção vazia, do seu jeito', secreta: m.secoes.some((x) => x[2]) })),
            nome: this.nome, lojista: this.lojista, dh: s.estilo === 'dh',
            patamares: [1, 2, 3, 4].map((n) => ({ n, sel: n === this.patamar })), vazia: this.modelo === 'vazia'
        };
    }

    _onRender(ctx, opts) {
        super._onRender(ctx, opts);
        for (const k of ['nome', 'lojista']) this.element.querySelector(`[name=${k}]`)?.addEventListener('input', (ev) => { this[k] = ev.target.value; if (k === 'nome') this.mexeu = true; });
    }

    _onModelo(_e, t) {
        this.modelo = t.dataset.id;
        if (!this.mexeu) this.nome = nomeDeLoja(this.modelo);
        this.render();
    }

    _onPatamar(_e, t) {
        this.patamar = Number(t.dataset.n);
        this.render();
    }

    _onSortearNome(_e, t) {
        if (t.dataset.k === 'nome') { this.nome = nomeDeLoja(this.modelo); this.mexeu = false; } else this.lojista = nomeDeLojista();
        this.element.querySelector(`[name=${t.dataset.k}]`).value = this[t.dataset.k];
    }

    async _onCriar() {
        const loja = lojaDoModelo(this.modelo, { nome: this.nome.trim(), lojista: this.lojista.trim(), patamar: this.patamar });
        let n = 0;
        if (this.modelo !== 'vazia') for (const sec of loja.secoes) n += (await sortearSecao(loja, sec)).quantidade;
        await salvarLoja(loja);
        await this.close();
        const api = game.modules.get(MOD).api;
        api.abrirLoja(loja.id);
        if (this.modelo === 'vazia') api.gerenciar(loja.id);
        aviso(n ? `${loja.nome} criada com ${n} itens. Ela está fechada para os jogadores até você abrir.` : `${loja.nome} criada.`);
    }
}
