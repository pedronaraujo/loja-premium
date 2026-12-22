import { MOD, path, personagemDoUsuario, personagensJogadores, aviso, esc, comSinal, preferencia, guardarPreferencia, ManterFoco } from '../util.mjs';
import { sistema } from '../sistemas/index.mjs';
import { obterLoja, alterarLoja, salvarLoja, precoFinal, humorRotulo, fatorHumor, pctCarisma, eventosAtivos, regraPovo, secaoVisivel, lojaFechadaPara, pechinchaAtiva, lembrar, podeDesfazer, desfazer } from '../loja.mjs';
import { variaveisTema, estiloInline } from '../temas.mjs';
import { pedir, avisar } from '../socket.mjs';
import { sortearSecao, itemDeUuid } from '../catalogo.mjs';
import { valorReferencia, entregarEncomendas } from '../acoes.mjs';
import { falaDoLojista } from '../chat.mjs';
import { dialogo, confirmar } from '../dialogo.mjs';
import { esconderFicha } from '../ficha.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Carrinho de cada loja neste cliente, o mesmo na janela e na cena. */
const CARRINHOS = new Map();
export function carrinhoDe(lojaId) {
    if (!CARRINHOS.has(lojaId)) CARRINHOS.set(lojaId, []);
    return CARRINHOS.get(lojaId);
}
export function definirCarrinho(lojaId, lista) {
    CARRINHOS.set(lojaId, lista);
}

/** Põe uma unidade no carrinho sem passar do estoque. Devolve false se já está no limite. */
export function porNoCarrinho(loja, uid, passo = 1) {
    const secao = loja.secoes.find((x) => x.itens.some((i) => i.uid === uid));
    const item = secao?.itens.find((i) => i.uid === uid);
    if (!item) return false;
    const lista = carrinhoDe(loja.id).map((x) => ({ ...x }));
    const c = lista.find((x) => x.uid === uid);
    const atual = c?.qtd ?? 0;
    const max = item.estoque ?? 99;
    const novo = Math.min(max, atual + passo);
    if (novo === atual) return false;
    if (novo <= 0) lista.splice(lista.indexOf(c), 1);
    else if (c) c.qtd = novo;
    else lista.push({ uid, secaoId: secao.id, qtd: novo });
    definirCarrinho(loja.id, lista);
    return true;
}

const RARIDADE = { comum: 'Comum', incomum: 'Incomum', raro: 'Raro', lendario: 'Lendário', magico: 'Item mágico' };
const TODAS = '*';

/** Re-renderiza as outras janelas/painéis da mesma loja (ex.: carrinho mudou). */
export function atualizarJanelasDaLoja(lojaId, exceto) {
    for (const app of foundry.applications.instances.values()) {
        if (app !== exceto && app.lojaId === lojaId && app.rendered && app instanceof LojaApp) app.render();
    }
}

/** Dano médio de uma fórmula simples ("d10+3"), para a seta da comparação. */
function mediaDoDano(t) {
    const m = String(t ?? '').match(/(\d*)d(\d+)(?:\s*\+\s*(\d+))?/);
    return m ? (Number(m[1] || 1) * (Number(m[2]) + 1)) / 2 + Number(m[3] ?? 0) : null;
}

export class LojaApp extends ManterFoco(HandlebarsApplicationMixin(ApplicationV2)) {
    constructor(lojaId, options = {}) {
        super({ ...options, id: options.id ?? `loja-premium-${lojaId}` });
        this.lojaId = lojaId;
        this.secaoAtual = null;
        this.busca = '';
        this.ordem = preferencia('ordem', 'loja');
        this.vista = preferencia('vista', 'cartoes');
        this.filtros = { posso: false, combina: false, estoque: false };
        this.modoRoubo = false;
        this.atorId = null;
        this.detalhe = null; // { secaoId, uid }
        this.qtd = 1;
        this.carrinhoAberto = false; // só importa em janelas estreitas
        this.ocupado = null;
    }

