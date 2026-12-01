import { MOD, path, personagemDoUsuario, personagensJogadores, aviso } from '../util.mjs';
import { sistema } from '../sistemas/index.mjs';
import { obterLoja, alterarLoja, salvarLoja, precoFinal, humorRotulo, fatorHumor, pctCarisma, eventosAtivos, regraPovo, secaoVisivel, lojaFechadaPara, pechinchaAtiva } from '../loja.mjs';
import { variaveisTema, estiloInline } from '../temas.mjs';
import { pedir, avisar } from '../socket.mjs';
import { sortearSecao, itemDeUuid } from '../catalogo.mjs';
import { valorReferencia, entregarEncomendas } from '../acoes.mjs';
import { falaDoLojista } from '../chat.mjs';

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const esc = (t) => foundry.utils.escapeHTML?.(String(t ?? '')) ?? String(t ?? '');

/** Carrinho de cada loja neste cliente, o mesmo na janela e na cena. */
const CARRINHOS = new Map();
export function carrinhoDe(lojaId) {
    if (!CARRINHOS.has(lojaId)) CARRINHOS.set(lojaId, []);
    return CARRINHOS.get(lojaId);
}
export function definirCarrinho(lojaId, lista) {
    CARRINHOS.set(lojaId, lista);
}

const RARIDADE = { comum: 'Comum', incomum: 'Incomum', raro: 'Raro', lendario: 'Lendário', magico: 'Item mágico' };

/** Re-renderiza as outras janelas/painéis da mesma loja (ex.: carrinho mudou). */
function atualizarJanelasDaLoja(lojaId, exceto) {
    for (const app of foundry.applications.instances.values()) {
        if (app !== exceto && app.lojaId === lojaId && app.rendered && app instanceof LojaApp) app.render();
    }
}

export class LojaApp extends HandlebarsApplicationMixin(ApplicationV2) {
    constructor(lojaId, options = {}) {
        super({ ...options, id: options.id ?? `loja-premium-${lojaId}` });
        this.lojaId = lojaId;
        this.secaoAtual = null;
        this.busca = '';
        this.ordem = 'loja';
        this.vista = 'cartoes';
        this.modoRoubo = false;
        this.atorId = null;
    }

    static DEFAULT_OPTIONS = {
        classes: ['loja-premium', 'lp-janela'],
        window: { title: 'Loja', resizable: true, icon: 'fa-solid fa-store' },
        position: { width: 1120, height: 780 },
        actions: {
            secao: LojaApp.prototype._onSecao,
            addCarrinho: LojaApp.prototype._onAddCarrinho,
            tirarCarrinho: LojaApp.prototype._onTirarCarrinho,
            comprar: LojaApp.prototype._onComprar,
            comprarGrupo: LojaApp.prototype._onComprarGrupo,
            vender: LojaApp.prototype._onVender,
            pechinchar: LojaApp.prototype._onPechinchar,
            modoRoubo: LojaApp.prototype._onModoRoubo,
            roubar: LojaApp.prototype._onRoubar,
            encomendar: LojaApp.prototype._onEncomendar,
            comparar: LojaApp.prototype._onComparar,
            verItem: LojaApp.prototype._onVerItem,
            vista: LojaApp.prototype._onVista,
            // Mestre
            sortear: LojaApp.prototype._onSortear,
            travar: LojaApp.prototype._onTravar,
            removerItem: LojaApp.prototype._onRemoverItem,
            abrirFechar: LojaApp.prototype._onAbrirFechar,
            mostrar: LojaApp.prototype._onMostrar,
            gerenciar: LojaApp.prototype._onGerenciar,
            livro: LojaApp.prototype._onLivro,
            liberarSecao: LojaApp.prototype._onLiberarSecao,
            entregar: LojaApp.prototype._onEntregar,
            verComoJogador: LojaApp.prototype._onVerComoJogador,
            estante: LojaApp.prototype._onEstante
        }
    };

