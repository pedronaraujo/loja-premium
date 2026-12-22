import { path, aviso, comSinal, ManterFoco } from '../util.mjs';
import { obterLoja } from '../loja.mjs';
import { sistema } from '../sistemas/index.mjs';
import { variaveisTema } from '../temas.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * O teste, na tela de quem rola.
 * 1) Escolher o traço ou a perícia (abre a rolagem do sistema) ou rolar por uma habilidade da ficha.
 * 2) Conferir o resultado, somar o que uma habilidade der, e entregar ao mestre.
 */
export class TesteApp extends ManterFoco(HandlebarsApplicationMixin(ApplicationV2)) {
    constructor(dados, aoFim) {
        const loja = obterLoja(dados.lojaId);
        const s = sistema();
        const vars = variaveisTema(loja, s.estilo);
        super({ id: `loja-premium-teste-${dados.id}`, classes: ['lp-dlg', 'lp-dlg-tema', `lp-estilo-${s.estilo}`, ...(vars.classes ?? '').split(' ').filter(Boolean)], window: { title: dados.titulo } });
        this.dados = dados;
        this.vars = vars;
        this.aoFim = aoFim;
        this.rolagem = null;
        this.extra = 0;
        this.nosso = null; // teste rolado pelos botões desta janela
    }

    static DEFAULT_OPTIONS = {
        window: { icon: 'fa-solid fa-dice', resizable: false },
        position: { width: 440, height: 'auto' },
        actions: {
            rolar: TesteApp.prototype._onRolar,
            usar: TesteApp.prototype._onUsar,
            outro: TesteApp.prototype._onOutro,
            desistir: TesteApp.prototype._onDesistir
        }
    };

    static PARTS = { main: { template: path('templates/teste.hbs') } };

    get actor() {
        return game.actors.get(this.dados.actorId);
    }

    /** Resultado de agora: se os dados foram rolados de novo pelo chat, vale o último. */
    get total() {
        if (!this.rolagem) return null;
        return this.rolagem.ler().total + (this.rolagem.comBonus ? 0 : Number(this.dados.modificador) || 0) + (Number(this.extra) || 0);
    }

    async _prepareContext() {
        const s = sistema();
        const d = this.dados;
        const r = this.rolagem?.ler();
        return {
            actor: this.actor, dh: s.estilo === 'dh',
            testes: s.testes(this.actor).map((t) => ({ ...t, valorTxt: comSinal(Number(t.valor) || 0), sugerido: t.id === d.traco })),
            dificuldade: d.dificuldade, temDificuldade: d.dificuldade != null,
            modificadorTxt: d.modificador ? comSinal(d.modificador) : '', vantagem: d.vantagem > 0, desvantagem: d.vantagem < 0,
            rolou: !!this.rolagem, nome: this.rolagem?.nome, detalhe: r?.detalhe, dado: r?.total,
            somaBonus: this.rolagem && !this.rolagem.comBonus && d.modificador ? comSinal(d.modificador) : '',
            extra: this.extra, total: this.total, rolando: !!this.nosso
        };
    }

    _onFirstRender(ctx, opts) {
        super._onFirstRender?.(ctx, opts);
        for (const [k, v] of Object.entries(this.vars)) if (k.startsWith('--')) this.element.style.setProperty(k, v);
        // Qualquer rolagem deste personagem conta: a dos botões ou a de uma habilidade da ficha
        this._parar = sistema().ouvirRolagem(this.actor, (r) => {
            const deBotao = this.nosso;
            this.rolagem = { ...r, nome: r.nome ?? deBotao?.nome ?? 'Habilidade da ficha', comBonus: !!deBotao && sistema().rolagemLevaBonus };
            this.extra = 0;
            this.nosso = null;
            // Espera a mensagem entrar no chat antes de mostrar
            setTimeout(() => { if (this.rendered) { this.render(); this.bringToFront?.(); } }, 60);
        });
        // Dados rolados de novo pelo chat atualizam o total
        this._hook = Hooks.on('updateChatMessage', () => { if (this.rolagem) this.render(); });
    }

    _onRender(ctx, opts) {
        super._onRender(ctx, opts);
        this.element.querySelector('[name=extra]')?.addEventListener('input', (ev) => {
            this.extra = Number(ev.target.value) || 0;
            this.element.querySelector('[data-total]').textContent = this.total;
        });
    }

    async _onRolar(_e, t) {
        const s = sistema();
        const teste = s.testes(this.actor).find((x) => x.id === t.dataset.id);
        this.nosso = teste;
        try {
            await s.rolar(this.actor, { ...this.dados, traco: teste.id });
        } catch (e) {
            console.error('loja-premium |', e);
            aviso('Não foi possível abrir a rolagem. Role pela ficha: o resultado entra aqui.', 'warn');
        }
        // Fechou a janela do sistema sem rolar
        setTimeout(() => { if (this.nosso === teste) this.nosso = null; }, 500);
    }

    _onOutro() {
        this.rolagem = null;
        this.render();
    }

    _onUsar() {
        const r = this.rolagem.ler();
        this._terminar({ total: this.total, critico: r.critico, detalhe: r.detalhe ?? '', nome: this.rolagem.nome });
    }

    _onDesistir() {
        this.close();
    }

    _terminar(resultado) {
        if (this._fim) return;
        this._fim = true;
        this.aoFim(resultado);
        if (this.rendered) this.close();
    }

    _onClose(opts) {
        super._onClose(opts);
        this._parar?.();
        Hooks.off('updateChatMessage', this._hook);
        this._terminar(null);
    }
}