    static DEFAULT_OPTIONS = {
        classes: ['loja-premium', 'lp-janela'],
        window: { title: 'Loja', resizable: true, icon: 'fa-solid fa-store' },
        position: { width: 1160, height: 800 },
        actions: {
            secao: LojaApp.prototype._onSecao,
            filtro: LojaApp.prototype._onFiltro,
            limparFiltros: LojaApp.prototype._onLimparFiltros,
            fachada: LojaApp.prototype._onFachada,
            detalhe: LojaApp.prototype._onDetalhe,
            fecharDetalhe: LojaApp.prototype._onFecharDetalhe,
            quantidade: LojaApp.prototype._onQuantidade,
            comprarJa: LojaApp.prototype._onComprarJa,
            addCarrinho: LojaApp.prototype._onAddCarrinho,
            tirarCarrinho: LojaApp.prototype._onTirarCarrinho,
            esvaziar: LojaApp.prototype._onEsvaziar,
            verCarrinho: LojaApp.prototype._onVerCarrinho,
            comprar: LojaApp.prototype._onComprar,
            comprarGrupo: LojaApp.prototype._onComprarGrupo,
            conversar: LojaApp.prototype._onConversar,
            vender: LojaApp.prototype._onVender,
            pechinchar: LojaApp.prototype._onPechinchar,
            modoRoubo: LojaApp.prototype._onModoRoubo,
            roubar: LojaApp.prototype._onRoubar,
            encomendar: LojaApp.prototype._onEncomendar,
            verItem: LojaApp.prototype._onVerItem,
            vista: LojaApp.prototype._onVista,
            // Mestre
            sortear: LojaApp.prototype._onSortear,
            adicionar: LojaApp.prototype._onAdicionar,
            desfazer: LojaApp.prototype._onDesfazer,
            travar: LojaApp.prototype._onTravar,
            ocultarItem: LojaApp.prototype._onOcultarItem,
            removerItem: LojaApp.prototype._onRemoverItem,
            abrirFechar: LojaApp.prototype._onAbrirFechar,
            mostrar: LojaApp.prototype._onMostrar,
            gerenciar: LojaApp.prototype._onGerenciar,
            livro: LojaApp.prototype._onLivro,
            liberarSecao: LojaApp.prototype._onLiberarSecao,
            entregar: LojaApp.prototype._onEntregar,
            voltarMestre: LojaApp.prototype._onVoltarMestre,
            estante: LojaApp.prototype._onEstante
        }
    };

    static PARTES = ['mestre', 'detalhe', 'filtros', 'fachada-vazia'].map((t) => path(`templates/partes/${t}.hbs`));