    static PARTS = {
        dh: { template: path('templates/loja-dh.hbs'), scrollable: ['.lp-grade', '.lp-lateral'] },
        eem: { template: path('templates/loja-eem.hbs'), scrollable: ['.lp-tabela'] }
    };

    get carrinho() {
        return carrinhoDe(this.lojaId);
    }

    set carrinho(lista) {
        definirCarrinho(this.lojaId, lista);
        atualizarJanelasDaLoja(this.lojaId, this);
    }

    get loja() {
        return obterLoja(this.lojaId);
    }

    get title() {
        return this.loja?.nome ?? 'Loja';
    }

    _configureRenderParts(options) {
        const parts = super._configureRenderParts(options);
        const estilo = sistema()?.estilo === 'eem' ? 'eem' : 'dh';
        return { [estilo]: parts[estilo] };
    }

    /** Personagem que está comprando: o do jogador, ou o escolhido pelo mestre. */
    get ator() {
        if (this.atorId) return game.actors.get(this.atorId) ?? null;
        return personagemDoUsuario();
    }

    async _prepareContext() {
        const loja = this.loja;
        const s = sistema();
        if (!loja || !s) return { vazio: true };
        const isGM = game.user.isGM;
        const ator = this.ator;
        // O mestre que escolhe "Ver como" enxerga e age como aquele personagem
        const comoJogador = !isGM || !!this.atorId;
        const visaoMestre = isGM && !this.atorId;
        const vars = variaveisTema(loja, s.estilo);
        const secoesVisiveis = loja.secoes.filter((sec) => secaoVisivel(loja, sec, ator, visaoMestre));
        const trancadas = loja.secoes.filter((sec) => !secaoVisivel(loja, sec, ator, visaoMestre));
        if (!secoesVisiveis.find((x) => x.id === this.secaoAtual)) this.secaoAtual = secoesVisiveis[0]?.id ?? null;
        const secao = secoesVisiveis.find((x) => x.id === this.secaoAtual);
        const fechada = comoJogador && lojaFechadaPara(loja, ator);
        const recusa = comoJogador && regraPovo(loja, ator)?.acao === 'recusar';

        let itens = (secao?.itens ?? []).map((it) => this._montarItem(it, secao, { loja, s, ator, comoJogador, fechada, recusa }));
        if (this.busca) {
            const b = this.busca.toLowerCase();
            itens = itens.filter((i) => i.nome.toLowerCase().includes(b) || i.resumo?.toLowerCase().includes(b));
        }
        if (this.ordem === 'nome') itens.sort((a, b) => a.nome.localeCompare(b.nome));
        else if (this.ordem === 'menor') itens.sort((a, b) => (a.precoFinal ?? 1e9) - (b.precoFinal ?? 1e9));
        else if (this.ordem === 'maior') itens.sort((a, b) => (b.precoFinal ?? -1) - (a.precoFinal ?? -1));
        if (comoJogador) itens = itens.filter((i) => !i.oculto);

        // Carrinho (limpa o que saiu da prateleira)
        const todos = new Map(loja.secoes.flatMap((sec) => sec.itens.map((i) => [i.uid, { ...i, secaoId: sec.id }])));
        if (this.carrinho.some((c) => !todos.has(c.uid))) definirCarrinho(this.lojaId, this.carrinho.filter((c) => todos.has(c.uid)));
        const carrinho = this.carrinho.map((c) => {
            const it = todos.get(c.uid);
            const p = precoFinal(loja, it, ator).preco ?? 0;
            return { ...c, nome: it.nome, img: it.img, valor: p * c.qtd, valorTxt: s.formatarPreco(p * c.qtd) };
        });
        const totalCarrinho = carrinho.reduce((t, c) => t + c.valor, 0);
        const saldo = ator ? s.saldo(ator) : 0;

        const humorPct = Math.round((fatorHumor(loja) - 1) * 100);
        const carismaPct = -Math.round(pctCarisma(loja, ator));
        const pech = pechinchaAtiva(loja, ator);
        const eventos = eventosAtivos(loja).map((e) => ({ nome: e.nome, pctTxt: e.pct ? `${e.pct > 0 ? '+' : ''}${e.pct}%` : '' }));

        return {
            loja, s, isGM, estilo: s.estilo, controlesMestre: visaoMestre, acoesJogador: comoJogador, mestreComoJogador: isGM && !!this.atorId,
            temaEstilo: estiloInline(vars), temaClasses: vars.classes ?? '',
            layout: loja.layout ?? 'vitrine',
            ehVitrine: (loja.layout ?? 'vitrine') === 'vitrine', ehBalcao: loja.layout === 'balcao', ehLetreiro: loja.layout === 'letreiro', ehCompacto: loja.layout === 'compacto',
            ator, atores: isGM ? game.actors.filter((a) => s.tiposAtor.includes(a.type)).map((a) => ({ id: a.id, nome: a.name, sel: a.id === ator?.id })) : [],
            secoes: secoesVisiveis.map((x) => ({ id: x.id, nome: x.nome, n: x.itens.filter((i) => isGM || !i.oculto).length, ativa: x.id === this.secaoAtual, secreta: x.secreta })),
            trancadas: trancadas.map((x) => ({ id: x.id, nome: x.nome })),
            secao, itens, vazio: false,
            busca: this.busca, ordem: this.ordem, vistaLista: this.vista === 'lista',
            carrinho, temCarrinho: carrinho.length > 0, totalTxt: s.formatarPreco(totalCarrinho),
            depoisTxt: ator ? s.formatarPreco(saldo - totalCarrinho) : '', depoisDen: ator ? s.formatarDenominacoes(Math.max(0, saldo - totalCarrinho)) : '',
            semDinheiro: totalCarrinho > saldo,
            saldoTxt: ator ? s.formatarPreco(saldo) : '—', saldoDen: ator ? s.formatarDenominacoes(saldo) : 'Sem personagem',
            moedas: s.moedasDetalhe?.(ator),
            humor: loja.humor, humorTxt: humorRotulo(loja.humor), humorPct, humorPctTxt: `${humorPct > 0 ? '+' : ''}${humorPct}%`,
            humorBom: humorPct <= 0, carismaTxt: ator && carismaPct ? `sua ${s.nomeCarisma} ${s.carisma(ator) >= 0 ? '+' : ''}${s.carisma(ator)}: ${carismaPct > 0 ? '+' : ''}${carismaPct}%` : '',
            pechinchaTxt: pech ? `pechincha: ${pech > 0 ? '+' : ''}${pech}%` : '',
            eventos, fechada, recusa,
            fechadaTxt: fechada ? (loja.aberta ? falaDoLojista(loja, 'fechada') || 'A loja está fechada para você.' : 'A loja está fechada no momento.') : '',
            recusaTxt: recusa ? falaDoLojista(loja, 'recusa') || 'O lojista se recusa a vender para você.' : '',
            podeVender: loja.venda?.ativa && !fechada,
            podePechinchar: loja.pechincha?.ativa && !fechada && !recusa,
            podeRoubar: loja.roubo?.ativo && !fechada,
            podeGrupo: loja.compraGrupo?.ativa,
            temFundo: game.actors.some((a) => a.type === 'party' && (a.isOwner || isGM)),
            modoRoubo: this.modoRoubo,
            encomendas: (loja.encomendas?.lista ?? []).length,
            caixaTxt: loja.caixa?.limitado ? s.formatarPreco(loja.caixa.valor) : 'ilimitado',
            tags: loja.tags ?? []
        };
    }

