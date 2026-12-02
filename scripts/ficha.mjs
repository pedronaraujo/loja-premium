import { personagemDoUsuario, personagensJogadores } from './util.mjs';
import { obterLoja, precoFinal } from './loja.mjs';
import { sistema } from './sistemas/index.mjs';
import { variaveisTema, estiloInline } from './temas.mjs';

/*
 * Ficha do item ao passar o mouse, igual em todas as formas de ver a loja
 * (janela, painel da cena, estante, ícones na cena).
 * Qualquer elemento com data-lp-ficha="lojaId|secaoId|uid" mostra a ficha.
 * Mostra o preço (com o porquê), o que o item faz (atributos, habilidades, descrição)
 * e quanto dinheiro o personagem e o grupo têm.
 */

const RARIDADE = { comum: 'Comum', incomum: 'Incomum', raro: 'Raro', lendario: 'Lendário', magico: 'Item mágico' };
const DOCS = new Map();
let CAIXA = null;
let TIMER = null;
let ATUAL = null;

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

async function documento(uuid) {
    if (!DOCS.has(uuid)) DOCS.set(uuid, fromUuid(uuid).catch(() => null));
    return DOCS.get(uuid);
}

function caixa() {
    if (!CAIXA) {
        CAIXA = document.createElement('div');
        CAIXA.id = 'lp-ficha';
        CAIXA.setAttribute('role', 'tooltip');
        document.body.append(CAIXA);
    }
    return CAIXA;
}

/** Dinheiro do grupo: o fundo do ator de grupo (se houver) e a soma dos personagens dos jogadores. */
function dinheiroDoGrupo(s) {
    const linhas = [];
    const fundo = game.actors.find((a) => a.type === 'party');
    if (fundo) linhas.push([`Fundo de ${fundo.name}`, s.saldo(fundo)]);
    const pcs = personagensJogadores();
    if (pcs.length) linhas.push([`Grupo (${pcs.length} ${pcs.length === 1 ? 'personagem' : 'personagens'})`, pcs.reduce((t, a) => t + s.saldo(a), 0)]);
    return linhas;
}

