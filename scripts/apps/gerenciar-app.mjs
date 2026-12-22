import { MOD, path, novoId, personagensJogadores, aviso, comSinal, ManterFoco } from '../util.mjs';
import { dialogo, confirmar } from '../dialogo.mjs';
import { sistema } from '../sistemas/index.mjs';
import { obterLoja, alterarLoja, salvarLoja, grupos, novaSecao, regraPadrao, propagarGrupo, humorRotulo, fatorHumor, lembrar, podeDesfazer, desfazer } from '../loja.mjs';
import { temasDoEstilo, opcoesSeletor, sortearPecas, pecasDoTema, variaveisTema, estiloInline } from '../temas.mjs';
import { pacotesDisponiveis, sortearSecao, contarCandidatos, limparCache, entradasDoPacote } from '../catalogo.mjs';
import { colocarNaCena } from '../cena.mjs';
import { infoRegiao, infoCena } from '../cena-loja.mjs';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

const PRESETS_EVENTO = [
    { nome: 'Guerra', pct: 25, categorias: ['armaPrimaria', 'armaSecundaria', 'armadura', 'laminas', 'impacto', 'haste', 'distancia', 'armaduras', 'escudos'] },
    { nome: 'Festival', pct: -10, categorias: [] },
    { nome: 'Fome', pct: 50, categorias: ['consumivel', 'consumiveis'] },
    { nome: 'Inverno rigoroso', pct: 15, categorias: [] },
    { nome: 'Rota comercial saqueada', pct: 30, categorias: [] },
    { nome: 'Praga', pct: 40, categorias: ['consumivel', 'consumiveis', 'alquimicos'] }
];

const TIPOS_FALA = { conversa: 'Conversa (boatos, dicas)', boasVindas: 'Boas-vindas', compra: 'Compra', venda: 'Venda', recusa: 'Recusa', pechinchaSucesso: 'Pechincha bem-sucedida', pechinchaFalha: 'Pechincha que falhou', roubo: 'Roubo descoberto', fechada: 'Loja fechada' };

export class GerenciarApp extends ManterFoco(HandlebarsApplicationMixin(ApplicationV2)) {
    constructor(lojaId, options = {}) {
        super({ ...options, id: `loja-premium-gerenciar-${lojaId}` });
        this.lojaId = lojaId;
        this.aba = 'identidade';
        this.secaoAberta = null;
    }

    static DEFAULT_OPTIONS = {
        classes: ['loja-premium', 'lp-oficina', 'lp-gerenciar'],
        window: { title: 'Gerenciar loja', resizable: true, icon: 'fa-solid fa-gear' },
        position: { width: 960, height: 760 },
        actions: {
            aba: GerenciarApp.prototype._onAba,
            alternar: GerenciarApp.prototype._onAlternar,
            tema: GerenciarApp.prototype._onTema,
            limparDestaque: GerenciarApp.prototype._onLimparDestaque,
            desfazer: GerenciarApp.prototype._onDesfazer,
            limparImagem: GerenciarApp.prototype._onLimparImagem,
            imagem: GerenciarApp.prototype._onImagem,
            peca: GerenciarApp.prototype._onPeca,
            sortearTema: GerenciarApp.prototype._onSortearTema,
            limparPecas: GerenciarApp.prototype._onLimparPecas,
            salvarTema: GerenciarApp.prototype._onSalvarTema,
            layout: GerenciarApp.prototype._onLayout,
            novaSecao: GerenciarApp.prototype._onNovaSecao,
            abrirSecao: GerenciarApp.prototype._onAbrirSecao,
            removerSecao: GerenciarApp.prototype._onRemoverSecao,
            moverSecao: GerenciarApp.prototype._onMoverSecao,
            novaLinha: GerenciarApp.prototype._onNovaLinha,
            removerLinha: GerenciarApp.prototype._onRemoverLinha,
            sortearSecao: GerenciarApp.prototype._onSortearSecao,
            sortearTodas: GerenciarApp.prototype._onSortearTodas,
            novoEvento: GerenciarApp.prototype._onNovoEvento,
            removerEvento: GerenciarApp.prototype._onRemoverEvento,
            novaRegra: GerenciarApp.prototype._onNovaRegra,
            removerRegra: GerenciarApp.prototype._onRemoverRegra,
            removerGuarda: GerenciarApp.prototype._onRemoverGuarda,
            novaFala: GerenciarApp.prototype._onNovaFala,
            removerFala: GerenciarApp.prototype._onRemoverFala,
            novoGrupo: GerenciarApp.prototype._onNovoGrupo,
            desbarrar: GerenciarApp.prototype._onDesbarrar,
            limparPechinchas: GerenciarApp.prototype._onLimparPechinchas,
            naCena: GerenciarApp.prototype._onNaCena,
            recalcular: GerenciarApp.prototype._onRecalcular,
            restaurarFaixas: GerenciarApp.prototype._onRestaurarFaixas,
            abrirLoja: GerenciarApp.prototype._onAbrirLoja,
            irParaCena: GerenciarApp.prototype._onIrParaCena,
            novaArea: GerenciarApp.prototype._onNovaArea,
            aplicarIconesCena: GerenciarApp.prototype._onAplicarIconesCena
        }
    };