    static PARTS = {
        dh: { template: path('templates/loja-dh.hbs'), templates: LojaApp.PARTES, scrollable: ['.lp-grade', '.lp-lateral', '.lp-carrinho-lista', '.lp-det-rolagem'] },
        eem: { template: path('templates/loja-eem.hbs'), templates: LojaApp.PARTES, scrollable: ['.lp-tabela', '.lp-eem-esquerda', '.lp-carrinho-lista', '.lp-det-rolagem'] }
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
        // O mestre que escolhe "Ver como" enxerga e age como aquele personagem
        const comoJogador = !isGM || !!this.atorId;
        const visaoMestre = isGM && !this.atorId;
        // Na visão do mestre os preços não levam o Carisma de ninguém
        const ator = visaoMestre ? null : this.ator;
        const vars = variaveisTema(loja, s.estilo);
        const secoesVisiveis = loja.secoes.filter((sec) => secaoVisivel(loja, sec, ator, visaoMestre));
        const trancadas = loja.secoes.filter((sec) => !secaoVisivel(loja, sec, ator, visaoMestre));
        if (this.secaoAtual !== TODAS && !secoesVisiveis.find((x) => x.id === this.secaoAtual)) this.secaoAtual = secoesVisiveis[0]?.id ?? null;
        const secao = secoesVisiveis.find((x) => x.id === this.secaoAtual) ?? null;
        const fechada = comoJogador && lojaFechadaPara(loja, ator);
        const recusa = comoJogador && regraPovo(loja, ator)?.acao === 'recusar';
        const saldo = ator ? s.saldo(ator) : 0;
        const montagem = { loja, s, ator, comoJogador, fechada, recusa, saldo };

        // A busca olha a loja inteira; sem busca, vale a seção escolhida (ou todas)
        const buscando = !!this.busca.trim();
        const alvo = buscando || this.secaoAtual === TODAS ? secoesVisiveis : secao ? [secao] : [];
        const f = this.filtros;
        const filtrando = buscando || f.posso || f.combina || f.estoque;
        const prateleiras = alvo.map((sec) => {
            let itens = sec.itens.map((it) => this._montarItem(it, sec, montagem));
            if (comoJogador) itens = itens.filter((i) => !i.oculto);
            const total = itens.length;
            if (buscando) {
                const b = this.busca.trim().toLowerCase();
                itens = itens.filter((i) => [i.nome, i.resumo, i.categoriaTxt, i.traitNome].some((t) => t?.toLowerCase().includes(b)));
            }
            if (f.posso) itens = itens.filter((i) => i.precoFinal != null && i.precoFinal <= saldo);
            if (f.combina) itens = itens.filter((i) => i.combina);
            if (f.estoque) itens = itens.filter((i) => !i.esgotado);
            if (this.ordem === 'nome') itens.sort((a, b) => a.nome.localeCompare(b.nome));
            else if (this.ordem === 'menor') itens.sort((a, b) => (a.precoFinal ?? 1e9) - (b.precoFinal ?? 1e9));
            else if (this.ordem === 'maior') itens.sort((a, b) => (b.precoFinal ?? -1) - (a.precoFinal ?? -1));
            return { id: sec.id, nome: sec.nome, secreta: sec.secreta, itens, total };
        }).filter((p) => p.itens.length || !filtrando);
        const itens = prateleiras.flatMap((p) => p.itens);

        // Carrinho (limpa o que saiu da prateleira e respeita o estoque de agora)
        const todos = new Map(loja.secoes.flatMap((sec) => sec.itens.map((i) => [i.uid, { ...i, secaoId: sec.id }])));
        const limpo = this.carrinho.filter((c) => todos.has(c.uid) && todos.get(c.uid).estoque !== 0).map((c) => ({ ...c, qtd: Math.min(c.qtd, todos.get(c.uid).estoque ?? c.qtd) }));
        definirCarrinho(this.lojaId, limpo);
        const carrinho = limpo.map((c) => {
            const it = todos.get(c.uid);
            const p = precoFinal(loja, it, ator).preco ?? 0;
            return { ...c, nome: it.nome, img: it.img, valor: p * c.qtd, valorTxt: s.formatarPreco(p * c.qtd), valorHtml: s.precoHTML(p * c.qtd), noLimite: it.estoque != null && c.qtd >= it.estoque };
        });
        const totalCarrinho = carrinho.reduce((t, c) => t + c.valor, 0);

        const humorPct = Math.round((fatorHumor(loja) - 1) * 100);
        const carismaPct = -Math.round(pctCarisma(loja, ator));
        const pech = pechinchaAtiva(loja, ator);
        const eventos = eventosAtivos(loja).map((e) => ({ nome: e.nome, pctTxt: e.pct ? `${comSinal(e.pct)}%` : '' }));
        const layout = loja.layout ?? 'vitrine';
        const recolhida = preferencia('fachadaRecolhida', false);

        return {
            loja, s, isGM, estilo: s.estilo, dh: s.estilo === 'dh', controlesMestre: visaoMestre, acoesJogador: comoJogador, mestreComoJogador: isGM && !!this.atorId,
            temaEstilo: estiloInline(vars), temaClasses: vars.classes ?? '',
            layout: recolhida ? 'compacto' : layout, recolhida, podeRecolher: layout !== 'compacto' || s.estilo === 'eem',
            ehVitrine: !recolhida && layout === 'vitrine', ehBalcao: !recolhida && layout === 'balcao', ehLetreiro: !recolhida && layout === 'letreiro', ehCompacto: recolhida || layout === 'compacto',
            ator, atores: isGM ? game.actors.filter((a) => s.tiposAtor.includes(a.type)).map((a) => ({ id: a.id, nome: a.name, sel: !!this.atorId && a.id === this.atorId, pc: a.hasPlayerOwner })).sort((a, b) => b.pc - a.pc || a.nome.localeCompare(b.nome)) : [],
            secoes: secoesVisiveis.map((x) => ({ id: x.id, nome: x.nome, n: x.itens.filter((i) => visaoMestre || !i.oculto).length, ativa: !buscando && x.id === this.secaoAtual, secreta: x.secreta, liberada: x.liberada })),
            temTodas: secoesVisiveis.length > 1, ehTodas: !buscando && this.secaoAtual === TODAS, nTodas: secoesVisiveis.reduce((t, x) => t + x.itens.filter((i) => visaoMestre || !i.oculto).length, 0),
            trancadas: trancadas.map((x) => ({ id: x.id, nome: x.nome })),
            secao, prateleiras, itens, comTitulos: buscando || this.secaoAtual === TODAS, vazio: false,
            busca: this.busca, buscando, filtrando, nada: !itens.length, ordem: this.ordem, vistaLista: this.vista === 'lista',
            filtros: [
                ...(comoJogador && ator ? [{ id: 'posso', nome: 'Posso pagar', icone: 'fa-coins', ativo: f.posso }] : []),
                ...(comoJogador && ator && s.estilo === 'dh' ? [{ id: 'combina', nome: 'Combina comigo', icone: 'fa-star', ativo: f.combina }] : []),
                { id: 'estoque', nome: 'Em estoque', icone: 'fa-box', ativo: f.estoque }
            ],
            detalhe: await this._montarDetalhe(montagem, visaoMestre),
            carrinho, temCarrinho: carrinho.length > 0, nCarrinho: carrinho.reduce((t, c) => t + c.qtd, 0), carrinhoAberto: this.carrinhoAberto,
            totalTxt: s.formatarPreco(totalCarrinho), totalHtml: s.precoHTML(totalCarrinho),
            depoisHtml: ator ? s.trocoHTML(ator, totalCarrinho) : '', depoisDen: ator ? s.formatarDenominacoes(Math.max(0, saldo - totalCarrinho)) : '',
            semDinheiro: totalCarrinho > saldo, faltaHtml: s.precoHTML(Math.max(0, totalCarrinho - saldo)),
            saldoTxt: ator ? s.formatarPreco(saldo) : '—', saldoHtml: ator ? s.saldoHTML(ator) : '—', saldoDen: ator ? s.formatarDenominacoes(saldo) : 'Sem personagem',
            moedas: s.moedasDetalhe?.(ator),
            humor: loja.humor, humorTxt: humorRotulo(loja.humor), humorPct, humorPctTxt: `${comSinal(humorPct)}%`, humorIcone: ['fa-face-angry', 'fa-face-frown', 'fa-face-meh', 'fa-face-smile', 'fa-face-laugh-beam'][Math.min(4, Math.floor(loja.humor / 20))],
            humorBom: humorPct <= 0, carismaTxt: ator && carismaPct ? `${s.nomeCarisma} de ${ator.name}: ${comSinal(carismaPct)}%` : '',
            pechinchaTxt: pech ? `Pechincha: ${comSinal(pech)}%` : '',
            eventos, fechada, recusa,
            fechadaTxt: fechada ? (loja.aberta ? falaDoLojista(loja, 'fechada') || 'A loja está fechada para você.' : 'A loja está fechada no momento.') : '',
            recusaTxt: recusa ? falaDoLojista(loja, 'recusa') || 'O lojista se recusa a vender para você.' : '',
            podeVender: loja.venda?.ativa && !fechada,
            podePechinchar: loja.pechincha?.ativa && !fechada && !recusa,
            podeRoubar: loja.roubo?.ativo && !fechada,
            podeGrupo: loja.compraGrupo?.ativa,
            temFundo: game.actors.some((a) => a.type === 'party' && (a.isOwner || isGM)),
            modoRoubo: this.modoRoubo, ocupado: this.ocupado,
            encomendas: (loja.encomendas?.lista ?? []).length,
            caixaHtml: loja.caixa?.limitado ? s.precoHTML(loja.caixa.valor) : 'sem limite',
            desfazerTxt: visaoMestre ? podeDesfazer(loja) : null,
            tags: loja.tags ?? []
        };
    }

