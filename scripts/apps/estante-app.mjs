import { MOD, path, aviso, novoId } from '../util.mjs';
import { obterLoja, alterarLoja } from '../loja.mjs';
import { pedir, avisar } from '../socket.mjs';
import { LojaApp } from './loja-app.mjs';

/**
 * Estante: uma janela com a imagem de uma estante e os ícones dos itens sobre as prateleiras.
 * Sem token e sem cena: o mestre abre (e mostra aos jogadores), e clicar num ícone abre o cartão do item.
 * A configuração fica na loja:
 *   loja.estante = { imagem, prateleiras: [{ id, secaoId, x, y, w, h }] }   (posições em % da imagem)
 * Sem prateleiras configuradas, cada seção visível vira uma prateleira, uma embaixo da outra.
 */
export class EstanteApp extends LojaApp {
    constructor(lojaId, options = {}) {
        super(lojaId, { id: `loja-premium-estante-${lojaId}`, ...options });
        this.selecionado = null; // { secaoId, uid }
        this.qtd = 1;
        this.ajustando = false;
    }

    static DEFAULT_OPTIONS = {
        classes: ['loja-premium', 'lp-estante-app'],
        window: { title: 'Estante', resizable: true, icon: 'fa-solid fa-boxes-stacked' },
        position: { width: 1000, height: 660 },
        actions: {
            estanteItem: EstanteApp.prototype._onItem,
            fecharCartao: EstanteApp.prototype._onFecharCartao,
            quantidade: EstanteApp.prototype._onQuantidade,
            comprarJa: EstanteApp.prototype._onComprarJa,
            conversar: EstanteApp.prototype._onConversar,
            mostrarEstante: EstanteApp.prototype._onMostrarEstante,
            ajustar: EstanteApp.prototype._onAjustar,
            novaPrateleira: EstanteApp.prototype._onNovaPrateleira,
            removerPrateleira: EstanteApp.prototype._onRemoverPrateleira,
            refazerPrateleiras: EstanteApp.prototype._onRefazer,
            abrirLojaCompleta: EstanteApp.prototype._onAbrirLojaCompleta
        }
    };

    static PARTS = { estante: { template: path('templates/estante.hbs') } };

    _configureRenderParts() {
        return { estante: this.constructor.PARTS.estante };
    }

    get title() {
        return `${this.loja?.nome ?? 'Loja'} — estante`;
    }

    /** Prateleiras configuradas, ou uma por seção, empilhadas. */
    _prateleiras(loja, secoes) {
        const salvas = loja.estante?.prateleiras ?? [];
        if (salvas.length) return salvas;
        return EstanteApp.automaticas(secoes);
    }

    static automaticas(secoes) {
        const n = Math.max(1, secoes.length);
        const topo = 6;
        const alt = (92 - topo) / n;
        return secoes.map((sec, i) => ({ id: `auto-${sec.id}`, secaoId: sec.id, x: 6, y: topo + i * alt, w: 88, h: alt - 3 }));
    }