    static PARTS = { main: { template: path('templates/gerenciar.hbs'), templates: [path('templates/partes/fachada-vazia.hbs')], scrollable: ['.lp-g-conteudo'] } };

    get title() {
        return `Gerenciar: ${obterLoja(this.lojaId)?.nome ?? ''}`;
    }

    async _prepareContext() {
        const loja = obterLoja(this.lojaId);
        const s = sistema();
        if (!loja) return { vazio: true };
        loja.humorACada ??= s.estilo === 'eem' ? 9 : 100;
        const estilo = s.estilo;
        const pecas = pecasDoTema(loja, estilo);
        const temas = Object.entries(temasDoEstilo(estilo)).map(([id, t]) => ({ id, nome: t.nome, sel: id === loja.tema.base && !loja.tema.pecas, estilo: estiloInline(variaveisTema({ tema: { base: id } }, estilo)) }));
        const seletor = opcoesSeletor(estilo).map((g) => ({ ...g, atual: g.opcoes.find((o) => o.id === pecas[g.chave])?.nome ?? '', opcoes: g.opcoes.map((o) => ({ ...o, sel: o.id === pecas[g.chave] })) }));
        const pcs = personagensJogadores();
        const cats = s.categorias;
        this._pacotes ??= await pacotesDisponiveis();
        const marcar = (lista, ids) => lista.map((x) => ({ ...x, sel: (ids ?? []).includes(x.id) }));
        const secoes = await Promise.all(loja.secoes.map(async (sec, i) => ({
            ...sec, indice: i, aberta: sec.id === this.secaoAberta, nItens: sec.itens.length, variasLinhas: sec.regra.linhas.length > 1,
            regraTxt: sec.regra.linhas.map((l) => `${l.qtdMin === l.qtdMax ? l.qtdMin : `${l.qtdMin}–${l.qtdMax}`} ${l.categorias?.length ? l.categorias.map((c) => cats.find((x) => x.id === c)?.nome.toLowerCase()).filter(Boolean).join(', ') : 'itens'}`).join(' + '),
            acessoLista: pcs.map((a) => ({ id: a.id, nome: a.name, sel: sec.acesso?.includes(a.id) })),
            eventosLista: loja.eventos.map((e) => ({ id: e.id, nome: e.nome, sel: e.id === sec.condicoes?.eventoId })),
            linhas: await Promise.all(sec.regra.linhas.map(async (l, j) => ({
                ...l, j,
                cats: marcar(cats, l.categorias),
                pats: [1, 2, 3, 4].map((n) => ({ id: n, nome: `P${n}`, sel: (l.patamares ?? []).map(Number).includes(n) })),
                rars: marcar(s.raridades, l.raridades),
                candidatos: sec.id === this.secaoAberta ? await contarCandidatos(loja, l) : null
            })))
        })));
        const gruposMundo = grupos();
        const povos = await s.listaPovos();
        const guardas = await Promise.all((loja.guardas ?? []).map(async (u) => { const a = await fromUuid(u); return { uuid: u, nome: a?.name ?? '(ficha apagada)', img: a?.img }; }));
        const dh = estilo === 'dh';
        const exemploPreco = dh ? 100 : 9;
        let faixas = null;
        if (dh) {
            const f = s.faixas();
            const R = { comum: 'Comum', incomum: 'Incomum', raro: 'Raro', lendario: 'Lendário' };
            faixas = {
                equipamento: [1, 2, 3, 4].map((n) => ({ rotulo: `Patamar ${n}`, caminho: `equipamento.${n}`, min: f.equipamento[n][0], max: f.equipamento[n][1] })),
                consumivel: Object.keys(R).map((k) => ({ rotulo: R[k], caminho: `consumivel.${k}`, min: f.consumivel[k][0], max: f.consumivel[k][1] })),
                item: Object.keys(R).map((k) => ({ rotulo: R[k], caminho: `item.${k}`, min: f.item[k][0], max: f.item[k][1] })),
                cortes: f.cortes
            };
        }
        const amostra = loja.secoes.flatMap((x) => x.itens)[0];
        const vars = variaveisTema(loja, estilo);
        const im = (campo, nome, dica, sem, classe) => ({ campo, nome, dica, sem, classe, src: foundry.utils.getProperty(loja, campo) });
        return {
            imagens: [
                im('imagem', 'Fachada', '5:1, ex.: 2000 × 400 px. O texto fica à esquerda.', 'fachada desenhada', 'larga'),
                im('lojista.retrato', 'Retrato do lojista', dh ? '4:5 em pé, ex.: 800 × 1000 px.' : 'PNG transparente, 3:2 deitado, ex.: 600 × 400 px.', 'sem retrato', 'alta'),
                im('estante.imagem', 'Estante', '16:9, prateleiras vazias de frente, ex.: 1920 × 1080 px.', 'estante desenhada', 'media'),
                im('tokenImg', 'Token na cena', 'Quadrada, ex.: 400 × 400 px.', 'usa o retrato', 'quadrada')
            ],
            amostra: { nome: amostra?.nome ?? 'Espada longa', resumo: amostra?.resumo ?? 'Corpo a corpo', img: amostra?.img, preco: s.precoHTML(amostra?.preco ?? (dh ? 38 : 7)) },
            corDestaque: loja.tema.destaque || vars['--lp-accent'], desfazerTxt: podeDesfazer(loja),
            loja, s, dh, eem: !dh, aba: this.aba,
abas: [['identidade', 'Identidade', 'fa-signature'], ['visual', 'Aparência', 'fa-palette'], ['secoes', 'Seções e sorteio', 'fa-dice'], ['precos', 'Preços e humor', 'fa-coins'], ['comercio', 'Compra e venda', 'fa-handshake'], ['regras', 'Furto e recusas', 'fa-shield-halved'], ['falas', 'Falas', 'fa-comment-dots'], ['cena', 'Loja em cena', 'fa-map']].map(([id, nome, icone]) => ({ id, nome, icone, ativa: id === this.aba })),
            temas, seletor, pecas, temEdicao: !!loja.tema.pecas,
            previa: estiloInline(vars), previaClasses: vars.classes,
            layouts: [['vitrine', 'Vitrine', 'Banner largo e retrato grande'], ['balcao', 'Balcão', 'Lojista à esquerda'], ['letreiro', 'Letreiro', 'Placa no centro'], ['compacto', 'Compacto', 'Faixa fina']].map(([id, nome, dica]) => ({ id, nome, dica, sel: id === (loja.layout ?? 'vitrine') })),
            secoes, categorias: cats,
            pacotes: this._pacotes.map((p) => ({ ...p, sel: loja.fontes.includes(p.id) })),
            eventos: loja.eventos.map((e) => ({ ...e, cats: marcar(cats, e.categorias) })),
            presets: PRESETS_EVENTO.map((p, i) => ({ i, nome: p.nome, pctTxt: `${comSinal(p.pct)}%` })),
            vendaCats: marcar(cats, loja.venda.categorias),
            humorTxt: humorRotulo(loja.humor), humorPct: Math.round((fatorHumor(loja) - 1) * 100),
            exemploTxt: `o que custa ${s.formatarPreco(exemploPreco)} sai por ${s.formatarPreco(Math.round(exemploPreco * fatorHumor(loja)))}`,
            humorCompraTxt: loja.humorACada > 0 ? `Uma compra de ${s.formatarPreco(loja.humorACada * 10)} sobe o humor em 10; a sobra não acumula.` : 'Compras não mudam o humor.',
            povos, regrasPovo: (loja.regrasPovo ?? []).map((r, i) => ({
                ...r, i, porPersonagem: r.tipo === 'personagem',
                povosLista: povos.map((p) => ({ nome: p, sel: p === r.povo })),
                personagens: game.actors.filter((a) => s.tiposAtor.includes(a.type)).map((a) => ({ id: a.id, nome: a.name, sel: a.id === r.actorId }))
            })),
            guardas,
            falas: Object.entries(TIPOS_FALA).map(([tipo, nome]) => ({ tipo, nome, lista: loja.lojista.falas?.[tipo] ?? [] })),
            grupos: gruposMundo.map((g) => ({ ...g, sel: loja.grupos?.includes(g.id) })),
            barrados: (loja.barrados ?? []).map((id) => ({ id, nome: game.actors.get(id)?.name ?? '?' })),
            pechinchas: Object.entries(loja.pechinchas ?? {}).map(([id, p]) => ({ nome: game.actors.get(id)?.name ?? '?', pct: p.pct })),
            unidade: s.unidade, faixas,
            ...this._contextoCena(loja)
        };
    }