    /** Dados de um item para os modelos (preço final, estoque, o que dá para fazer). */
    _montarItem(it, secao, { loja, s, ator, comoJogador, fechada, recusa, saldo = ator ? s.saldo(ator) : 0 }) {
        const { preco, partes } = precoFinal(loja, it, ator);
        const esgotado = it.estoque != null && it.estoque <= 0;
        const noCarrinho = this.carrinho.find((c) => c.uid === it.uid)?.qtd ?? 0;
        return {
            ...it,
            secaoId: secao.id,
            precoFinal: preco,
            precoTxt: s.formatarPreco(preco),
            precoHtml: s.precoHTML(preco),
            precoBaseTxt: s.formatarPreco(it.preco),
            precoBaseHtml: s.precoHTML(it.preco),
            partes: partes.map((p) => ({ nome: p.nome, pctTxt: `${comSinal(p.pct)}%`, bom: p.pct < 0 })),
            mudou: preco != null && it.preco != null && preco !== it.preco,
            subiu: preco > it.preco,
            caro: comoJogador && !!ator && preco != null && preco > saldo,
            estoqueTxt: it.estoque == null ? 'sem limite' : esgotado ? 'esgotado' : it.estoque === 1 ? 'só 1' : `${it.estoque} un.`,
            esgotado,
            raridadeTxt: RARIDADE[it.raridade] ?? '',
            patamarTxt: it.patamar ? `Patamar ${it.patamar}` : '',
            categoriaTxt: s.categorias.find((c) => c.id === it.categoria)?.nome ?? '',
            combina: comoJogador && s.combina(ator, it),
            podeComprar: !fechada && !recusa && !esgotado && preco != null,
            podeEncomendar: !fechada && !recusa && esgotado && loja.encomendas?.ativa && preco != null,
            podeRoubar: this.modoRoubo && !fechada && !esgotado,
            noCarrinho, noLimite: it.estoque != null && noCarrinho >= it.estoque,
            aberto: this.detalhe?.uid === it.uid
        };
    }

    /** Ficha lateral do item escolhido: o que faz, comparação com o equipado, preço explicado e compra. */
    async _montarDetalhe(montagem, visaoMestre) {
        if (!this.detalhe) return null;
        const { loja, s, ator } = montagem;
        const secao = loja.secoes.find((x) => x.itens.some((i) => i.uid === this.detalhe.uid));
        const it = secao?.itens.find((i) => i.uid === this.detalhe.uid);
        if (!it || !secaoVisivel(loja, secao, ator, visaoMestre) || (!visaoMestre && it.oculto)) {
            this.detalhe = null;
            return null;
        }
        const d = this._montarItem(it, secao, montagem);
        const doc = await fromUuid(it.uuid).catch(() => null);
        const ficha = doc && s.ficha ? s.ficha(doc) : { atributos: [], habilidades: [], descricao: '' };
        const eq = montagem.comoJogador ? s.equipado(ator, it.categoria) : null;
        const doEq = eq && s.ficha ? new Map(s.ficha(eq).atributos) : null;
        const max = d.esgotado ? 1 : it.estoque ?? 99;
        this.qtd = Math.min(Math.max(1, this.qtd), max);
        const total = d.precoFinal == null ? null : d.precoFinal * this.qtd;
        return {
            ...d,
            atributos: ficha.atributos.filter(([, v]) => v != null && v !== '').map(([nome, valor]) => {
                const outro = doEq?.get(nome);
                const [a, b] = nome === 'Dano' ? [mediaDoDano(valor), mediaDoDano(outro)] : nome === 'Limiares' ? [parseInt(valor), parseInt(outro)] : nome === 'Armadura' ? [Number(valor), Number(outro)] : [null, null];
                return { nome, valor, outro: outro ?? '—', difere: doEq && String(outro ?? '') !== String(valor), sobe: a != null && b != null && a > b, desce: a != null && b != null && a < b };
            }),
            habilidades: ficha.habilidades, descricao: ficha.descricao,
            equipado: eq ? { nome: eq.name, img: eq.img, habilidades: s.ficha(eq).habilidades } : null,
            qtd: this.qtd, podeMais: this.qtd < max, podeMenos: this.qtd > 1,
            totalHtml: s.precoHTML(total), semDinheiro: !ator || (total ?? 0) > (montagem.saldo ?? 0), semAtor: !ator,
            faltaHtml: s.precoHTML(Math.max(0, (total ?? 0) - (montagem.saldo ?? 0))),
            mestre: visaoMestre,
            opSecoes: loja.secoes.map((x) => ({ id: x.id, nome: x.nome, sel: x.id === secao.id })),
            opRaridades: s.raridades.map((r) => ({ ...r, sel: r.id === it.raridade }))
        };
    }

