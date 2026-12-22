import { MOD, path, aviso, novoId, debounce } from './util.mjs';
import { sistema } from './sistemas/index.mjs';
import { iniciarSocket, aoAviso } from './socket.mjs';
import { todasLojas, obterLoja, alterarLoja, salvarLoja, novaLoja, propagarGrupo, grupos } from './loja.mjs';
import { ligarCliqueNoToken, colocarNaCena } from './cena.mjs';
import { ligarLojaEmCena, redesenharIcones } from './cena-loja.mjs';
import { ligarFicha } from './ficha.mjs';
import { LojaApp } from './apps/loja-app.mjs';
import { EstanteApp } from './apps/estante-app.mjs';
import { GerenciarApp } from './apps/gerenciar-app.mjs';
import { LojasApp } from './apps/lojas-app.mjs';
import { CatalogoApp } from './apps/catalogo-app.mjs';
import { NovaLojaApp } from './apps/nova-loja-app.mjs';
import { LivroApp, LivretoApp } from './apps/livro-app.mjs';
import { sortearSecao } from './catalogo.mjs';
import './acoes.mjs';

const instancia = (id) => foundry.applications.instances.get(id);

function abrirLoja(lojaId) {
    if (!obterLoja(lojaId)) return aviso('Loja não encontrada.', 'warn');
    const app = instancia(`loja-premium-${lojaId}`) ?? new LojaApp(lojaId);
    app.render({ force: true });
    return app;
}

/** Estante: janela com a imagem da estante e os itens nas prateleiras. */
function abrirEstante(lojaId) {
    if (!obterLoja(lojaId)) return aviso('Loja não encontrada.', 'warn');
    const app = instancia(`loja-premium-estante-${lojaId}`) ?? new EstanteApp(lojaId);
    app.render({ force: true });
    return app;
}

function gerenciar(lojaId) {
    if (!game.user.isGM) return;
    const app = instancia(`loja-premium-gerenciar-${lojaId}`) ?? new GerenciarApp(lojaId);
    app.render({ force: true });
    return app;
}

/** Catálogo dos compêndios, para pôr itens na loja. */
function catalogo(lojaId, secaoId = null) {
    if (!game.user.isGM || !obterLoja(lojaId)) return;
    const app = instancia(`loja-premium-catalogo-${lojaId}`) ?? new CatalogoApp(lojaId);
    if (secaoId) app.secaoId = secaoId;
    app.render({ force: true });
    return app;
}

/** Assistente de nova loja, com modelos prontos. */
function novaLojaAssistente() {
    if (!game.user.isGM || !sistema()) return;
    const app = instancia('loja-premium-nova') ?? new NovaLojaApp();
    app.render({ force: true });
    return app;
}

function livro(lojaId) {
    if (!game.user.isGM) return;
    const app = instancia(`loja-premium-livro-${lojaId}`) ?? new LivroApp(lojaId);
    app.render({ force: true });
}

function lojas() {
    const app = instancia('loja-premium-lojas') ?? new LojasApp();
    app.render({ force: true });
}

/** Re-renderiza as janelas abertas do módulo quando as lojas mudam. */
const atualizarJanelas = debounce(() => {
    redesenharIcones?.();
    for (const app of foundry.applications.instances.values()) {
        if (app.element && app.options.classes?.includes('loja-premium')) app.render();
    }
}, 80);

/* ------------------------------------------------------------------ */
/*  API de eventos (para o futuro módulo de eventos)                   */
/* ------------------------------------------------------------------ */

function lojasDoAlvo(alvo) {
    const todas = Object.values(todasLojas());
    if (alvo === 'todas') return todas;
    if (alvo?.grupo) return todas.filter((l) => l.grupos?.includes(alvo.grupo));
    return todas.filter((l) => l.id === alvo);
}

const eventos = {
    /** Eventos de uma loja. */
    listar: (lojaId) => obterLoja(lojaId)?.eventos ?? [],
    /** Adiciona um evento a uma loja, a um grupo ({grupo: id}) ou a 'todas'. Devolve o id. */
    async adicionar(alvo, { nome, pct = 0, categorias = [], ativo = true, concluido = false, espalhar = false, chave = null }) {
        const id = novoId();
        for (const l of lojasDoAlvo(alvo)) await alterarLoja(l.id, (x) => { x.eventos.push({ id, nome, pct, categorias, ativo, concluido, espalhar, chave }); });
        return id;
    },
    async ativar(alvo, idOuChave, ativo = true) {
        for (const l of lojasDoAlvo(alvo)) await alterarLoja(l.id, (x) => { for (const e of x.eventos) if (e.id === idOuChave || e.chave === idOuChave) e.ativo = ativo; });
    },
    /** Marca como concluído pelos jogadores: se espalha pelo grupo e pode abrir seções secretas. */
    async concluir(lojaId, idOuChave) {
        let ev;
        await alterarLoja(lojaId, (x) => { ev = x.eventos.find((e) => e.id === idOuChave || e.chave === idOuChave); if (ev) ev.concluido = true; });
        if (ev) await propagarGrupo(obterLoja(lojaId), { evento: ev });
    },
    async remover(alvo, idOuChave) {
        for (const l of lojasDoAlvo(alvo)) await alterarLoja(l.id, (x) => { x.eventos = x.eventos.filter((e) => e.id !== idOuChave && e.chave !== idOuChave); });
    }
};

/* ------------------------------------------------------------------ */
/*  Inicialização                                                      */
/* ------------------------------------------------------------------ */