    _onRender(context, options) {
        super._onRender(context, options);
        const el = this.element;
        for (const inp of el.querySelectorAll('[data-regiao], [data-c-campo]')) {
            inp.addEventListener('change', (ev) => this._onCampoCena(ev.currentTarget));
        }
        for (const inp of el.querySelectorAll('[data-campo]')) {
            inp.addEventListener('change', (ev) => this._onCampo(ev.currentTarget));
        }
        for (const inp of el.querySelectorAll('[data-faixa]')) {
            inp.addEventListener('change', async (ev) => {
                const { faixa, lado } = ev.currentTarget.dataset;
                const atual = foundry.utils.deepClone(game.settings.get(MOD, 'faixasDaggerheart') ?? {});
                const f = sistema().faixas();
                if (faixa === 'cortes') {
                    const c = [...f.cortes];
                    c[Number(lado)] = Number(ev.currentTarget.value);
                    atual.cortes = c;
                } else {
                    const par = [...foundry.utils.getProperty(f, faixa)];
                    par[lado === 'min' ? 0 : 1] = Number(ev.currentTarget.value);
                    foundry.utils.setProperty(atual, faixa, par);
                }
                await game.settings.set(MOD, 'faixasDaggerheart', atual);
                limparCache();
                this.render();
            });
        }
        const drop = el.querySelector('[data-soltar-guardas]');
        drop?.addEventListener('dragover', (ev) => ev.preventDefault());
        drop?.addEventListener('drop', async (ev) => {
            ev.preventDefault();
            let d;
            try { d = JSON.parse(ev.dataTransfer.getData('text/plain')); } catch { return; }
            if (d.type !== 'Actor') return aviso('Arraste fichas de personagem/adversário.', 'warn');
            await alterarLoja(this.lojaId, (l) => { if (!l.guardas.includes(d.uuid)) l.guardas.push(d.uuid); });
        });
    }