    _onRender(context, options) {
        super._onRender(context, options);
        const el = this.element;
        el.querySelector('[name="lp-busca"]')?.addEventListener('input', (ev) => {
            this.busca = ev.target.value;
            clearTimeout(this._tBusca);
            this._tBusca = setTimeout(() => this.render(), 180);
        });
        el.querySelector('[name="lp-ordem"]')?.addEventListener('change', (ev) => {
            this.ordem = ev.target.value;
            guardarPreferencia('ordem', this.ordem);
            this.render();
        });
        el.querySelector('[name="lp-ator"]')?.addEventListener('change', (ev) => this._verComo(ev.target.value || null));
        // Mestre: campos do item direto na prateleira ou na ficha lateral
        for (const inp of el.querySelectorAll('[data-editar]')) {
            inp.addEventListener('change', async (ev) => {
                const { uid, editar } = ev.target.dataset;
                const t = ev.target;
                const v = t.type === 'number' ? (t.value === '' ? null : Math.max(0, Number(t.value))) : t.value;
                await alterarLoja(this.lojaId, (l) => {
                    const sec = l.secoes.find((x) => x.itens.some((i) => i.uid === uid));
                    const it = sec?.itens.find((i) => i.uid === uid);
                    if (!it) return;
                    if (editar === 'secao') {
                        sec.itens = sec.itens.filter((i) => i.uid !== uid);
                        l.secoes.find((x) => x.id === v)?.itens.push(it);
                    } else it[editar] = v;
                });
            });
        }
        const humor = el.querySelector('[name="lp-humor"]');
        humor?.addEventListener('input', () => { const o = el.querySelector('.lp-gm-humor output'); if (o) o.textContent = `${humor.value} · ${humorRotulo(Number(humor.value))}`; });
        humor?.addEventListener('change', () => alterarLoja(this.lojaId, (l) => { l.humor = Number(humor.value); }));
        if (context.controlesMestre) this._ligarArrasto(el);
        if (!this._teclas) {
            this._teclas = true;
            el.addEventListener('keydown', (ev) => {
                if (ev.key !== 'Escape' || !this.detalhe) return;
                ev.stopPropagation();
                this._onFecharDetalhe();
            });
        }
        // Mestre: soltar itens na seção
        if (game.user.isGM && !this._soltarLigado) {
            this._soltarLigado = true;
            el.addEventListener('dragover', (ev) => {
                ev.preventDefault();
                const alvo = ev.target.closest('[data-soltar-secao]');
                for (const x of el.querySelectorAll('.lp-soltando')) if (x !== alvo) x.classList.remove('lp-soltando');
                alvo?.classList.add('lp-soltando');
            });
            el.addEventListener('dragleave', (ev) => { if (!el.contains(ev.relatedTarget)) for (const x of el.querySelectorAll('.lp-soltando')) x.classList.remove('lp-soltando'); });
            el.addEventListener('drop', (ev) => this._onDrop(ev));
        }
    }

    /** Mestre: arrastar um item para outra seção ou para antes de outro item. */
    _ligarArrasto(el) {
        for (const c of el.querySelectorAll('[data-arrastar]')) {
            c.addEventListener('dragstart', (ev) => {
                esconderFicha();
                ev.dataTransfer.setData('text/plain', JSON.stringify({ type: 'LojaPremiumItem', uid: c.dataset.arrastar, lojaId: this.lojaId }));
                c.classList.add('lp-arrastando');
            });
            c.addEventListener('dragend', () => c.classList.remove('lp-arrastando'));
        }
    }

    async _onDrop(ev) {
        ev.preventDefault();
        let data;
        try { data = JSON.parse(ev.dataTransfer.getData('text/plain')); } catch { return; }
        const antes = ev.target.closest('[data-arrastar]')?.dataset.arrastar;
        const secaoAlvo = ev.target.closest('[data-soltar-secao]')?.dataset.soltarSecao;
        if (data.type === 'LojaPremiumItem' && data.lojaId === this.lojaId) return this._moverItem(data.uid, secaoAlvo, antes);
        if (data.type !== 'Item' || !data.uuid) return;
        const item = await itemDeUuid(data.uuid);
        if (!item) return aviso('Esse tipo de item não pode ser vendido nesta loja.', 'warn');
        let nome = '';
        await alterarLoja(this.lojaId, (l) => {
            lembrar(l, `entrada de ${item.nome}`);
            const sec = l.secoes.find((x) => x.id === (secaoAlvo ?? this.secaoAtual)) ?? l.secoes[0];
            sec.itens.push(item);
            nome = sec.nome;
        });
        aviso(`${item.nome} entrou em ${nome}.`);
    }

