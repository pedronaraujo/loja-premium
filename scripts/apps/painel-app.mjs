import { MOD, path, aviso } from '../util.mjs';
import { obterLoja } from '../loja.mjs';
import { pedir } from '../socket.mjs';
import { LojaApp } from './loja-app.mjs';

/**
 * Painel da loja em cena: mostra uma prateleira (seção) ou o balcão do lojista.
 * Aproveita toda a lógica da janela da loja (carrinho, compra, venda, pechincha, furto).
 * Três modos: "painel" (lateral fixo), "flutuante" (perto do token) e "janela".
 */
export class PainelLojaApp extends LojaApp {
    constructor(lojaId, { modo = 'painel', alvo = null, tokenId = null } = {}) {
        super(lojaId, {
            id: `loja-premium-painel-${lojaId}`,
            window: { frame: modo === 'janela', title: obterLoja(lojaId)?.nome ?? 'Loja', resizable: modo === 'janela' },
            classes: ['loja-premium', 'lp-painel-app', `lp-painel-${modo}`],
            position: { width: 360, height: 'auto' }
        });
        this.modo = modo;
        this.alvo = alvo;
        this.tokenId = tokenId;
    }

    static DEFAULT_OPTIONS = {
        actions: {
            fecharPainel: PainelLojaApp.prototype._onFecharPainel,
            conversar: PainelLojaApp.prototype._onConversar,
            abrirJanela: PainelLojaApp.prototype._onAbrirJanela
        }
    };

    static PARTS = { painel: { template: path('templates/painel.hbs'), scrollable: ['.lp-p-lista'] } };

    _configureRenderParts() {
        return { painel: this.constructor.PARTS.painel };
    }

    get title() {
        return this.loja?.nome ?? 'Loja';
    }

    get token() {
        return this.tokenId ? canvas.scene?.tokens.get(this.tokenId) ?? null : null;
    }

    async _prepareContext(options) {
        if (this.alvo?.tipo === 'prateleira') this.secaoAtual = this.alvo.secaoId;
        const ctx = await super._prepareContext(options);
        if (ctx.vazio) return ctx;
        const ehBalcao = this.alvo?.tipo === 'balcao';
        const secao = ctx.loja.secoes.find((s) => s.id === this.alvo?.secaoId);
        const temBalcao = !!canvas.scene?.regions.some((r) => r.flags?.[MOD]?.lojaId === this.lojaId && r.flags[MOD].tipo === 'balcao');
        const secaoBloqueada = !ehBalcao && secao && !ctx.secoes.some((s) => s.id === secao.id);
        return {
            ...ctx,
            ehBalcao, ehPrateleira: !ehBalcao,
            tituloPainel: ehBalcao ? ctx.loja.lojista.nome : secao?.nome ?? ctx.loja.nome,
            subtituloPainel: ehBalcao ? ctx.loja.lojista.titulo || ctx.loja.nome : ctx.loja.nome,
            itens: ehBalcao || secaoBloqueada ? [] : ctx.itens,
            secaoBloqueada,
            podePagarAqui: ehBalcao || !temBalcao,
            modo: this.modo, semMoldura: this.modo !== 'janela'
        };
    }

    _onRender(context, options) {
        super._onRender(context, options);
        this._posicionar();
    }

    /** Coloca o painel no lugar certo para o modo escolhido. */
    _posicionar() {
        if (!this.element || this.modo === 'janela') return;
        const largura = 360;
        if (this.modo === 'painel') {
            const lateral = document.getElementById('sidebar')?.getBoundingClientRect();
            const direita = lateral && lateral.left > 0 ? lateral.left : window.innerWidth;
            const left = Math.max(10, direita - largura - 12);
            this.setPosition({ left, top: 70 });
            Object.assign(this.element.style, { left: `${left}px`, top: '70px' });
            return;
        }
        const t = this.token?.object;
        if (!t) return;
        const p = canvas.clientCoordinatesFromCanvas(t.center);
        const tam = (t.w * canvas.stage.scale.x) / 2;
        const alt = this.element.offsetHeight || 300;
        let left = p.x + tam + 14;
        if (left + largura > window.innerWidth - 10) left = p.x - tam - largura - 14;
        const top = Math.min(Math.max(10, p.y - alt / 2), window.innerHeight - alt - 10);
        this.setPosition({ left, top });
        Object.assign(this.element.style, { left: `${left}px`, top: `${top}px` });
    }

    _onFecharPainel() {
        this.close();
    }

    _onAbrirJanela() {
        game.modules.get(MOD).api.abrirLoja(this.lojaId);
    }

    async _onConversar() {
        const ator = this.ator;
        if (!ator) return aviso('Você não tem um personagem atribuído.', 'warn');
        try {
            await pedir('conversar', { lojaId: this.lojaId, actorId: ator.id });
        } catch (e) {
            // Sem mestre conectado: o lojista responde com uma fala da lista
            const { falaDoLojista, balaoDoLojista } = await import('../chat.mjs');
            const fala = falaDoLojista(this.loja, 'conversa');
            if (fala) balaoDoLojista(this.loja, fala, false);
            else aviso(e.message, 'warn');
        }
    }
}