    /** Campo genérico: data-campo="caminho" (aceita {secao}/{linha}/{evento}/{regra}/{fala}). */
    async _onCampo(inp) {
        const campo = inp.dataset.campo;
        let valor;
        if (inp.type === 'checkbox' && inp.dataset.lista !== undefined) valor = null;
        else if (inp.type === 'checkbox') valor = inp.checked;
        else if (inp.type === 'number' || inp.type === 'range') valor = inp.value === '' ? null : Number(inp.value);
        else valor = inp.value;
        await alterarLoja(this.lojaId, async (l) => {
            const alvo = this._alvo(l, inp.dataset);
            if (inp.dataset.lista !== undefined) {
                // Caixa de seleção que entra/sai de uma lista
                const arr = foundry.utils.getProperty(alvo, campo) ?? [];
                const v = isNaN(Number(inp.value)) || inp.dataset.texto !== undefined ? inp.value : Number(inp.value);
                const i = arr.findIndex((x) => String(x) === String(v));
                if (inp.checked && i < 0) arr.push(v);
                if (!inp.checked && i >= 0) arr.splice(i, 1);
                foundry.utils.setProperty(alvo, campo, arr);
            } else if (inp.dataset.virgulas !== undefined) {
                foundry.utils.setProperty(alvo, campo, String(valor).split(',').map((t) => t.trim()).filter(Boolean));
            } else {
                const antes = foundry.utils.getProperty(alvo, campo);
                foundry.utils.setProperty(alvo, campo, valor);
                // Evento concluído se espalha pelo grupo
                if (campo === 'concluido' && valor && !antes && inp.dataset.evento) this._espalhar = foundry.utils.deepClone(alvo);
                if (campo === 'ativo' && inp.dataset.evento && alvo.espalhar) this._espalhar = foundry.utils.deepClone(alvo);
            }
        });
        if (this._espalhar) {
            const ev = this._espalhar;
            this._espalhar = null;
            await propagarGrupo(obterLoja(this.lojaId), { evento: ev });
        }
    }