    /** Dados de um item para os modelos (preço final, estoque, o que dá para fazer). */
    _montarItem(it, secao, { loja, s, ator, comoJogador, fechada, recusa }) {
        const { preco, partes } = precoFinal(loja, it, ator);
        const esgotado = it.estoque != null && it.estoque <= 0;
        const equipado = s.equipado(ator, it.categoria);
        return {
            ...it,
            secaoId: secao.id,
            precoFinal: preco,
            precoTxt: s.formatarPreco(preco),
            precoBaseTxt: s.formatarPreco(it.preco),
            partesTxt: partes.length ? [`Preço base: ${s.formatarPreco(it.preco)}`, ...partes.map((p) => `${p.nome}: ${p.pct > 0 ? '+' : ''}${p.pct}%`)].join('<br>') : '',
            mudou: preco != null && it.preco != null && preco !== it.preco,
            estoqueTxt: it.estoque == null ? '∞' : `×${it.estoque}`,
            esgotado,
            raridadeTxt: RARIDADE[it.raridade] ?? '',
            patamarTxt: it.patamar ? `Patamar ${it.patamar}` : '',
            categoriaTxt: s.categorias.find((c) => c.id === it.categoria)?.nome ?? '',
            combina: comoJogador && s.combina(ator, it),
            podeComparar: !!equipado,
            podeComprar: !fechada && !recusa && !esgotado && preco != null,
            podeEncomendar: !fechada && !recusa && esgotado && loja.encomendas?.ativa && preco != null,
            podeRoubar: this.modoRoubo && !fechada && !esgotado,
            noCarrinho: this.carrinho.some((c) => c.uid === it.uid)
        };
    }

