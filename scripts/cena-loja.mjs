import { MOD, aviso, personagemDoUsuario } from './util.mjs';
import { obterLoja, secaoVisivel } from './loja.mjs';
import { sistema } from './sistemas/index.mjs';
import { mostrarFicha, moverFicha, esconderFicha } from './ficha.mjs';

/*
 * Loja em cena.
 * O mestre desenha Regiões na cena e diz o que cada uma é (flags do módulo na Região):
 *   { lojaId, tipo: 'prateleira' | 'balcao', secaoId, icones: 'cena' | 'sim' | 'nao', tokenId }
 * A cena guarda o padrão dos ícones: flags.loja-premium = { icones: true, tamanho: 0.6 }.
 */

export const infoRegiao = (r) => r?.flags?.[MOD] ?? null;
export const infoCena = (cena) => ({ icones: true, tamanho: 0.6, ...(cena?.flags?.[MOD] ?? {}) });

/** Modo de exibição: escolha do jogador, senão a da loja, senão a do módulo. */
export function modoExibicao(loja) {
    const doJogador = game.settings.get(MOD, 'exibicaoJogador');
    if (doJogador && doJogador !== 'loja') return doJogador;
    const daLoja = loja?.cena?.exibicao;
    if (daLoja && daLoja !== 'modulo') return daLoja;
    return game.settings.get(MOD, 'exibicaoPadrao') || 'painel';
}

/* ------------------------------------------------------------------ */
/*  Entrar e sair das áreas                                            */
/* ------------------------------------------------------------------ */

const ABERTOS = new Map(); // lojaId -> { tokenId, regionId }

async function abrirPainel(lojaId, alvo, tokenDoc) {
    const { PainelLojaApp } = await import('./apps/painel-app.mjs');
    const loja = obterLoja(lojaId);
    if (!loja) return;
    const modo = modoExibicao(loja);
    const id = `loja-premium-painel-${lojaId}`;
    let app = foundry.applications.instances.get(id);
    if (app && app.modo !== modo) {
        await app.close();
        app = null;
    }
    if (!app) app = new PainelLojaApp(lojaId, { modo, alvo, tokenId: tokenDoc?.id });
    app.alvo = alvo;
    app.tokenId = tokenDoc?.id ?? null;
    if (tokenDoc?.actor) app.atorId = game.user.isGM || tokenDoc.actor.isOwner ? tokenDoc.actor.id : null;
    ABERTOS.set(lojaId, { tokenId: tokenDoc?.id, regionId: alvo.regionId });
    await app.render({ force: true });
    return app;
}

function fecharPainel(lojaId) {
    ABERTOS.delete(lojaId);
    foundry.applications.instances.get(`loja-premium-painel-${lojaId}`)?.close();
}

/** Confere em que áreas de loja o token está e abre/fecha o painel. */
export async function avaliarToken(tokenDoc) {
    if (!tokenDoc?.parent || tokenDoc.parent !== canvas.scene) return;
    const areas = [...(tokenDoc.regions ?? [])].filter((r) => infoRegiao(r)?.lojaId && infoRegiao(r)?.tipo);
    // Fecha painéis abertos por este token que ficaram para trás
    for (const [lojaId, a] of ABERTOS) {
        if (a.tokenId === tokenDoc.id && !areas.some((r) => infoRegiao(r).lojaId === lojaId)) fecharPainel(lojaId);
    }
    // O balcão tem prioridade sobre a prateleira
    const porLoja = new Map();
    for (const r of areas) {
        const i = infoRegiao(r);
        const atual = porLoja.get(i.lojaId);
        if (!atual || i.tipo === 'balcao') porLoja.set(i.lojaId, r);
    }
    for (const [lojaId, r] of porLoja) {
        const i = infoRegiao(r);
        if (!obterLoja(lojaId)) continue;
        // Prateleira de seção secreta: para quem não a conhece, ela não existe
        const secao = i.tipo === 'prateleira' ? obterLoja(lojaId).secoes.find((x) => x.id === i.secaoId) : null;
        if (secao && !game.user.isGM && !secaoVisivel(obterLoja(lojaId), secao, tokenDoc.actor, false)) {
            fecharPainel(lojaId);
            continue;
        }
        const a = ABERTOS.get(lojaId);
        if (a?.regionId === r.id && foundry.applications.instances.get(`loja-premium-painel-${lojaId}`)?.rendered) continue;
        await abrirPainel(lojaId, { tipo: i.tipo, secaoId: i.secaoId, regionId: r.id }, tokenDoc);
    }
}