    /** Dados da aba "Loja em cena". */
    _contextoCena(loja) {
        const cena = game.scenes.get(loja.cena?.sceneId) ?? null;
        const ic = infoCena(cena);
        const exib = loja.cena?.exibicao ?? 'modulo';
        const regioes = cena ? cena.regions.contents.map((r) => {
            const i = infoRegiao(r) ?? {};
            const minha = i.lojaId === loja.id;
            const tipo = minha ? i.tipo ?? '' : '';
            return {
                id: r.id, nome: r.name, cor: r.color?.css ?? r.color ?? '#888',
                deOutraLoja: !!i.lojaId && !minha && !!i.tipo,
                tipo, prateleira: tipo === 'prateleira', balcao: tipo === 'balcao',
                secoes: loja.secoes.map((x) => ({ id: x.id, nome: x.nome, sel: minha && x.id === i.secaoId })),
                icones: minha ? i.icones ?? 'cena' : 'cena',
                tamanho: minha ? i.tamanho ?? '' : '',
                tokens: cena.tokens.contents.map((t) => ({ id: t.id, nome: t.name, sel: minha && t.id === i.tokenId }))
            };
        }) : [];
        return {
            cenas: game.scenes.contents.map((c) => ({ id: c.id, nome: c.name, sel: c.id === cena?.id })),
            cenaLigada: !!cena, cenaNome: cena?.name,
            cenaIcones: ic.icones !== false, tamanhos: [0.4, 0.5, 0.6, 0.75, 1].map((v) => ({ v, sel: Number(ic.tamanho) === v })),
            exibicoes: [['modulo', 'Padrão do mundo'], ['painel', 'Painel na lateral'], ['flutuante', 'Caixa perto do token'], ['janela', 'Janela pequena']].map(([id, nome]) => ({ id, nome, sel: id === exib })),
            regioes
        };
    }

    async _onIrParaCena() {
        const c = game.scenes.get(obterLoja(this.lojaId).cena?.sceneId);
        if (c) await c.view();
    }

    /** Cria uma área retangular no centro da tela, já ligada a esta loja. */
    async _onNovaArea(_e, t) {
        const loja = obterLoja(this.lojaId);
        const cena = game.scenes.get(loja.cena?.sceneId);
        if (!cena) return aviso('Escolha a cena da loja primeiro.', 'warn');
        if (canvas.scene !== cena) await cena.view();
        const gs = cena.grid.size;
        const { x, y } = canvas.stage.pivot;
        const balcao = t.dataset.tipo === 'balcao';
        const w = gs * (balcao ? 3 : 2);
        const h = gs * (balcao ? 3 : 1);
        const flags = balcao ? { lojaId: loja.id, tipo: 'balcao', tokenId: cena.tokens.find((k) => k.actor?.flags?.[MOD]?.lojaId === loja.id)?.id ?? '' } : { lojaId: loja.id, tipo: 'prateleira', secaoId: loja.secoes[0]?.id ?? '', icones: 'cena' };
        await cena.createEmbeddedDocuments('Region', [{
            name: balcao ? `Balcão — ${loja.lojista.nome}` : `Prateleira — ${loja.secoes[0]?.nome ?? ''}`,
            color: balcao ? '#e0aa45' : '#62c56d',
            shapes: [{ type: 'rectangle', x: Math.round(x - w / 2), y: Math.round(y - h / 2), width: w, height: h }],
            flags: { [MOD]: flags }
        }]);
        aviso('Área criada no centro da tela. Ajuste o tamanho e a posição com a ferramenta de Regiões.');
        this.render();
    }