    _onRender(context, options) {
        super._onRender(context, options);
        const el = this.element;
        const busca = el.querySelector('[name="lp-busca"]');
        busca?.addEventListener('input', (ev) => {
            this.busca = ev.target.value;
            clearTimeout(this._tBusca);
            this._tBusca = setTimeout(() => this.render().then(() => {
                const b = this.element.querySelector('[name="lp-busca"]');
                b?.focus();
                b?.setSelectionRange(b.value.length, b.value.length);
            }), 250);
        });
        el.querySelector('[name="lp-ordem"]')?.addEventListener('change', (ev) => { this.ordem = ev.target.value; this.render(); });
        el.querySelector('[name="lp-ator"]')?.addEventListener('change', (ev) => { this.atorId = ev.target.value || null; this.render(); });
        // Mestre: preço e estoque direto na prateleira
        for (const inp of el.querySelectorAll('[data-editar]')) {
            inp.addEventListener('change', async (ev) => {
                const { secao, uid, editar } = ev.target.dataset;
                const v = ev.target.value === '' ? null : Number(ev.target.value);
                await alterarLoja(this.lojaId, (l) => {
                    const it = l.secoes.find((x) => x.id === secao)?.itens.find((i) => i.uid === uid);
                    if (it) it[editar] = v;
                });
            });
        }
        // Mestre: soltar itens na seção
        if (game.user.isGM && !this._soltarLigado) {
            this._soltarLigado = true;
            el.addEventListener('dragover', (ev) => ev.preventDefault());
            el.addEventListener('drop', (ev) => this._onDrop(ev));
        }
    }

    async _onDrop(ev) {
        ev.preventDefault();
        let data;
        try { data = JSON.parse(ev.dataTransfer.getData('text/plain')); } catch { return; }
        if (data.type !== 'Item' || !data.uuid) return;
        const item = await itemDeUuid(data.uuid);
        if (!item) return aviso('Esse tipo de item não pode ser vendido nesta loja.', 'warn');
        await alterarLoja(this.lojaId, (l) => {
            const sec = l.secoes.find((x) => x.id === this.secaoAtual) ?? l.secoes[0];
            sec.itens.push(item);
        });
        aviso(`${item.nome} entrou na prateleira.`);
    }

    /* ----------------------------- Jogador ----------------------------- */

    _onSecao(_e, t) {
        this.secaoAtual = t.dataset.id;
        this.render();
    }

    _onVista(_e, t) {
        this.vista = t.dataset.vista;
        this.render();
    }

    _onAddCarrinho(_e, t) {
        const { uid, secao } = t.dataset;
        const lista = [...this.carrinho];
        const c = lista.find((x) => x.uid === uid);
        if (c) c.qtd++;
        else lista.push({ uid, secaoId: secao, qtd: 1 });
        this.carrinho = lista;
        this.render();
    }