function aoMoverToken(tokenDoc, _movimento, _op, usuario) {
    if (usuario?.id !== game.user.id) return;
    if (!tokenDoc.isOwner) return;
    const t = tokenDoc.object;
    const esperar = t?.movementAnimationPromise ?? Promise.resolve();
    Promise.resolve(esperar).then(() => avaliarToken(tokenDoc));
}

/** O painel flutuante acompanha o token e a câmera. */
function reposicionarPaineis() {
    for (const app of foundry.applications.instances.values()) {
        if (app.modo === 'flutuante' && app.rendered && app._posicionar) app._posicionar();
    }
}

/* ------------------------------------------------------------------ */
/*  Ícones dos itens desenhados sobre as prateleiras                   */
/* ------------------------------------------------------------------ */

let CAMADA = null;
let DICA = null;
const COR_RARIDADE = { comum: 0x9a8f80, incomum: 0x62c56d, raro: 0x5aa3ee, lendario: 0xf2a63a, magico: 0x9b6fd6 };

function dica() {
    if (!DICA) {
        DICA = document.createElement('div');
        DICA.id = 'lp-dica-cena';
        document.body.append(DICA);
    }
    return DICA;
}

function mostrarDica(html, x, y) {
    const d = dica();
    d.innerHTML = html;
    d.style.display = 'block';
    d.style.left = `${x + 14}px`;
    d.style.top = `${y + 14}px`;
}

function esconderDica() {
    if (DICA) DICA.style.display = 'none';
}

const esc = (t) => foundry.utils.escapeHTML?.(String(t ?? '')) ?? String(t ?? '');

/** Personagem de quem olha: o token controlado, senão o personagem do usuário. */
function atorDoCliente() {
    const tok = canvas.tokens?.controlled?.[0];
    if (tok?.actor && (tok.actor.isOwner || game.user.isGM) && sistema()?.tiposAtor.includes(tok.actor.type)) return tok.actor;
    return personagemDoUsuario();
}

function deveMostrarIcones(r) {
    const i = infoRegiao(r);
    if (i.icones === 'sim') return true;
    if (i.icones === 'nao') return false;
    return infoCena(canvas.scene).icones !== false;
}

async function textura(src) {
    const load = foundry.canvas?.loadTexture ?? globalThis.loadTexture;
    try {
        return await load(src);
    } catch {
        return null;
    }
}