    async _onAplicarIconesCena() {
        const cena = game.scenes.get(obterLoja(this.lojaId).cena?.sceneId);
        if (!cena) return;
        const ups = cena.regions.filter((r) => infoRegiao(r)?.tipo === 'prateleira').map((r) => ({ _id: r.id, [`flags.${MOD}.icones`]: 'cena', [`flags.${MOD}.tamanho`]: '' }));
        if (ups.length) await cena.updateEmbeddedDocuments('Region', ups);
        aviso(`${ups.length} prateleira(s) passaram a seguir o padrão da cena.`);
        this.render();
    }

    async _onCampoCena(inp) {
        const loja = obterLoja(this.lojaId);
        const cena = game.scenes.get(loja.cena?.sceneId);
        const { regiao, rCampo, cCampo } = inp.dataset;
        const v = inp.type === 'checkbox' ? inp.checked : inp.value;
        if (cCampo && cena) {
            await cena.update({ [`flags.${MOD}.${cCampo}`]: cCampo === 'tamanho' ? Number(v) || 0.6 : v });
        } else if (regiao && cena) {
            const r = cena.regions.get(regiao);
            const up = { [`flags.${MOD}.${rCampo}`]: v, [`flags.${MOD}.lojaId`]: v || rCampo !== 'tipo' ? loja.id : '' };
            if (rCampo === 'tipo' && v === 'prateleira' && !infoRegiao(r)?.secaoId) up[`flags.${MOD}.secaoId`] = loja.secoes[0]?.id ?? '';
            await r.update(up);
        }
        this.render();
    }

    _alvo(l, ds) {
        if (ds.secao) {
            const sec = l.secoes.find((x) => x.id === ds.secao);
            if (ds.linha) return sec.regra.linhas.find((x) => x.id === ds.linha);
            return sec;
        }
        if (ds.evento) return l.eventos.find((x) => x.id === ds.evento);
        if (ds.regra !== undefined) return l.regrasPovo[Number(ds.regra)];
        if (ds.fala) return l.lojista.falas[ds.tipo].find((x) => x.id === ds.fala);
        return l;
    }

    _onAba(_e, t) {
        this.aba = t.dataset.aba;
        this.render().then(() => { const c = this.element.querySelector('.lp-g-conteudo'); if (c) c.scrollTop = 0; });
    }

    async _onAlternar() {
        await alterarLoja(this.lojaId, (l) => { l.aberta = !l.aberta; });
    }

    async _onDesfazer() {
        const r = await desfazer(this.lojaId);
        if (r) aviso(`Desfeito: ${r}.`);
    }

    async _onLimparImagem(_e, t) {
        await alterarLoja(this.lojaId, (l) => foundry.utils.setProperty(l, t.dataset.alvo, ''));
    }

    async _onImagem(_e, t) {
        const campo = t.dataset.alvo;
        const atual = foundry.utils.getProperty(obterLoja(this.lojaId), campo) ?? '';
        const fp = new foundry.applications.apps.FilePicker.implementation({
            type: 'image', current: atual,
            callback: (p) => alterarLoja(this.lojaId, (l) => foundry.utils.setProperty(l, campo, p))
        });
        fp.render(true);
    }