    async _prepareContext(options) {
        const ctx = await super._prepareContext(options);
        if (ctx.vazio) return ctx;
        const { loja, s, ator, acoesJogador: comoJogador, fechada, recusa, isGM } = ctx;
        const visiveis = new Set(ctx.secoes.map((x) => x.id));
        const lista = this._prateleiras(loja, loja.secoes.filter((x) => visiveis.has(x.id)));
        const prateleiras = lista.map((p) => {
            const secao = loja.secoes.find((x) => x.id === p.secaoId);
            const aberta = !!secao && visiveis.has(secao.id);
            const itens = aberta ? secao.itens.filter((i) => !comoJogador || !i.oculto).map((it) => this._montarItem(it, secao, { loja, s, ator, comoJogador, fechada, recusa })) : [];
            return {
                ...p,
                estilo: `left:${p.x}%;top:${p.y}%;width:${p.w}%;height:${p.h}%`,
                nome: secao?.nome ?? 'Seção removida',
                coberta: !aberta,
                itens: itens.map((i) => ({ ...i, sel: this.selecionado?.uid === i.uid, dica: `<b>${foundry.utils.escapeHTML(i.nome)}</b><br>${i.precoTxt}${i.esgotado ? ' · esgotado' : ''}` })),
                opcoes: loja.secoes.map((x) => ({ id: x.id, nome: x.nome, sel: x.id === p.secaoId }))
            };
        });

        let cartao = null;
        if (this.selecionado) {
            const it = prateleiras.flatMap((p) => p.itens).find((i) => i.uid === this.selecionado.uid);
            if (!it) this.selecionado = null;
            else {
                const doc = await fromUuid(it.uuid).catch(() => null);
                const max = it.estoque == null ? 99 : Math.max(1, it.estoque);
                this.qtd = Math.min(Math.max(1, this.qtd), max);
                const total = (it.precoFinal ?? 0) * this.qtd;
                cartao = {
                    ...it,
                    descricao: doc ? s.descricaoCurta(doc) : '',
                    qtd: this.qtd, podeMais: this.qtd < max, podeMenos: this.qtd > 1,
                    totalTxt: s.formatarPreco(total),
                    semDinheiro: !ator || total > s.saldo(ator),
                    semAtor: !ator
                };
            }
        }

        return {
            ...ctx,
            prateleiras, cartao,
            imagemEstante: loja.estante?.imagem || '',
            ajustando: this.ajustando && isGM,
            podeAjustar: isGM && !this.atorId
        };
    }

    _onRender(context, options) {
        super._onRender(context, options);
        // O palco tem a proporção da imagem, para as prateleiras (em %) caírem no lugar certo
        const palcoEl = this.element.querySelector('.lp-e-palco');
        const img = palcoEl?.querySelector('.lp-e-fundo');
        const proporcao = () => {
            if (img?.naturalWidth) this._proporcao = img.naturalWidth / img.naturalHeight;
            palcoEl?.style.setProperty('--e-ar', String(this._proporcao ?? 16 / 9));
        };
        proporcao();
        if (img && !img.complete) img.addEventListener('load', proporcao, { once: true });
        if (!context.ajustando) return;
        const palco = this.element.querySelector('.lp-e-palco');
        for (const el of this.element.querySelectorAll('.lp-e-prat')) {
            el.addEventListener('pointerdown', (ev) => this._arrastar(ev, el, palco));
            el.querySelector('select')?.addEventListener('change', (ev) => this._mudarPrateleira(el.dataset.id, { secaoId: ev.target.value }));
        }
    }

    /* ----------------------------- Cartão do item ----------------------------- */

    _onItem(_e, t) {
        const mesmo = this.selecionado?.uid === t.dataset.uid;
        this.selecionado = mesmo ? null : { secaoId: t.dataset.secao, uid: t.dataset.uid };
        this.qtd = 1;
        this.render();
    }

    _onFecharCartao() {
        this.selecionado = null;
        this.render();
    }

    _onQuantidade(_e, t) {
        this.qtd += Number(t.dataset.passo) || 0;
        this.render();
    }

    async _onComprarJa() {
        const ator = this.ator;
        if (!ator) return aviso('Você não tem um personagem atribuído. Peça ao mestre para atribuir um na configuração do usuário.', 'warn');
        const sel = this.selecionado;
        if (!sel) return;
        try {
            await pedir('comprar', { lojaId: this.lojaId, actorId: ator.id, itens: [{ uid: sel.uid, secaoId: sel.secaoId, qtd: this.qtd }] });
            this.qtd = 1;
            this.render();
        } catch (e) {
            aviso(e.message, 'warn');
        }
    }

    async _onConversar() {
        const ator = this.ator;
        if (!ator) return aviso('Você não tem um personagem atribuído.', 'warn');
        try {
            await pedir('conversar', { lojaId: this.lojaId, actorId: ator.id });
        } catch (e) {
            const { falaDoLojista, cartaoLojista } = await import('../chat.mjs');
            const fala = falaDoLojista(this.loja, 'conversa');
            if (fala) cartaoLojista(this.loja, { tipo: 'conversa', fala });
            else aviso(e.message, 'warn');
        }
    }