    async _moverItem(uid, secaoId, antesDe) {
        if (uid === antesDe) return;
        await alterarLoja(this.lojaId, (l) => {
            const de = l.secoes.find((x) => x.itens.some((i) => i.uid === uid));
            const para = l.secoes.find((x) => x.itens.some((i) => i.uid === antesDe)) ?? l.secoes.find((x) => x.id === secaoId) ?? de;
            if (!de) return;
            lembrar(l, 'mudança de lugar');
            const it = de.itens.splice(de.itens.findIndex((i) => i.uid === uid), 1)[0];
            const i = para.itens.findIndex((x) => x.uid === antesDe);
            para.itens.splice(i < 0 ? para.itens.length : i, 0, it);
        });
    }

    /* ----------------------------- Navegação ----------------------------- */

    /** Trava os botões de compra enquanto o pedido está com o mestre, para não comprar duas vezes. */
    async _enquanto(texto, fn) {
        if (this.ocupado) return;
        this.ocupado = texto;
        this.render();
        try {
            return await fn();
        } catch (e) {
            aviso(e.message, 'warn');
        } finally {
            this.ocupado = null;
            if (this.rendered) this.render();
        }
    }

    _onSecao(_e, t) {
        this.secaoAtual = t.dataset.id;
        this.busca = '';
        this.render();
    }

    _onVista(_e, t) {
        this.vista = t.dataset.vista;
        guardarPreferencia('vista', this.vista);
        this.render();
    }

    _onFiltro(_e, t) {
        this.filtros[t.dataset.id] = !this.filtros[t.dataset.id];
        this.render();
    }

    _onLimparFiltros() {
        this.filtros = { posso: false, combina: false, estoque: false };
        this.busca = '';
        this.render();
    }

    async _onFachada() {
        await guardarPreferencia('fachadaRecolhida', !preferencia('fachadaRecolhida', false));
        this.render();
    }

    /* ----------------------------- Ficha lateral ----------------------------- */

    _onDetalhe(ev, t) {
        if (ev.target.closest('input, select, textarea, label')) return;
        esconderFicha();
        const mesmo = this.detalhe?.uid === t.dataset.uid;
        this.detalhe = mesmo ? null : { secaoId: t.dataset.secao, uid: t.dataset.uid };
        this.qtd = 1;
        this.render();
    }

    _onFecharDetalhe() {
        this.detalhe = null;
        this.render();
    }

    _onQuantidade(_e, t) {
        this.qtd += Number(t.dataset.passo) || 0;
        this.render();
    }

    async _onComprarJa() {
        const ator = this.ator;
        if (!ator) return aviso('Você não tem um personagem atribuído. Peça ao mestre para atribuir um na configuração do usuário.', 'warn');
        if (!this.detalhe) return;
        const { uid, secaoId } = this.detalhe;
        await this._enquanto('Fechando negócio…', async () => {
            await pedir('comprar', { lojaId: this.lojaId, actorId: ator.id, itens: [{ uid, secaoId, qtd: this.qtd }] });
            this.qtd = 1;
        });
    }

    /* ----------------------------- Jogador ----------------------------- */

    _onAddCarrinho(_e, t) {
        esconderFicha();
        const qtd = Number(t.dataset.qtd) || 1;
        if (!porNoCarrinho(this.loja, t.dataset.uid, qtd)) return aviso('Não há mais unidades desse item.', 'warn');
        this.carrinho = carrinhoDe(this.lojaId);
        this.render();
    }

    _onTirarCarrinho(_e, t) {
        porNoCarrinho(this.loja, t.dataset.uid, -1);
        this.carrinho = carrinhoDe(this.lojaId);
        this.render();
    }

    _onEsvaziar() {
        this.carrinho = [];
        this.render();
    }

    _onVerCarrinho() {
        this.carrinhoAberto = !this.carrinhoAberto;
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
        await this._enquanto('Fechando negócio…', async () => {
            await pedir('comprar', { lojaId: this.lojaId, actorId: ator.id, itens: this.carrinho.map(({ uid, secaoId, qtd }) => ({ uid, secaoId, qtd })), pagador });
            this.carrinho = [];
            this.carrinhoAberto = false;
        });
    }

