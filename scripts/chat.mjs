import { obterLoja, FALAS_PADRAO } from './loja.mjs';
import { MOD } from './util.mjs';
import { sistema } from './sistemas/index.mjs';
import { variaveisTema, estiloInline } from './temas.mjs';

/** Sorteia uma fala ativa do tipo pedido. */
export function falaDoLojista(loja, tipo) {
    const propria = loja.lojista?.falas?.[tipo];
    const lista = propria ? propria.filter((f) => f.ativa && f.texto?.trim()).map((f) => f.texto) : FALAS_PADRAO[tipo] ?? [];
    if (!lista.length) return '';
    return lista[Math.floor(Math.random() * lista.length)];
}

/** Token do lojista na cena atual: o escolhido no balcão, senão o token da loja. */
export function tokenDoLojista(loja) {
    const cena = canvas?.scene;
    if (!cena) return null;
    for (const r of cena.regions) {
        const i = r.flags?.[MOD];
        if (i?.lojaId === loja.id && i.tipo === 'balcao' && i.tokenId) {
            const t = cena.tokens.get(i.tokenId);
            if (t) return t;
        }
    }
    return cena.tokens.find((t) => t.actor?.flags?.[MOD]?.lojaId === loja.id) ?? null;
}

/** Balão de fala sobre o token do lojista (para todos, se quem chama é o mestre). */
export function balaoDoLojista(loja, texto, paraTodos = true) {
    const t = tokenDoLojista(loja);
    if (!t?.object || !texto) return;
    const bolhas = canvas.hud?.bubbles;
    if (!bolhas) return;
    return paraTodos ? bolhas.broadcast(t, texto) : bolhas.say(t.object, texto);
}

const esc = (t) => foundry.utils.escapeHTML?.(String(t ?? '')) ?? String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/**
 * Cartão no chat em nome do lojista, com o visual da loja.
 * @param {object} opts { tipo, titulo, linhas:[{img,nome,valor}], total, rodape, sussurro:[userIds] }
 */
export async function cartaoLojista(lojaOuId, { tipo = 'compra', titulo = '', linhas = [], total = null, rodape = '', sussurro = null, fala = null } = {}) {
    const loja = typeof lojaOuId === 'string' ? obterLoja(lojaOuId) : lojaOuId;
    if (!loja) return;
    const s = sistema();
    const vars = variaveisTema(loja, s.estilo);
    const texto = fala ?? falaDoLojista(loja, tipo);
    const itens = linhas.map((l) => `<li>${l.img ? `<img src="${esc(l.img)}" alt="">` : ''}<span>${esc(l.nome)}</span><b>${esc(l.valor ?? '')}</b></li>`).join('');
    const content = `
<div class="lp-chat lp-estilo-${s.estilo} ${vars.classes ?? ''}" style="${estiloInline(vars)}">
  <header>${loja.lojista.retrato ? `<img class="lp-chat-retrato" src="${esc(loja.lojista.retrato)}" alt="">` : ''}<div><strong>${esc(loja.lojista.nome)}</strong><small>${esc(loja.nome)}</small></div></header>
  ${texto ? `<p class="lp-chat-fala">“${esc(texto)}”</p>` : ''}
  ${titulo ? `<h4>${esc(titulo)}</h4>` : ''}
  ${itens ? `<ul>${itens}</ul>` : ''}
  ${total != null ? `<div class="lp-chat-total"><span>Total</span><b>${esc(total)}</b></div>` : ''}
  ${rodape ? `<footer>${esc(rodape)}</footer>` : ''}
</div>`;
    const data = {
        content,
        speaker: { alias: loja.lojista.nome || loja.nome },
        flags: { 'loja-premium': { lojaId: loja.id, tipo } }
    };
    if (sussurro) data.whisper = sussurro;
    if (texto && !sussurro) balaoDoLojista(loja, texto);
    return ChatMessage.create(data);
}