    /* ----------------------------- Mestre ----------------------------- */

    async _onMostrarEstante() {
        if (!this.loja.aberta) await alterarLoja(this.lojaId, (l) => { l.aberta = true; });
        avisar('abrirEstante', { lojaId: this.lojaId }, game.users.filter((u) => !u.isGM && u.active).map((u) => u.id));
        aviso('Estante aberta na tela dos jogadores.');
    }

    _onAbrirLojaCompleta() {
        game.modules.get(MOD).api.abrirLoja(this.lojaId);
    }

    async _onAjustar() {
        this.ajustando = !this.ajustando;
        this.selecionado = null;
        // Ao começar a ajustar, as prateleiras automáticas passam a ser salvas na loja
        if (this.ajustando && !this.loja.estante?.prateleiras?.length) await this._salvarAutomaticas();
        this.render();
    }

    async _salvarAutomaticas() {
        const loja = this.loja;
        const lista = EstanteApp.automaticas(loja.secoes).map((p) => ({ ...p, id: novoId() }));
        await alterarLoja(this.lojaId, (l) => { l.estante = { ...(l.estante ?? {}), prateleiras: lista }; });
    }

    async _onNovaPrateleira() {
        await alterarLoja(this.lojaId, (l) => {
            l.estante ??= {};
            l.estante.prateleiras ??= [];
            l.estante.prateleiras.push({ id: novoId(), secaoId: l.secoes[0]?.id ?? '', x: 25, y: 40, w: 50, h: 18 });
        });
    }

    async _onRemoverPrateleira(_e, t) {
        await alterarLoja(this.lojaId, (l) => {
            l.estante.prateleiras = (l.estante?.prateleiras ?? []).filter((p) => p.id !== t.dataset.id);
        });
    }

    async _onRefazer() {
        const ok = await foundry.applications.api.DialogV2.confirm({
            window: { title: 'Refazer prateleiras' },
            content: '<p>Voltar para uma prateleira por seção, uma embaixo da outra? As posições ajustadas serão perdidas.</p>'
        });
        if (ok) await this._salvarAutomaticas();
    }

    async _mudarPrateleira(id, dados) {
        await alterarLoja(this.lojaId, (l) => {
            const p = l.estante?.prateleiras?.find((x) => x.id === id);
            if (p) Object.assign(p, dados);
        });
    }

    /** Arrastar move a prateleira; o canto de baixo à direita muda o tamanho. */
    _arrastar(ev, el, palco) {
        if (ev.button !== 0 || ev.target.closest('select, button')) return;
        ev.preventDefault();
        const caixa = palco.getBoundingClientRect();
        const redim = !!ev.target.closest('.lp-e-alca');
        const ini = { x: ev.clientX, y: ev.clientY, l: parseFloat(el.style.left), t: parseFloat(el.style.top), w: parseFloat(el.style.width), h: parseFloat(el.style.height) };
        const lim = (v, a, b) => Math.min(Math.max(v, a), b);
        const mover = (e) => {
            const dx = ((e.clientX - ini.x) / caixa.width) * 100;
            const dy = ((e.clientY - ini.y) / caixa.height) * 100;
            if (redim) {
                el.style.width = `${lim(ini.w + dx, 4, 100 - ini.l)}%`;
                el.style.height = `${lim(ini.h + dy, 4, 100 - ini.t)}%`;
            } else {
                el.style.left = `${lim(ini.l + dx, 0, 100 - ini.w)}%`;
                el.style.top = `${lim(ini.t + dy, 0, 100 - ini.h)}%`;
            }
        };
        const soltar = () => {
            window.removeEventListener('pointermove', mover);
            window.removeEventListener('pointerup', soltar);
            const r = (v) => Math.round(parseFloat(v) * 10) / 10;
            this._mudarPrateleira(el.dataset.id, { x: r(el.style.left), y: r(el.style.top), w: r(el.style.width), h: r(el.style.height) });
        };
        window.addEventListener('pointermove', mover);
        window.addEventListener('pointerup', soltar);
    }
}