    async _onComprarGrupo() {
        const ator = this.ator;
        if (!ator || !this.carrinho.length) return;
        const s = sistema();
        const pcs = personagensJogadores();
        const loja = this.loja;
        const content = `<div class="lp-dialogo"><p>Quem divide a conta?</p>
            <div class="lp-escolhas">${pcs.map((a) => `<label class="lp-escolha"><input type="checkbox" name="p" value="${a.id}" checked><img src="${esc(a.img)}" alt=""><span>${esc(a.name)}</span>${s.saldoHTML(a)}</label>`).join('')}</div>
            <label class="lp-campo">Divisão <select name="divisao"><option value="igual">Partes iguais</option><option value="riqueza">Quem tem mais, paga mais</option></select></label>
            <p class="lp-dica">Os jogadores conectados votam. ${loja.compraGrupo?.aprovacao === 'unanimidade' ? 'Todos precisam aprovar.' : 'A maioria decide.'}</p></div>`;
        const r = await dialogo(loja, {
            window: { title: 'Compra em grupo' }, content,
            buttons: [{ action: 'ok', label: 'Propor ao grupo', icon: 'fa-solid fa-users', default: true, callback: (_ev, b) => ({ pagadores: [...b.form.querySelectorAll('[name=p]:checked')].map((x) => x.value), divisao: b.form.elements.divisao.value }) }, { action: 'cancelar', label: 'Cancelar' }]
        });
        if (!r?.pagadores) return;
        await this._enquanto('O grupo está votando…', async () => {
            const res = await pedir('compraGrupo', { lojaId: this.lojaId, actorId: ator.id, itens: this.carrinho.map(({ uid, secaoId, qtd }) => ({ uid, secaoId, qtd })), ...r });
            if (res.status === 'aprovada') this.carrinho = [];
        });
    }

    async _onConversar() {
        const ator = this.ator;
        if (!ator) return aviso('Você não tem um personagem atribuído.', 'warn');
        try {
            await pedir('conversar', { lojaId: this.lojaId, actorId: ator.id });
        } catch (e) {
            // Sem mestre conectado: o lojista responde com uma fala da lista
            const { cartaoLojista } = await import('../chat.mjs');
            const fala = falaDoLojista(this.loja, 'conversa');
            if (fala) cartaoLojista(this.loja, { tipo: 'conversa', fala });
            else aviso(e.message, 'warn');
        }
    }