    /* Visual */
    async _onTema(_e, t) {
        await alterarLoja(this.lojaId, (l) => { l.tema = { base: t.dataset.id, pecas: null, destaque: '' }; });
    }
    async _onLimparDestaque() {
        await alterarLoja(this.lojaId, (l) => { l.tema.destaque = ''; });
    }
    async _onPeca(_e, t) {
        await alterarLoja(this.lojaId, (l) => {
            const s = sistema();
            l.tema.pecas = { ...pecasDoTema(l, s.estilo), ...(l.tema.pecas ?? {}), [t.dataset.chave]: t.dataset.id };
        });
    }
    async _onSortearTema() {
        await alterarLoja(this.lojaId, (l) => { l.tema.pecas = sortearPecas(sistema().estilo); });
    }
    async _onLimparPecas() {
        await alterarLoja(this.lojaId, (l) => { l.tema.pecas = null; });
    }
    async _onSalvarTema() {
        const nome = await dialogo(obterLoja(this.lojaId), { window: { title: 'Salvar como tema' }, content: '<div class="lp-dialogo"><label class="lp-campo">Nome do tema <input type="text" name="nome" value="Meu tema" placeholder="" autofocus></label></div>', buttons: [{ action: 'ok', label: 'Salvar', icon: 'fa-solid fa-check', default: true, callback: (_e, b) => b.form.elements.nome.value.trim() }, { action: 'cancelar', label: 'Cancelar', callback: () => null }] });
        if (!nome) return;
        const s = sistema();
        const loja = obterLoja(this.lojaId);
        const temas = foundry.utils.deepClone(game.settings.get(MOD, 'temasProprios') ?? {});
        const id = `proprio-${novoId().slice(0, 8)}`;
        temas[id] = { ...pecasDoTema(loja, s.estilo), nome, estilo: s.estilo, destaque: loja.tema.destaque ?? '' };
        await game.settings.set(MOD, 'temasProprios', temas);
        await alterarLoja(this.lojaId, (l) => { l.tema = { base: id, pecas: null, destaque: l.tema.destaque }; });
        aviso(`Tema “${nome}” salvo. Ele aparece para todas as lojas.`);
    }
    async _onLayout(_e, t) {
        await alterarLoja(this.lojaId, (l) => { l.layout = t.dataset.id; });
    }

    /* Seções */
    async _onNovaSecao(_e, t) {
        const sec = novaSecao(t.dataset.secreta ? 'Sala dos Fundos' : 'Nova seção', !!t.dataset.secreta);
        this.secaoAberta = sec.id;
        await alterarLoja(this.lojaId, (l) => { l.secoes.push(sec); });
    }
    _onAbrirSecao(_e, t) { this.secaoAberta = this.secaoAberta === t.dataset.secao ? null : t.dataset.secao; this.render(); }
    async _onRemoverSecao(_e, t) {
        const ok = await confirmar(obterLoja(this.lojaId), { titulo: 'Remover seção', texto: '<p>Remover a seção e os itens dela?</p>', sim: 'Remover', icone: 'fa-solid fa-trash', perigo: true });
        if (ok) await alterarLoja(this.lojaId, (l) => { lembrar(l, 'remoção de seção'); l.secoes = l.secoes.filter((x) => x.id !== t.dataset.secao); });
    }
    async _onMoverSecao(_e, t) {
        await alterarLoja(this.lojaId, (l) => {
            const i = l.secoes.findIndex((x) => x.id === t.dataset.secao);
            const j = i + Number(t.dataset.dir);
            if (i < 0 || j < 0 || j >= l.secoes.length) return;
            [l.secoes[i], l.secoes[j]] = [l.secoes[j], l.secoes[i]];
        });
    }
    async _onNovaLinha(_e, t) {
        await alterarLoja(this.lojaId, (l) => { l.secoes.find((x) => x.id === t.dataset.secao).regra.linhas.push({ ...regraPadrao().linhas[0], id: novoId(), qtdMin: 1, qtdMax: 2 }); });
    }
    async _onRemoverLinha(_e, t) {
        await alterarLoja(this.lojaId, (l) => { const r = l.secoes.find((x) => x.id === t.dataset.secao).regra; r.linhas = r.linhas.filter((x) => x.id !== t.dataset.linha); });
    }
    async _onSortearSecao(_e, t) {
        const loja = obterLoja(this.lojaId);
        const sec = loja.secoes.find((x) => x.id === t.dataset.secao);
        lembrar(loja, `sorteio de ${sec.nome}`);
        const r = await sortearSecao(loja, sec);
        await salvarLoja(loja);
        aviso(`${sec.nome}: ${r.quantidade} itens sorteados (${sistema().formatarPreco(r.total)} no total).`);
    }
    async _onSortearTodas() {
        const loja = obterLoja(this.lojaId);
        lembrar(loja, 'sorteio de todas as seções');
        let n = 0;
        for (const sec of loja.secoes) n += (await sortearSecao(loja, sec)).quantidade;
        await salvarLoja(loja);
        aviso(`${n} itens sorteados em ${loja.secoes.length} seções.`);
    }