    _onTirarCarrinho(_e, t) {
        const lista = this.carrinho.map((x) => ({ ...x }));
        const i = lista.findIndex((x) => x.uid === t.dataset.uid);
        if (i >= 0) {
            lista[i].qtd--;
            if (lista[i].qtd <= 0) lista.splice(i, 1);
        }
        this.carrinho = lista;
        this.render();
    }

    async _onComprar(_e, t) {
        const ator = this.ator;
        if (!ator) return aviso('Você não tem um personagem atribuído. Peça ao mestre para atribuir um na configuração do usuário.', 'warn');
        if (!this.carrinho.length) return;
        let pagador = null;
        if (t.dataset.fundo) {
            const grupos = game.actors.filter((a) => a.type === 'party' && (a.isOwner || game.user.isGM));
            if (!grupos.length) return aviso('Nenhum fundo de grupo disponível para você.', 'warn');
            pagador = grupos[0].id;
        }
        try {
            await pedir('comprar', { lojaId: this.lojaId, actorId: ator.id, itens: this.carrinho.map(({ uid, secaoId, qtd }) => ({ uid, secaoId, qtd })), pagador });
            this.carrinho = [];
            this.render();
        } catch (e) {
            aviso(e.message, 'warn');
        }
    }

    async _onComprarGrupo() {
        const ator = this.ator;
        if (!ator || !this.carrinho.length) return;
        const s = sistema();
        const pcs = personagensJogadores();
        const content = `<div class="lp-dialogo"><p>Quem divide a conta?</p>
            ${pcs.map((a) => `<label class="lp-check"><input type="checkbox" name="p" value="${a.id}" ${a.id === ator.id ? 'checked' : ''}> ${esc(a.name)} <small>(${esc(s.formatarPreco(s.saldo(a)))})</small></label>`).join('')}
            <label class="lp-campo">Divisão <select name="divisao"><option value="igual">Partes iguais</option><option value="riqueza">Proporcional ao dinheiro</option></select></label>
            <p class="lp-dica">Todos os jogadores conectados votam para aprovar.</p></div>`;
        const r = await DialogV2.wait({
            window: { title: 'Compra em grupo' }, content, rejectClose: false,
            buttons: [{ action: 'ok', label: 'Propor ao grupo', icon: 'fa-solid fa-users', default: true, callback: (_ev, b) => ({ pagadores: [...b.form.querySelectorAll('[name=p]:checked')].map((x) => x.value), divisao: b.form.elements.divisao.value }) }, { action: 'cancelar', label: 'Cancelar' }]
        });
        if (!r?.pagadores) return;
        try {
            const res = await pedir('compraGrupo', { lojaId: this.lojaId, actorId: ator.id, itens: this.carrinho.map(({ uid, secaoId, qtd }) => ({ uid, secaoId, qtd })), ...r });
            if (res.status === 'aprovada') this.carrinho = [];
            this.render();
        } catch (e) {
            aviso(e.message, 'warn');
        }
    }