export async function desenharIcones() {
    if (!canvas?.ready || !canvas.scene) return;
    if (!CAMADA || CAMADA.destroyed) {
        CAMADA = new PIXI.Container();
        CAMADA.name = 'loja-premium-icones';
        CAMADA.eventMode = 'passive';
        canvas.interface.addChild(CAMADA);
    }
    for (const c of CAMADA.removeChildren()) c.destroy({ children: true });
    const ator = atorDoCliente();
    const cena = infoCena(canvas.scene);
    const gs = canvas.scene.grid.size;
    for (const r of canvas.scene.regions) {
        const i = infoRegiao(r);
        if (i?.tipo !== 'prateleira' || !i.lojaId || !deveMostrarIcones(r)) continue;
        const loja = obterLoja(i.lojaId);
        const secao = loja?.secoes.find((s) => s.id === i.secaoId);
        if (!secao || !r.object) continue;
        if (!secaoVisivel(loja, secao, ator, game.user.isGM && !ator)) continue;
        const b = r.object.bounds;
        const tam = Math.max(16, Math.round(gs * Number(i.tamanho || cena.tamanho || 0.6)));
        const vao = Math.round(tam * 0.18);
        const cols = Math.max(1, Math.floor((b.width - vao) / (tam + vao)));
        const linhas = Math.max(1, Math.floor((b.height - vao) / (tam + vao)));
        const todos = secao.itens.filter((x) => !x.oculto);
        const cabem = cols * linhas;
        const sobra = todos.length > cabem ? todos.length - cabem + 1 : 0;
        const itens = sobra ? todos.slice(0, cabem - 1) : todos;
        const usadoL = Math.min(itens.length, cols) * (tam + vao) - vao;
        const usadoA = Math.ceil(itens.length / cols) * (tam + vao) - vao;
        const x0 = b.x + (b.width - usadoL) / 2;
        const y0 = b.y + (b.height - usadoA) / 2;
        for (const [n, it] of itens.entries()) {
            const x = x0 + (n % cols) * (tam + vao);
            const y = y0 + Math.floor(n / cols) * (tam + vao);
            const caixa = new PIXI.Container();
            caixa.position.set(x, y);
            const esgotado = it.estoque != null && it.estoque <= 0;
            const cor = COR_RARIDADE[it.raridade] ?? 0x9a8f80;
            const fundo = new PIXI.Graphics();
            fundo.beginFill(0x000000, 0.5).lineStyle(Math.max(2, tam / 22), cor, 1).drawRoundedRect(0, 0, tam, tam, tam / 8).endFill();
            caixa.addChild(fundo);
            const tex = await textura(it.img);
            if (tex) {
                const sp = new PIXI.Sprite(tex);
                const m = tam * 0.1;
                sp.width = tam - m * 2;
                sp.height = tam - m * 2;
                sp.position.set(m, m);
                caixa.addChild(sp);
            }
            if (esgotado) caixa.alpha = 0.35;
            caixa.eventMode = 'static';
            caixa.cursor = 'pointer';
            caixa.on('pointerover', (ev) => mostrarFicha(`${i.lojaId}|${secao.id}|${it.uid}`, ator, ev.clientX ?? ev.global.x, ev.clientY ?? ev.global.y));
            caixa.on('pointermove', (ev) => moverFicha(ev.clientX ?? ev.global.x, ev.clientY ?? ev.global.y));
            caixa.on('pointerout', esconderFicha);
            caixa.on('pointertap', (ev) => {
                ev.stopPropagation();
                clicarIcone(r, i.lojaId, secao.id, it);
            });
            CAMADA.addChild(caixa);
        }
        if (sobra) {
            // Selo "+N" no último lugar: há mais itens do que cabem na área
            const n = itens.length;
            const x = x0 + (n % cols) * (tam + vao);
            const y = y0 + Math.floor(n / cols) * (tam + vao);
            const selo = new PIXI.Container();
            selo.position.set(x, y);
            const g = new PIXI.Graphics();
            g.beginFill(0x000000, 0.6).lineStyle(2, 0xe0aa45, 1).drawRoundedRect(0, 0, tam, tam, tam / 8).endFill();
            const txt = new PIXI.Text(`+${sobra}`, { fontFamily: 'Signika', fontSize: Math.round(tam * 0.38), fill: 0xf1e4c8, fontWeight: 'bold' });
            txt.anchor.set(0.5);
            txt.position.set(tam / 2, tam / 2);
            selo.addChild(g, txt);
            selo.eventMode = 'static';
            selo.cursor = 'pointer';
            selo.on('pointerover', (ev) => mostrarDica(`<b>Mais ${sobra} itens</b>Chegue perto para ver todos.`, ev.clientX, ev.clientY));
            selo.on('pointerout', esconderDica);
            selo.on('pointertap', (ev) => { ev.stopPropagation(); clicarIcone(r, i.lojaId, secao.id, null); });
            CAMADA.addChild(selo);
        }
    }
}

/** Clique num ícone: com o token perto, põe no carrinho e abre a prateleira. */
async function clicarIcone(regiao, lojaId, secaoId, item) {
    const tok = canvas.tokens.controlled.find((t) => t.document.regions?.has(regiao)) ?? null;
    if (!tok && !game.user.isGM) return aviso('Chegue perto da prateleira para pegar o item.', 'info');
    const { carrinhoDe, definirCarrinho } = await import('./apps/loja-app.mjs');
    const esgotado = !item || (item.estoque != null && item.estoque <= 0);
    if (!esgotado) {
        const lista = carrinhoDe(lojaId).map((c) => ({ ...c }));
        const c = lista.find((x) => x.uid === item.uid);
        if (c) c.qtd++;
        else lista.push({ uid: item.uid, secaoId, qtd: 1 });
        definirCarrinho(lojaId, lista);
        aviso(`${item.nome} foi para o carrinho.`);
    }
    await abrirPainel(lojaId, { tipo: 'prateleira', secaoId, regionId: regiao.id }, tok?.document ?? null);
}

const redesenhar = foundry.utils.debounce(() => desenharIcones(), 150);

/* ------------------------------------------------------------------ */
/*  Ligação                                                            */
/* ------------------------------------------------------------------ */

export function ligarLojaEmCena() {
    Hooks.on('moveToken', aoMoverToken);
    Hooks.on('canvasPan', reposicionarPaineis);
    Hooks.on('refreshToken', (t) => {
        for (const app of foundry.applications.instances.values()) if (app.modo === 'flutuante' && app.tokenId === t.document.id && app.rendered) app._posicionar();
    });
    Hooks.on('canvasReady', () => {
        CAMADA = null;
        ABERTOS.clear();
        redesenhar();
    });
    Hooks.on('controlToken', redesenhar);
    for (const h of ['createRegion', 'updateRegion', 'deleteRegion', 'updateScene']) Hooks.on(h, redesenhar);
    if (canvas?.ready) redesenhar();
}

export { redesenhar as redesenharIcones };