    /* Economia */
    async _onNovoEvento(_e, t) {
        const p = t.dataset.preset != null ? PRESETS_EVENTO[Number(t.dataset.preset)] : { nome: 'Novo evento', pct: 0, categorias: [] };
        const cats = sistema().categorias.map((c) => c.id);
        await alterarLoja(this.lojaId, (l) => { l.eventos.push({ id: novoId(), nome: p.nome, pct: p.pct, categorias: p.categorias.filter((c) => cats.includes(c)), ativo: true, concluido: false, espalhar: false }); });
    }
    async _onRemoverEvento(_e, t) {
        await alterarLoja(this.lojaId, (l) => { l.eventos = l.eventos.filter((x) => x.id !== t.dataset.evento); });
    }

    /* Regras */
    async _onNovaRegra() {
        await alterarLoja(this.lojaId, (l) => { (l.regrasPovo ??= []).push({ tipo: 'povo', povo: '', actorId: '', acao: 'sobretaxa', pct: 25 }); });
    }
    async _onRemoverRegra(_e, t) {
        await alterarLoja(this.lojaId, (l) => { l.regrasPovo.splice(Number(t.dataset.regra), 1); });
    }
    async _onRemoverGuarda(_e, t) {
        await alterarLoja(this.lojaId, (l) => { l.guardas = l.guardas.filter((u) => u !== t.dataset.uuid); });
    }
    async _onDesbarrar(_e, t) {
        await alterarLoja(this.lojaId, (l) => { l.barrados = l.barrados.filter((x) => x !== t.dataset.id); });
    }
    async _onLimparPechinchas() {
        await alterarLoja(this.lojaId, (l) => { l.pechinchas = {}; });
    }

    /* Falas */
    async _onNovaFala(_e, t) {
        await alterarLoja(this.lojaId, (l) => { (l.lojista.falas[t.dataset.tipo] ??= []).push({ id: novoId(), texto: '', ativa: true }); });
    }
    async _onRemoverFala(_e, t) {
        await alterarLoja(this.lojaId, (l) => { l.lojista.falas[t.dataset.tipo] = l.lojista.falas[t.dataset.tipo].filter((x) => x.id !== t.dataset.fala); });
    }

    /* Grupos de lojas */
    async _onNovoGrupo() {
        const nome = await dialogo(obterLoja(this.lojaId), { window: { title: 'Novo grupo de lojas' }, content: '<div class="lp-dialogo"><label class="lp-campo">Nome do grupo <input type="text" name="nome" value="" placeholder="Porto Cinzento, Guilda dos Ferreiros…" autofocus></label></div>', buttons: [{ action: 'ok', label: 'Criar', icon: 'fa-solid fa-check', default: true, callback: (_e, b) => b.form.elements.nome.value.trim() }, { action: 'cancelar', label: 'Cancelar', callback: () => null }] });
        if (!nome) return;
        const g = foundry.utils.deepClone(grupos());
        const id = novoId();
        g.push({ id, nome });
        await game.settings.set(MOD, 'grupos', g);
        await alterarLoja(this.lojaId, (l) => { l.grupos.push(id); });
    }

    /** Sorteia de novo o preço de todos os itens da loja pela tabela atual. */
    async _onRecalcular() {
        const ok = await confirmar(obterLoja(this.lojaId), { titulo: 'Refazer preços', texto: '<p>Sortear de novo o preço de todos os itens desta loja pela tabela atual? Os preços que você digitou serão trocados.</p>', sim: 'Refazer preços', icone: 'fa-solid fa-dice' });
        if (!ok) return;
        const s = sistema();
        await alterarLoja(this.lojaId, async (l) => {
            lembrar(l, 'preços refeitos');
            for (const sec of l.secoes) for (const it of sec.itens) {
                const doc = await fromUuid(it.uuid);
                if (!doc) continue;
                const e = { _id: doc.id, uuid: doc.uuid, name: doc.name, img: doc.img, type: doc.type, system: doc.system };
                it.preco = s.precoPadrao(s.classificar(e, doc.pack ?? ''));
            }
        });
        aviso('Preços recalculados.');
    }

    async _onRestaurarFaixas() {
        await game.settings.set(MOD, 'faixasDaggerheart', {});
        limparCache();
        this.render();
    }

    async _onNaCena() {
        await colocarNaCena(this.lojaId);
    }

    _onAbrirLoja() {
        game.modules.get(MOD).api.abrirLoja(this.lojaId);
    }
}