/** HTML da ficha. */
export async function fichaHTML(lojaId, secaoId, uid, ator) {
    const loja = obterLoja(lojaId);
    const s = sistema();
    const secao = loja?.secoes.find((x) => x.id === secaoId);
    const it = secao?.itens.find((i) => i.uid === uid);
    if (!it || !s) return '';
    const doc = await documento(it.uuid);
    const det = doc && s.ficha ? s.ficha(doc) : { atributos: [], habilidades: [], descricao: '' };
    const { preco, partes } = precoFinal(loja, it, ator);
    const vars = variaveisTema(loja, s.estilo);

    const chips = [RARIDADE[it.raridade], it.patamar ? `Patamar ${it.patamar}` : null, s.categorias?.find((c) => c.id === it.categoria)?.nome].filter(Boolean);
    const atributos = det.atributos.filter(([, v]) => v != null && v !== '');
    const precoTxt = preco == null ? 'Sem preço' : s.formatarPreco(preco);
    const mudou = preco != null && it.preco != null && preco !== it.preco;
    const porque = partes.length ? partes.map((p) => `${esc(p.nome)} ${p.pct > 0 ? '+' : ''}${p.pct}%`).join(' · ') : '';
    const estoque = it.estoque == null ? '' : it.estoque <= 0 ? 'Esgotado' : `Estoque: ${it.estoque}`;

    const saldo = ator ? s.saldo(ator) : null;
    const falta = saldo != null && preco != null && preco > saldo ? preco - saldo : 0;
    const dinheiro = [
        ator ? `<div class="lp-f-din ${falta ? 'lp-f-falta' : ''}"><span>${esc(ator.name)}</span><b>${esc(s.formatarPreco(saldo))}</b></div>` : '',
        ...dinheiroDoGrupo(s).map(([n, v]) => `<div class="lp-f-din"><span>${esc(n)}</span><b>${esc(s.formatarPreco(v))}</b></div>`),
        falta ? `<div class="lp-f-aviso">Faltam ${esc(s.formatarPreco(falta))} para ${esc(ator.name)} comprar sozinho.</div>` : ''
    ].join('');

    return `
<div class="lp-ficha lp-estilo-${s.estilo} ${vars.classes ?? ''} lp-rar-${esc(it.raridade ?? 'comum')}" style="${estiloInline(vars)}">
  <header><img src="${esc(it.img)}" alt=""><div><b>${esc(it.nome)}</b>${chips.length ? `<small>${chips.map(esc).join(' · ')}</small>` : ''}</div></header>
  ${atributos.length ? `<dl>${atributos.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
  ${det.habilidades.map((h) => `<div class="lp-f-hab"><b>${esc(h.nome)}</b>${h.texto ? ` ${esc(h.texto)}` : ''}</div>`).join('')}
  ${det.descricao ? `<p class="lp-f-desc">${esc(det.descricao)}</p>` : ''}
  <div class="lp-f-preco">${mudou ? `<s>${esc(s.formatarPreco(it.preco))}</s>` : ''}<b>${esc(precoTxt)}</b>${estoque ? `<small>${esc(estoque)}</small>` : ''}</div>
  ${porque ? `<div class="lp-f-porque">${porque}</div>` : ''}
  ${dinheiro ? `<div class="lp-f-dinheiro">${dinheiro}</div>` : ''}
</div>`;
}

function posicionar(x, y) {
    const c = caixa();
    const w = c.offsetWidth;
    const h = c.offsetHeight;
    let left = x + 18;
    let top = y + 14;
    if (left + w > window.innerWidth - 8) left = Math.max(8, x - w - 18);
    if (top + h > window.innerHeight - 8) top = Math.max(8, window.innerHeight - h - 8);
    c.style.left = `${left}px`;
    c.style.top = `${top}px`;
}

/** Mostra a ficha perto do ponto (x, y) da tela. */
export async function mostrarFicha(chave, ator, x, y) {
    ATUAL = chave;
    const [lojaId, secaoId, uid] = chave.split('|');
    const html = await fichaHTML(lojaId, secaoId, uid, ator);
    if (ATUAL !== chave || !html) return;
    const c = caixa();
    c.innerHTML = html;
    c.style.display = 'block';
    posicionar(x, y);
}

export function moverFicha(x, y) {
    if (CAIXA?.style.display === 'block') posicionar(x, y);
}

export function esconderFicha() {
    clearTimeout(TIMER);
    ATUAL = null;
    if (CAIXA) CAIXA.style.display = 'none';
}

/** Personagem de quem olha uma janela da loja: o escolhido em "Ver como", senão o do usuário. */
function atorDaJanela(el) {
    const app = foundry.applications.instances.get(el.closest('.application')?.id);
    return app && 'ator' in app ? app.ator : personagemDoUsuario();
}

/** Liga a ficha em toda a página, uma vez. */
export function ligarFicha() {
    const evitar = 'input, select, textarea, button:not(.lp-com-ficha)';
    document.addEventListener('pointerover', (ev) => {
        const alvo = ev.target.closest?.('[data-lp-ficha]');
        if (!alvo || ev.target.closest(evitar)) {
            if (ATUAL && (!alvo || ev.target.closest(evitar))) esconderFicha();
            return;
        }
        const chave = alvo.dataset.lpFicha;
        if (chave === ATUAL) return;
        clearTimeout(TIMER);
        ATUAL = chave;
        const { clientX: x, clientY: y } = ev;
        TIMER = setTimeout(() => mostrarFicha(chave, atorDaJanela(alvo), x, y), 250);
    });
    document.addEventListener('pointermove', (ev) => {
        if (ATUAL && ev.target.closest?.('[data-lp-ficha]')) moverFicha(ev.clientX, ev.clientY);
    });
    document.addEventListener('pointerout', (ev) => {
        const de = ev.target.closest?.('[data-lp-ficha]');
        const para = ev.relatedTarget?.closest?.('[data-lp-ficha]');
        if (de && de !== para) esconderFicha();
    });
    // Rolar a janela ou clicar esconde a ficha
    document.addEventListener('pointerdown', esconderFicha, true);
    document.addEventListener('wheel', esconderFicha, { capture: true, passive: true });
    // Itens trocados de documento: esquece o cache
    Hooks.on('updateItem', (item) => DOCS.delete(item.uuid));
}