    async _onVender() {
        const ator = this.ator;
        if (!ator) return aviso('Você não tem um personagem atribuído.', 'warn');
        const s = sistema();
        const loja = this.loja;
        const itens = ator.items.filter((i) => s.tiposItem.includes(i.type) && !i.system?.equipped);
        if (!itens.length) return aviso('Você não tem itens para vender.', 'info');
        const linhas = itens.map((i) => {
            const { info, valor } = valorReferencia(i);
            const aceita = !loja.venda.categorias?.length || loja.venda.categorias.includes(info.categoria);
            const oferta = valor == null ? '—' : s.formatarPreco(Math.max(1, Math.round(valor * loja.venda.percentual / 100)));
            return `<label class="lp-venda-linha ${aceita ? '' : 'lp-off'}"><input type="radio" name="item" value="${i.id}" ${aceita ? '' : 'disabled'}><img src="${esc(i.img)}" alt=""><span>${esc(i.name)}${i.system?.quantity > 1 ? ` <small>×${i.system.quantity}</small>` : ''}</span><b>${aceita ? `cerca de ${esc(oferta)}` : 'não compra'}</b></label>`;
        }).join('');
        const r = await DialogV2.wait({
            window: { title: `Vender para ${loja.lojista.nome}` }, rejectClose: false,
            content: `<div class="lp-dialogo lp-venda">${linhas}<label class="lp-campo">Quantidade <input type="number" name="qtd" value="1" min="1"></label><p class="lp-dica">O lojista avalia a oferta antes de fechar.</p></div>`,
            buttons: [{ action: 'ok', label: 'Oferecer', icon: 'fa-solid fa-hand-holding-dollar', default: true, callback: (_ev, b) => ({ itemId: b.form.querySelector('[name=item]:checked')?.value, qtd: Number(b.form.elements.qtd.value) || 1 }) }, { action: 'cancelar', label: 'Cancelar' }]
        });
        if (!r?.itemId) return;
        try {
            aviso('Oferta enviada. Aguarde o lojista…');
            const res = await pedir('vender', { lojaId: this.lojaId, actorId: ator.id, ...r });
            if (res.status === 'recusada') return aviso(`${loja.lojista.nome} recusou a oferta.${res.fala ? ` “${res.fala}”` : ''}`, 'warn');
            if (res.status === 'proposta') {
                const ok = await DialogV2.confirm({ window: { title: 'Contraproposta' }, content: `<p>${esc(loja.lojista.nome)} oferece <b>${esc(res.texto)}</b>. Aceita?</p>`, yes: { label: 'Aceitar' }, no: { label: 'Recusar' } });
                const fim = await pedir('responderProposta', { token: res.token, aceita: !!ok });
                if (fim.status === 'vendida') aviso(`Vendido por ${s.formatarPreco(fim.valor)}.`);
                return;
            }
            if (res.status === 'vendida') aviso(`Vendido por ${s.formatarPreco(res.valor)}.`);
        } catch (e) {
            aviso(e.message, 'warn');
        }
    }

    async _onPechinchar() {
        const ator = this.ator;
        if (!ator) return aviso('Você não tem um personagem atribuído.', 'warn');
        aviso('Pedido de pechincha enviado ao mestre.');
        try {
            const r = await pedir('pechinchar', { lojaId: this.lojaId, actorId: ator.id });
            if (r.status === 'negada') aviso('O mestre não permitiu a pechincha agora.', 'warn');
        } catch (e) {
            aviso(e.message, 'warn');
        }
    }

    _onModoRoubo() {
        this.modoRoubo = !this.modoRoubo;
        this.render();
    }

    async _onRoubar(_e, t) {
        const ator = this.ator;
        if (!ator) return;
        aviso('Você tenta pegar o item sem ser visto…');
        try {
            const r = await pedir('roubar', { lojaId: this.lojaId, actorId: ator.id, secaoId: t.dataset.secao, uid: t.dataset.uid });
            if (r.status === 'negado') aviso('O mestre não permitiu a tentativa.', 'warn');
            this.modoRoubo = false;
            this.render();
        } catch (e) {
            aviso(e.message, 'warn');
        }
    }

    async _onEncomendar(_e, t) {
        const ator = this.ator;
        if (!ator) return;
        const ok = await DialogV2.confirm({ window: { title: 'Encomendar' }, content: '<p>Pagar agora e receber na próxima reposição?</p>' });
        if (!ok) return;
        try {
            await pedir('encomendar', { lojaId: this.lojaId, actorId: ator.id, secaoId: t.dataset.secao, uid: t.dataset.uid });
        } catch (e) {
            aviso(e.message, 'warn');
        }
    }