    async _onVender() {
        const ator = this.ator;
        if (!ator) return aviso('Você não tem um personagem atribuído.', 'warn');
        const s = sistema();
        const loja = this.loja;
        const itens = ator.items.filter((i) => s.tiposItem.includes(i.type) && !i.system?.equipped);
        if (!itens.length) return aviso('Você não tem itens para vender.', 'info');
        const dados = itens.map((i) => {
            const { info, valor } = valorReferencia(i);
            const aceita = !loja.venda.categorias?.length || loja.venda.categorias.includes(info.categoria);
            return { id: i.id, nome: i.name, img: i.img, aceita, max: i.system?.quantity ?? 1, valor: valor == null ? null : valor * loja.venda.percentual / 100 };
        }).sort((a, b) => b.aceita - a.aceita || a.nome.localeCompare(b.nome));
        const linhas = dados.map((d) => `<label class="lp-escolha ${d.aceita ? '' : 'lp-off'}" data-nome="${esc(d.nome.toLowerCase())}"><input type="radio" name="item" value="${d.id}" ${d.aceita ? '' : 'disabled'}><img src="${esc(d.img)}" alt=""><span>${esc(d.nome)}${d.max > 1 ? ` <small>×${d.max}</small>` : ''}</span>${d.aceita ? (d.valor == null ? '<small>a combinar</small>' : s.precoHTML(Math.max(1, Math.round(d.valor)))) : '<small>não compra</small>'}</label>`).join('');
        const caixa = loja.caixa?.limitado ? `<p class="lp-dica">${esc(loja.lojista.nome)} tem ${esc(s.formatarPreco(loja.caixa.valor))} em caixa.</p>` : '';
        const r = await dialogo(loja, {
            window: { title: `Vender para ${loja.lojista.nome}` },
            content: `<div class="lp-dialogo"><input type="search" class="lp-dlg-busca" placeholder="Buscar na mochila…" aria-label="Buscar na mochila">
                <div class="lp-escolhas">${linhas}</div>
                <div class="lp-linha lp-venda-conta"><label class="lp-campo lp-curto">Quantidade <input type="number" name="qtd" value="1" min="1"></label><div class="lp-venda-oferta"><small>Oferta estimada</small><b data-oferta>Escolha um item</b></div></div>
                ${caixa}<p class="lp-dica">É uma estimativa: ${esc(loja.lojista.nome)} avalia antes de fechar.</p></div>`,
            render: (_e, d) => {
                const f = d.element.querySelector('form') ?? d.element;
                const q = f.querySelector('[name=qtd]');
                const saida = f.querySelector('[data-oferta]');
                const ok = f.querySelector('button[data-action=ok], button[data-b=ok]');
                const conta = () => {
                    const it = dados.find((x) => x.id === f.querySelector('[name=item]:checked')?.value);
                    if (ok) ok.disabled = !it;
                    if (!it) return;
                    q.max = it.max;
                    if (Number(q.value) > it.max) q.value = it.max;
                    saida.innerHTML = it.valor == null ? 'a combinar' : s.precoHTML(Math.max(1, Math.round(it.valor * (Number(q.value) || 1))));
                };
                f.addEventListener('input', conta);
                f.querySelector('.lp-dlg-busca').addEventListener('input', (ev) => {
                    const b = ev.target.value.trim().toLowerCase();
                    for (const l of f.querySelectorAll('[data-nome]')) l.hidden = !l.dataset.nome.includes(b);
                });
                conta();
            },
            buttons: [{ action: 'ok', label: 'Oferecer', icon: 'fa-solid fa-hand-holding-dollar', default: true, callback: (_ev, b) => ({ itemId: b.form.querySelector('[name=item]:checked')?.value, qtd: Number(b.form.elements.qtd.value) || 1 }) }, { action: 'cancelar', label: 'Cancelar' }]
        });
        if (!r?.itemId) return;
        try {
            aviso('Oferta enviada. Aguarde o lojista…');
            const res = await pedir('vender', { lojaId: this.lojaId, actorId: ator.id, ...r });
            if (res.status === 'recusada') return aviso(`${loja.lojista.nome} recusou a oferta.${res.fala ? ` “${res.fala}”` : ''}`, 'warn');
            if (res.status === 'proposta') {
                const ok = await confirmar(loja, { titulo: 'Contraproposta', texto: `<p>${esc(loja.lojista.nome)} oferece</p><p class="lp-destaque">${s.precoHTML(res.valor)}</p>`, sim: 'Aceitar', nao: 'Recusar', icone: 'fa-solid fa-handshake' });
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
        const loja = this.loja;
        const it = loja.secoes.flatMap((x) => x.itens).find((i) => i.uid === t.dataset.uid);
        const preco = precoFinal(loja, it, ator).preco;
        const ok = await confirmar(loja, { titulo: 'Encomendar', texto: `<p>Pagar <b>${esc(sistema().formatarPreco(preco))}</b> agora por <b>${esc(it.nome)}</b> e receber na próxima reposição?</p>`, sim: 'Pagar e encomendar', icone: 'fa-solid fa-truck' });
        if (!ok) return;
        try {
            await pedir('encomendar', { lojaId: this.lojaId, actorId: ator.id, secaoId: t.dataset.secao, uid: t.dataset.uid });
        } catch (e) {
            aviso(e.message, 'warn');
        }
    }

    async _onVerItem(_e, t) {
        const doc = await fromUuid(t.dataset.uuid);
        doc?.sheet?.render(true);
    }

    /* ----------------------------- Mestre ----------------------------- */

    async _onSortear(_e, t) {
        const loja = this.loja;
        const id = t.dataset.secao ?? this.secaoAtual;
        const alvos = id === TODAS ? loja.secoes : loja.secoes.filter((x) => x.id === id);
        if (!alvos.length) return;
        lembrar(loja, alvos.length > 1 ? 'sorteio de todas as seções' : `sorteio de ${alvos[0].nome}`);
        let n = 0;
        for (const sec of alvos) n += (await sortearSecao(loja, sec)).quantidade;
        await salvarLoja(loja);
        aviso(n ? `${alvos.length > 1 ? 'Loja reposta' : alvos[0].nome}: ${n} itens sorteados.` : 'Nenhum item combina com a regra de sorteio. Ajuste em Gerenciar → Seções.', n ? 'info' : 'warn');
        if (loja.encomendas?.lista?.length) {
            const e = await entregarEncomendas(loja.id);
            if (e) aviso(`${e} encomenda(s) entregue(s).`);
        }
    }

    _onAdicionar() {
        game.modules.get(MOD).api.catalogo(this.lojaId, this.secaoAtual === TODAS ? null : this.secaoAtual);
    }

    async _onDesfazer() {
        const r = await desfazer(this.lojaId);
        aviso(r ? `Desfeito: ${r}.` : 'Não dá mais para desfazer: a loja teve movimento depois disso.', r ? 'info' : 'warn');
    }

    async _onOcultarItem(_e, t) {
        await alterarLoja(this.lojaId, (l) => {
            const it = l.secoes.flatMap((x) => x.itens).find((i) => i.uid === t.dataset.uid);
            if (it) it.oculto = !it.oculto;
        });
    }

    async _onTravar(_e, t) {
        await alterarLoja(this.lojaId, (l) => {
            const it = l.secoes.find((x) => x.id === t.dataset.secao)?.itens.find((i) => i.uid === t.dataset.uid);
            if (it) it.travado = !it.travado;
        });
    }

    async _onRemoverItem(_e, t) {
        await alterarLoja(this.lojaId, (l) => {
            const sec = l.secoes.find((x) => x.itens.some((i) => i.uid === t.dataset.uid));
            if (!sec) return;
            lembrar(l, `retirada de ${sec.itens.find((i) => i.uid === t.dataset.uid).nome}`);
            sec.itens = sec.itens.filter((i) => i.uid !== t.dataset.uid);
        });
        if (this.detalhe?.uid === t.dataset.uid) this._onFecharDetalhe();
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

    /** O mestre passa a ver e usar a loja como um personagem (ou volta à visão do mestre, com null). */
    _verComo(actorId) {
        this.atorId = actorId;
        this.carrinho = [];
        this.modoRoubo = false;
        this.filtros = { posso: false, combina: false, estoque: false };
        this.render();
    }

    _onVoltarMestre() {
        this._verComo(null);
    }

    async _onEntregar() {
        const n = await entregarEncomendas(this.lojaId);
        aviso(n ? `${n} encomenda(s) entregue(s).` : 'Nenhuma encomenda pendente.');
    }
}