function registrarConfiguracoes() {
    const reg = (chave, dados) => { if (!game.settings.settings.has(`${MOD}.${chave}`)) game.settings.register(MOD, chave, dados); };
    reg('lojas', { scope: 'world', config: false, type: Object, default: {}, onChange: () => atualizarJanelas() });
    reg('grupos', { scope: 'world', config: false, type: Array, default: [], onChange: () => atualizarJanelas() });
    reg('temasProprios', { scope: 'world', config: false, type: Object, default: {}, onChange: () => atualizarJanelas() });
    reg('faixasDaggerheart', { scope: 'world', config: false, type: Object, default: {} });
    const MODOS = { painel: 'Painel na lateral da tela', flutuante: 'Caixa flutuando perto do token', janela: 'Janela pequena' };
    reg('exibicaoPadrao', {
        name: 'Loja em cena: como mostrar os itens (padrão do mundo)',
        hint: 'Quando um token chega numa prateleira ou no balcão. Cada loja pode ter o seu padrão, e cada jogador pode escolher o dele.',
        scope: 'world', config: true, type: String, choices: MODOS, default: 'painel'
    });
    reg('preferencias', { scope: 'client', config: false, type: Object, default: {} });
    reg('exibicaoJogador', {
        name: 'Loja em cena: como eu quero ver os itens',
        hint: 'Só para você. "Como a loja preferir" segue o padrão da loja e do mundo.',
        scope: 'client', config: true, type: String, choices: { loja: 'Como a loja preferir', ...MODOS }, default: 'loja'
    });
}

function montarApi() {
    game.modules.get(MOD).api = {
        abrirLoja, abrirEstante, gerenciar, catalogo, novaLojaAssistente, livro, lojas, colocarNaCena, eventos,
        listarLojas: () => Object.values(todasLojas()),
        obterLoja, alterarLoja, novaLoja, salvarLoja, sortearSecao, grupos,
        livreto: (lojaId) => new LivretoApp(lojaId).render({ force: true })
    };
}

/** Botão "Lojas" no topo da aba de Atores. */
function botaoLojas(app, html) {
    const el = html instanceof HTMLElement ? html : html[0];
    if (!el || el.querySelector('.lp-botao-lojas') || !sistema()) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lp-botao-lojas';
    b.innerHTML = '<i class="fa-solid fa-store"></i> Lojas';
    b.addEventListener('click', () => lojas());
    const alvo = el.querySelector('.header-actions') ?? el.querySelector('header') ?? el;
    alvo.append(b);
}

function aoIniciar() {
    registrarConfiguracoes();
}

async function aoFicarPronto() {
    montarApi();
    if (!sistema()) return;
    iniciarSocket();
    ligarCliqueNoToken();
    ligarLojaEmCena();
    if (!globalThis._lojaPremiumFicha) {
        globalThis._lojaPremiumFicha = true;
        ligarFicha();
    }
    await sistema().preparar();
    aoAviso('livreto', ({ lojaId }) => new LivretoApp(lojaId).render({ force: true }));
    globalThis.LojaPremium = game.modules.get(MOD).api;
}

Hooks.once('init', aoIniciar);
Hooks.once('ready', aoFicarPronto);
Hooks.on('renderActorDirectory', botaoLojas);

/** Atalho "Lojas" na barra de ferramentas da esquerda (controles de token), para mestre e jogadores. */
Hooks.on('getSceneControlButtons', (controles) => {
    if (!sistema()) return;
    const tokens = controles.tokens ?? controles.token;
    if (!tokens?.tools) return;
    tokens.tools.lojaPremium = {
        name: 'lojaPremium',
        title: 'Lojas',
        icon: 'fa-solid fa-store',
        order: Object.keys(tokens.tools).length + 1,
        button: true,
        visible: true,
        onChange: () => lojas()
    };
});

/**
 * Teste sem instalar: carrega esta versão por cima da página atual.
 * import(`${base}scripts/main.mjs`).then(m => m.devBoot(base))
 */
export async function devBoot(base) {
    globalThis.LOJA_PREMIUM_BASE = base;
    const manifesto = await fetch(`${base}module.json`).then((r) => r.json());
    if (!document.querySelector('link[data-loja-premium]')) {
        // Desliga o CSS da versão instalada e usa só o desta
        for (const l of document.querySelectorAll('link[rel=stylesheet][href*="modules/loja-premium/"]')) l.disabled = true;
        for (const c of manifesto.styles) {
            const l = document.createElement('link');
            l.rel = 'stylesheet';
            l.href = `${base}${c}`;
            l.dataset.lojaPremium = '1';
            document.head.append(l);
        }
    }
    registrarConfiguracoes();
    // Os templates desta versão entram no cache do Handlebars com o caminho normal do módulo
    for (const t of ['loja-dh', 'loja-eem', 'gerenciar', 'lojas', 'livro', 'livreto', 'painel', 'estante', 'catalogo', 'nova-loja', 'teste', 'partes/mestre', 'partes/filtros', 'partes/detalhe', 'partes/fachada-vazia']) {
        const texto = await fetch(`${base}templates/${t}.hbs`).then((r) => r.text());
        Handlebars.registerPartial(`modules/${MOD}/templates/${t}.hbs`, Handlebars.compile(texto));
    }
    if (!game.modules.get(MOD)) {
        game.modules.set(MOD, { id: MOD, active: true, api: null });
    }
    await aoFicarPronto();
    ui.actors?.render();
    return 'Loja Premium carregada (teste)';
}