    async _onComparar(_e, t) {
        const s = sistema();
        const loja = this.loja;
        const it = loja.secoes.find((x) => x.id === t.dataset.secao)?.itens.find((i) => i.uid === t.dataset.uid);
        const eq = s.equipado(this.ator, it?.categoria);
        if (!it || !eq) return;
        const doc = await fromUuid(it.uuid);
        const resumoEq = s.classificar({ ...eq, uuid: eq.uuid, system: eq.system }, '').resumo;
        DialogV2.prompt({
            window: { title: 'Comparar com o equipado' },
            content: `<div class="lp-comparar"><div><h4>Equipado</h4><img src="${esc(eq.img)}" alt=""><b>${esc(eq.name)}</b><p>${esc(resumoEq)}</p></div><div><h4>Na loja</h4><img src="${esc(it.img)}" alt=""><b>${esc(it.nome)}</b><p>${esc(it.resumo)}</p><p class="lp-dica">${esc(s.descricaoCurta(doc ?? {}))}</p></div></div>`,
            ok: { label: 'Fechar' }
        });
    }

    async _onVerItem(_e, t) {
        const doc = await fromUuid(t.dataset.uuid);
        doc?.sheet?.render(true);
    }

    /* ----------------------------- Mestre ----------------------------- */

    async _onSortear(_e, t) {
        const loja = this.loja;
        const sec = loja.secoes.find((x) => x.id === (t.dataset.secao ?? this.secaoAtual));
        if (!sec) return;
        const r = await sortearSecao(loja, sec);
        await salvarLoja(loja);
        aviso(`${sec.nome}: ${r.quantidade} itens sorteados.`);
        if (loja.encomendas?.lista?.length) {
            const n = await entregarEncomendas(loja.id);
            if (n) aviso(`${n} encomenda(s) entregue(s).`);
        }
    }

    async _onTravar(_e, t) {
        await alterarLoja(this.lojaId, (l) => {
            const it = l.secoes.find((x) => x.id === t.dataset.secao)?.itens.find((i) => i.uid === t.dataset.uid);
            if (it) it.travado = !it.travado;
        });
    }

    async _onRemoverItem(_e, t) {
        await alterarLoja(this.lojaId, (l) => {
            const sec = l.secoes.find((x) => x.id === t.dataset.secao);
            if (sec) sec.itens = sec.itens.filter((i) => i.uid !== t.dataset.uid);
        });
    }

    async _onAbrirFechar() {
        await alterarLoja(this.lojaId, (l) => { l.aberta = !l.aberta; });
    }

    async _onMostrar() {
        const loja = this.loja;
        if (!loja.aberta) await alterarLoja(this.lojaId, (l) => { l.aberta = true; });
        avisar('abrirLoja', { lojaId: this.lojaId }, game.users.filter((u) => !u.isGM && u.active).map((u) => u.id));
        aviso('Loja aberta na tela dos jogadores.');
    }

    _onGerenciar() {
        game.modules.get(MOD).api.gerenciar(this.lojaId);
    }

    _onEstante() {
        game.modules.get(MOD).api.abrirEstante(this.lojaId);
    }

    _onLivro() {
        game.modules.get(MOD).api.livro(this.lojaId);
    }

    async _onLiberarSecao(_e, t) {
        await alterarLoja(this.lojaId, (l) => {
            const sec = l.secoes.find((x) => x.id === t.dataset.secao);
            if (sec) sec.liberada = !sec.liberada;
        });
    }

    /** O mestre passa a ver e usar a loja como um jogador (ou volta à visão do mestre). */
    _onVerComoJogador() {
        if (this.atorId) {
            this.atorId = null;
        } else {
            const s = sistema();
            const doJogador = game.users.find((u) => !u.isGM && u.character)?.character;
            const qualquer = game.actors.find((a) => s.tiposAtor.includes(a.type) && a.hasPlayerOwner) ?? game.actors.find((a) => s.tiposAtor.includes(a.type));
            const a = doJogador ?? qualquer;
            if (!a) return aviso('Não há fichas de personagem no mundo.', 'warn');
            this.atorId = a.id;
            aviso(`Vendo a loja como ${a.name}. Troque o personagem na lista ao lado.`);
        }
        this.carrinho = [];
        this.render();
    }

    async _onEntregar() {
        const n = await entregarEncomendas(this.lojaId);
        aviso(n ? `${n} encomenda(s) entregue(s).` : 'Nenhuma encomenda pendente.');
    }
}
