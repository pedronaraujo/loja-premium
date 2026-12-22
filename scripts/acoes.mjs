import { MOD, novoId, limitar, esc, comSinal } from './util.mjs';
import { sistema } from './sistemas/index.mjs';
import { aoPedido, aoAviso, avisar, pedir } from './socket.mjs';
import { obterLoja, salvarLoja, precoFinal, regraPovo, lojaFechadaPara, secaoVisivel, variarHumor, propagarGrupo, registrar, humorRotulo, fatorHumor, humorDaCompra, podeDesfazer, manterDesfazer } from './loja.mjs';
import { cartaoLojista, falaDoLojista } from './chat.mjs';
import { dialogo } from './dialogo.mjs';
import { pedirTeste } from './teste.mjs';


/* ------------------------------------------------------------------ */
/*  Utilidades do lado do mestre                                       */
/* ------------------------------------------------------------------ */

function acharItem(loja, secaoId, uid) {
    const secao = loja.secoes.find((s) => s.id === secaoId);
    const item = secao?.itens.find((i) => i.uid === uid);
    return { secao, item };
}

function donosDe(actor) {
    return game.users.filter((u) => !u.isGM && u.active && actor.testUserPermission(u, 'OWNER')).map((u) => u.id);
}

/** Entrega um item na ficha (soma quantidade quando o item empilha). */
export async function entregarItem(actor, uuid, qtd = 1) {
    const doc = await fromUuid(uuid);
    if (!doc) throw new Error('Item não encontrado no compêndio.');
    const data = doc.toObject();
    delete data._id;
    foundry.utils.setProperty(data, '_stats.compendiumSource', doc.uuid.startsWith('Compendium') ? doc.uuid : data._stats?.compendiumSource ?? null);
    if ('quantity' in (data.system ?? {})) {
        const ja = actor.items.find((i) => i.name === data.name && i.type === data.type && 'quantity' in i.system && !i.system.equipped);
        if (ja && ['consumable', 'loot'].includes(data.type)) return ja.update({ 'system.quantity': (ja.system.quantity ?? 1) + qtd });
        data.system.quantity = qtd;
        return actor.createEmbeddedDocuments('Item', [data]);
    }
    return actor.createEmbeddedDocuments('Item', Array.from({ length: qtd }, () => foundry.utils.deepClone(data)));
}

async function cobrar(actor, valor) {
    const s = sistema();
    const saldo = s.saldo(actor);
    if (saldo < valor) throw new Error(`${actor.name} não tem dinheiro suficiente (${s.formatarPreco(saldo)}).`);
    await actor.update(s.atualizacaoDelta ? s.atualizacaoDelta(actor, -valor) : s.atualizacaoSaldo(saldo - valor));
}

async function pagarAo(actor, valor) {
    const s = sistema();
    await actor.update(s.atualizacaoDelta ? s.atualizacaoDelta(actor, valor) : s.atualizacaoSaldo(s.saldo(actor) + valor));
}

function checarAcesso(loja, actor, secao) {
    if (lojaFechadaPara(loja, actor)) throw new Error(falaDoLojista(loja, 'fechada') || 'A loja está fechada.');
    if (secao && !secaoVisivel(loja, secao, actor, false)) throw new Error('Essa seção não está disponível.');
    if (regraPovo(loja, actor)?.acao === 'recusar') throw new Error(falaDoLojista(loja, 'recusa') || 'O lojista se recusa a vender para você.');
}

/* ------------------------------------------------------------------ */
/*  Compra individual (ou com o fundo do grupo no Daggerheart)         */
/* ------------------------------------------------------------------ */

aoPedido('comprar', async ({ lojaId, actorId, itens, pagador }) => {
    const loja = obterLoja(lojaId);
    const actor = game.actors.get(actorId);
    if (!loja || !actor) throw new Error('Loja ou personagem não encontrado.');
    const quemPaga = pagador ? game.actors.get(pagador) : actor;
    const s = sistema();
    const linhas = [];
    let total = 0;
    for (const { secaoId, uid, qtd } of itens) {
        const { secao, item } = acharItem(loja, secaoId, uid);
        if (!item) throw new Error('Um dos itens não está mais na prateleira.');
        checarAcesso(loja, actor, secao);
        if (item.preco == null) throw new Error(`${item.nome} ainda não tem preço.`);
        if (item.estoque != null && item.estoque < qtd) throw new Error(`Só restam ${item.estoque} de ${item.nome}.`);
        const { preco } = precoFinal(loja, item, actor);
        total += preco * qtd;
        linhas.push({ item, qtd, preco });
    }
    await cobrar(quemPaga, total);
    for (const { item, qtd } of linhas) {
        await entregarItem(actor, item.uuid, qtd);
        if (item.estoque != null) item.estoque -= qtd;
    }
    if (loja.caixa?.limitado) loja.caixa.valor += total;
    const ganho = humorDaCompra(loja, total);
    if (ganho) variarHumor(loja, ganho);
    registrar(loja, { tipo: 'compra', quem: actor.name, texto: linhas.map((l) => `${l.qtd}× ${l.item.nome}`).join(', '), valor: total });
    await salvarLoja(loja);
    if (ganho) await propagarGrupo(loja, { humor: ganho });
    await cartaoLojista(loja, {
        tipo: 'compra', titulo: `${actor.name} comprou`,
        linhas: linhas.map((l) => ({ img: l.item.img, nome: `${l.qtd > 1 ? `${l.qtd}× ` : ''}${l.item.nome}`, valor: s.formatarPreco(l.preco * l.qtd) })),
        total: s.formatarPreco(total), rodape: quemPaga !== actor ? `Pago com o fundo de ${quemPaga.name}` : ''
    });
    return { total };
});

/* ------------------------------------------------------------------ */
/*  Venda: o mestre aprova, recusa ou faz contraproposta               */
/* ------------------------------------------------------------------ */

const PROPOSTAS = new Map();

/** Valor de referência de um item da ficha (para calcular a oferta). */
export function valorReferencia(item) {
    const s = sistema();
    const e = { _id: item.id, uuid: item._stats?.compendiumSource ?? item.uuid, name: item.name, img: item.img, type: item.type, system: item.system };
    const info = s.classificar(e, '');
    if (s.estilo === 'eem') return { info, valor: info.custo ?? null };
    if (!info.faixa) return { info, valor: null };
    return { info, valor: Math.round((info.faixa[0] + info.faixa[1]) / 2) };
}

aoPedido('vender', async ({ lojaId, actorId, itemId, qtd = 1 }, usuario) => {
    const loja = obterLoja(lojaId);
    const actor = game.actors.get(actorId);
    const item = actor?.items.get(itemId);
    if (!loja || !item) throw new Error('Item não encontrado.');
    if (lojaFechadaPara(loja, actor)) throw new Error('A loja está fechada.');
    if (!loja.venda?.ativa) throw new Error('Este lojista não compra itens.');
    const s = sistema();
    const { info, valor } = valorReferencia(item);
    if (loja.venda.categorias?.length && !loja.venda.categorias.includes(info.categoria)) throw new Error(`${loja.lojista.nome} não compra esse tipo de item.`);
    const oferta = valor == null ? 0 : Math.max(1, Math.round(valor * (loja.venda.percentual / 100) * qtd));
    const content = `<div class="lp-dialogo">
        ${frente(item.img, `<b>${esc(actor.name)}</b> quer vender <b>${qtd > 1 ? `${qtd}× ` : ''}${esc(item.name)}</b>.`, `Vale ${valor == null ? 'um preço a combinar' : esc(s.formatarPreco(valor * qtd))}. A loja paga ${loja.venda.percentual}%.${loja.caixa?.limitado ? ` Em caixa: ${esc(s.formatarPreco(loja.caixa.valor))}.` : ''}`)}
        <label class="lp-campo">Valor oferecido (em ${s.unidade}) <input type="number" name="valor" min="0" value="${oferta}"></label>
      </div>`;
    const r = await dialogo(loja, {
        window: { title: `Venda em ${loja.nome}` },
        content,
        buttons: [
            { action: 'aceitar', label: 'Aceitar', icon: 'fa-solid fa-check', default: true, callback: (_e, b) => ({ acao: 'aceitar', valor: Number(b.form.elements.valor.value) }) },
            { action: 'proposta', label: 'Fazer contraproposta', icon: 'fa-solid fa-scale-balanced', callback: (_e, b) => ({ acao: 'proposta', valor: Number(b.form.elements.valor.value) }) },
            { action: 'recusar', label: 'Recusar', icon: 'fa-solid fa-xmark', callback: () => ({ acao: 'recusar' }) }
        ]
    });
    if (!r || r.acao === 'recusar') return { status: 'recusada', fala: falaDoLojista(loja, 'recusa') };
    if (r.acao === 'proposta') {
        const token = novoId();
        PROPOSTAS.set(token, { lojaId, actorId, itemId, qtd, valor: r.valor, user: usuario?.id });
        return { status: 'proposta', token, valor: r.valor, texto: s.formatarPreco(r.valor) };
    }
    return concluirVenda({ lojaId, actorId, itemId, qtd, valor: r.valor });
});

aoPedido('responderProposta', async ({ token, aceita }) => {
    const p = PROPOSTAS.get(token);
    if (!p) throw new Error('A proposta expirou.');
    PROPOSTAS.delete(token);
    if (!aceita) return { status: 'recusada' };
    return concluirVenda(p);
});

async function concluirVenda({ lojaId, actorId, itemId, qtd, valor }) {
    const loja = obterLoja(lojaId);
    const actor = game.actors.get(actorId);
    const item = actor?.items.get(itemId);
    if (!item) throw new Error('O item não está mais na ficha.');
    const s = sistema();
    if (loja.caixa?.limitado) {
        if (loja.caixa.valor < valor) throw new Error(`${loja.lojista.nome} não tem dinheiro em caixa para isso (${s.formatarPreco(loja.caixa.valor)}).`);
        loja.caixa.valor -= valor;
    }
    const q = item.system?.quantity;
    if (q != null && q > qtd) await item.update({ 'system.quantity': q - qtd });
    else await item.delete();
    await pagarAo(actor, valor);
    registrar(loja, { tipo: 'venda', quem: actor.name, texto: `${qtd > 1 ? `${qtd}× ` : ''}${item.name}`, valor });
    await salvarLoja(loja);
    await cartaoLojista(loja, { tipo: 'venda', titulo: `${actor.name} vendeu`, linhas: [{ img: item.img, nome: item.name, valor: s.formatarPreco(valor) }] });
    return { status: 'vendida', valor };
}

/* ------------------------------------------------------------------ */
/*  Pechincha e roubo: o mestre configura o teste e as consequências   */
/* ------------------------------------------------------------------ */

const frente = (img, titulo, texto = '') => `<div class="lp-frente"><img src="${esc(img)}" alt=""><div><p>${titulo}</p>${texto ? `<p class="lp-dica">${texto}</p>` : ''}</div></div>`;

/** Campos do teste, com atalhos de dificuldade e a chance de sucesso calculada na hora. */
function camposDoTeste(s, dc, actor, sugerido) {
    const escolha = `<label class="lp-campo">Teste sugerido (o jogador rola e pode trocar) <select name="traco">${s.testes(actor).map((t) => `<option value="${t.id}" ${t.id === sugerido ? 'selected' : ''}>${t.nome} ${comSinal(t.valor)}</option>`).join('')}</select></label>`;
    const atalhos = s.estilo === 'eem' ? [['Fácil', 6], ['Média', 9], ['Difícil', 12]] : [['Fácil', 10], ['Média', 15], ['Difícil', 20]];
    return `<fieldset><legend>Teste</legend>
      <div class="lp-teste-campos">${escolha}<label class="lp-campo">Dificuldade <input type="number" name="dc" value="${dc}"></label><label class="lp-campo">Bônus <input type="number" name="mod" value="0"></label><label class="lp-campo">Rolagem <select name="vantagem"><option value="0">Normal</option><option value="1">Com vantagem</option><option value="-1">Com desvantagem</option></select></label></div>
      <div class="lp-atalhos">${atalhos.map(([n, v]) => `<button type="button" class="lp-b" data-dc="${v}">${n} ${v}</button>`).join('')}<span data-chance></span></div>
      <label class="lp-check"><input type="checkbox" name="mostrar" checked> O jogador vê a dificuldade</label>
    </fieldset>`;
}

/** Liga os atalhos e a chance do teste sugerido. */
function ligarTeste(f, s, actor) {
    const valorDe = () => s.testes(actor).find((t) => t.id === f.querySelector('[name=traco]').value)?.valor ?? 0;
    const saida = f.querySelector('[data-chance]');
    const upd = () => {
        const n = (k) => Number(f.querySelector(`[name="${k}"]`)?.value) || 0;
        const c = s.chance({ valor: valorDe(), dificuldade: n('dc'), modificador: n('mod'), vantagem: n('vantagem') });
        saida.innerHTML = `Chance: <b>${Math.round(c * 100)}%</b>`;
    };
    for (const b of f.querySelectorAll('[data-dc]')) b.addEventListener('click', () => { f.querySelector('[name=dc]').value = b.dataset.dc; upd(); });
    f.addEventListener('input', upd);
    f.addEventListener('change', upd);
    upd();
}

const formDe = (d) => d.element.querySelector('form') ?? d.element;

const opcoesDoTeste = (r, titulo) => ({ titulo, traco: r.traco, dificuldade: Number(r.dc), mostrar: r.mostrar === 'on', modificador: Number(r.mod) || 0, vantagem: Number(r.vantagem) || 0 });
const passou = (teste, r) => teste.critico || teste.total >= Number(r.dc);

aoPedido('pechinchar', async ({ lojaId, actorId }, usuario) => {
    const loja = obterLoja(lojaId);
    const actor = game.actors.get(actorId);
    if (!loja || !actor) throw new Error('Loja ou personagem não encontrado.');
    checarAcesso(loja, actor);
    const s = sistema();
    const dc = s.estilo === 'eem' ? 9 : 12;
    const content = `<div class="lp-dialogo lp-pechincha">
      ${frente(actor.img, `<b>${esc(actor.name)}</b> quer pechinchar com <b>${esc(loja.lojista.nome)}</b>.`, `Humor agora: ${loja.humor} (${humorRotulo(loja.humor)}). ${s.nomeCarisma}: ${comSinal(s.carisma(actor))}.`)}
      ${camposDoTeste(s, dc, actor, s.estilo === 'eem' ? 'charm' : 'presence')}
      <fieldset><legend>Se conseguir</legend>
        <div class="lp-linha"><label class="lp-campo">Preço para ele (%) <input type="number" name="okPct" value="-10"></label><label class="lp-campo">Humor <input type="number" name="okHumor" value="2" data-preview="ok"></label></div>
        <p class="lp-previa" data-saida="ok"></p>
      </fieldset>
      <fieldset><legend>Se falhar</legend>
        <div class="lp-linha"><label class="lp-campo">Preço para ele (%) <input type="number" name="falhaPct" value="10"></label><label class="lp-campo">Humor <input type="number" name="falhaHumor" value="-5" data-preview="falha"></label></div>
        <p class="lp-previa" data-saida="falha"></p>
        <label class="lp-check"><input type="checkbox" name="fechar"> Fechar a loja para ele</label>
      </fieldset></div>`;
    const preview = (dialog) => {
        const f = formDe(dialog);
        ligarTeste(f, s, actor);
        const upd = () => {
            for (const k of ['ok', 'falha']) {
                const d = Number(f.querySelector(`[data-preview="${k}"]`)?.value || 0);
                const novo = limitar(loja.humor + d, 0, 100);
                const antes = Math.round((fatorHumor(loja) - 1) * 100);
                const depois = Math.round((fatorHumor({ ...loja, humor: novo }) - 1) * 100);
                const el = f.querySelector(`[data-saida="${k}"]`);
                if (el) el.textContent = `Humor ${loja.humor} → ${novo} (${humorRotulo(novo)}): preços da loja de ${comSinal(antes)}% para ${comSinal(depois)}% para todos.`;
            }
        };
        f.addEventListener('input', upd);
        upd();
    };
    const r = await dialogo(loja, {
        window: { title: `Pechincha em ${loja.nome}` }, content, render: (_e, d) => preview(d),
        buttons: [
            { action: 'testar', label: 'Pedir o teste', icon: 'fa-solid fa-dice', default: true, callback: (_e, b) => Object.fromEntries(new FormData(b.form)) },
            { action: 'negar', label: 'Não permitir', icon: 'fa-solid fa-xmark', callback: () => null }
        ]
    });
    if (!r) return { status: 'negada' };
    const teste = await pedirTeste(loja, actor, usuario, opcoesDoTeste(r, `Pechincha com ${loja.lojista.nome}`));
    if (!teste) return { status: 'desistiu' };
    teste.sucesso = passou(teste, r);
    const l2 = obterLoja(lojaId);
    const pct = Number(teste.sucesso ? r.okPct : r.falhaPct) || 0;
    const dh = Number(teste.sucesso ? r.okHumor : r.falhaHumor) || 0;
    if (pct) l2.pechinchas[actor.id] = { pct, expira: game.time.worldTime + 86400 };
    if (dh) variarHumor(l2, dh);
    const fechar = !teste.sucesso && r.fechar === 'on';
    if (fechar && !l2.barrados.includes(actor.id)) l2.barrados.push(actor.id);
    registrar(l2, { tipo: 'pechincha', quem: actor.name, texto: teste.sucesso ? `conseguiu ${pct}%` : `falhou (${comSinal(pct)}%)${fechar ? ', loja fechada para ele' : ''}`, valor: null, oculto: true });
    await salvarLoja(l2);
    if (dh) await propagarGrupo(l2, { humor: dh });
    await cartaoLojista(l2, { tipo: teste.sucesso ? 'pechinchaSucesso' : 'pechinchaFalha', rodape: teste.sucesso ? `${actor.name} tirou ${teste.total} (${teste.nome}): ${comSinal(pct)}% nos preços até amanhã.` : `${actor.name} tirou ${teste.total} (${teste.nome}): ${comSinal(pct)}% nos preços${fechar ? ', e a loja fechou para ele' : ''}.` });
    return { status: teste.sucesso ? 'sucesso' : 'falha', pct, fechar };
});

aoPedido('roubar', async ({ lojaId, actorId, secaoId, uid }, usuario) => {
    const loja = obterLoja(lojaId);
    const actor = game.actors.get(actorId);
    const { item } = acharItem(loja, secaoId, uid);
    if (!loja || !actor || !item) throw new Error('Item não encontrado.');
    if (lojaFechadaPara(loja, actor)) throw new Error('A loja está fechada.');
    const s = sistema();
    const dc = s.estilo === 'eem' ? 9 : 14;
    const temGuardas = loja.guardas?.length > 0;
    const content = `<div class="lp-dialogo">
      ${frente(item.img, `<b>${esc(actor.name)}</b> tenta furtar <b>${esc(item.nome)}</b>.`, `De ${esc(loja.lojista.nome)}, em ${esc(loja.nome)}.`)}
      ${camposDoTeste(s, dc, actor, s.estilo === 'eem' ? 'trickery' : 'finesse')}
      <fieldset><legend>Se for pego</legend>
        <label class="lp-check"><input type="checkbox" name="fechar" checked> A loja fecha na hora para ele (e para as lojas do grupo)</label>
        <label class="lp-campo">Humor <input type="number" name="humor" value="-25"></label>
        <label class="lp-check"><input type="checkbox" name="prisao"> Anunciar voz de prisão</label>
        <label class="lp-check"><input type="checkbox" name="guardas" ${temGuardas ? 'checked' : 'disabled'}> Colocar os guardas da loja na cena${temGuardas ? ` (${loja.guardas.length})` : ' (nenhum escolhido)'}</label>
        <label class="lp-check"><input type="checkbox" name="combate"> Iniciar combate</label>
      </fieldset></div>`;
    const r = await dialogo(loja, {
        window: { title: `Furto em ${loja.nome}` }, content,
        render: (_e, d) => ligarTeste(formDe(d), s, actor),
        buttons: [
            { action: 'testar', label: 'Pedir o teste', icon: 'fa-solid fa-dice', default: true, callback: (_e, b) => Object.fromEntries(new FormData(b.form)) },
            { action: 'negar', label: 'Não permitir', icon: 'fa-solid fa-xmark', callback: () => null }
        ]
    });
    if (!r) return { status: 'negado' };
    const teste = await pedirTeste(loja, actor, usuario, opcoesDoTeste(r, `Furto: ${item.nome}`));
    if (!teste) return { status: 'desistiu' };
    teste.sucesso = passou(teste, r);
    const l2 = obterLoja(lojaId);
    const { item: it2 } = acharItem(l2, secaoId, uid);
    if (!it2) throw new Error('O item saiu da prateleira enquanto isso.');
    if (teste.sucesso) {
        await entregarItem(actor, it2.uuid, 1);
        if (it2.estoque != null) it2.estoque = Math.max(0, it2.estoque - 1);
        registrar(l2, { tipo: 'roubo', quem: actor.name, texto: `${it2.nome} (não percebido)`, valor: null, oculto: true });
        await salvarLoja(l2);
        ChatMessage.create({ content: `<p><b>${esc(actor.name)}</b> pegou <b>${esc(it2.nome)}</b> sem ninguém perceber.</p>`, whisper: [...donosDe(actor), ...game.users.filter((u) => u.isGM).map((u) => u.id)] });
        return { status: 'sucesso' };
    }
    const dh = Number(r.humor) || 0;
    if (dh) variarHumor(l2, dh);
    if (r.fechar === 'on' && !l2.barrados.includes(actor.id)) l2.barrados.push(actor.id);
    registrar(l2, { tipo: 'roubo', quem: actor.name, texto: `pego tentando levar ${it2.nome}`, valor: null });
    await salvarLoja(l2);
    await propagarGrupo(l2, { humor: dh, barrar: r.fechar === 'on' ? actor.id : null });
    await cartaoLojista(l2, { tipo: 'roubo', rodape: `${actor.name} tirou ${teste.total} (${teste.nome}) e foi pego roubando${r.fechar === 'on' ? ', e não pode mais comprar aqui' : ''}.${r.prisao === 'on' ? ' Os guardas dão voz de prisão!' : ''}` });
    if (r.guardas === 'on') await colocarGuardas(l2, actor);
    if (r.combate === 'on') await iniciarCombate(actor);
    return { status: 'falha' };
});

/** Coloca as fichas de guarda escolhidas na cena atual, perto do ladrão (sem trocar de cena). */
async function colocarGuardas(loja, ladrao) {
    const cena = canvas.scene;
    if (!cena || !loja.guardas?.length) return;
    const alvo = ladrao.getActiveTokens(false, true)[0];
    const gs = cena.grid.size;
    const cx = alvo?.x ?? cena.dimensions.sceneX + gs * 2;
    const cy = alvo?.y ?? cena.dimensions.sceneY + gs * 2;
    const tokens = [];
    let i = 0;
    for (const uuid of loja.guardas) {
        const a = await fromUuid(uuid);
        if (!a) continue;
        const t = await a.getTokenDocument({ x: cx + gs * (2 + (i % 3)), y: cy + gs * (Math.floor(i / 3) - 1), hidden: false });
        tokens.push(t.toObject());
        i++;
    }
    if (tokens.length) await cena.createEmbeddedDocuments('Token', tokens);
}

async function iniciarCombate(ladrao) {
    const cena = canvas.scene;
    if (!cena) return;
    const combate = game.combats.viewed ?? (await Combat.implementation.create({ scene: cena.id, active: true }));
    const ids = cena.tokens.filter((t) => t.actor === ladrao || t.actor?.id === ladrao.id).map((t) => ({ tokenId: t.id, sceneId: cena.id, actorId: t.actorId }));
    if (ids.length) await combate.createEmbeddedDocuments('Combatant', ids);
    ui.notifications.info('Combate iniciado. Adicione os demais participantes.');
}

/* ------------------------------------------------------------------ */
/*  Compra em grupo com votação                                        */
/* ------------------------------------------------------------------ */

const VOTACOES = new Map();

aoPedido('compraGrupo', async ({ lojaId, actorId, itens, pagadores, divisao }) => {
    const loja = obterLoja(lojaId);
    const quem = game.actors.get(actorId);
    if (!loja || !quem) throw new Error('Loja ou personagem não encontrado.');
    const s = sistema();
    const atores = pagadores.map((id) => game.actors.get(id)).filter(Boolean);
    if (!atores.length) throw new Error('Escolha quem paga.');
    const linhas = [];
    let total = 0;
    for (const { secaoId, uid, qtd } of itens) {
        const { secao, item } = acharItem(loja, secaoId, uid);
        if (!item) throw new Error('Um dos itens não está mais na prateleira.');
        checarAcesso(loja, quem, secao);
        if (item.preco == null) throw new Error(`${item.nome} ainda não tem preço.`);
        if (item.estoque != null && item.estoque < qtd) throw new Error(`Só restam ${item.estoque} de ${item.nome}.`);
        const { preco } = precoFinal(loja, item, quem);
        total += preco * qtd;
        linhas.push({ item, qtd, preco, secaoId });
    }
    // Divisão: igual ou proporcional à riqueza
    const saldos = atores.map((a) => s.saldo(a));
    const soma = saldos.reduce((a, b) => a + b, 0);
    if (soma < total) throw new Error('O grupo não tem dinheiro suficiente.');
    let partes = divisao === 'riqueza' ? saldos.map((v) => Math.floor((total * v) / soma)) : atores.map(() => Math.floor(total / atores.length));
    let resto = total - partes.reduce((a, b) => a + b, 0);
    for (let i = 0; resto > 0; i = (i + 1) % partes.length) {
        if (partes[i] < saldos[i]) { partes[i]++; resto--; }
    }
    for (let i = 0; i < atores.length; i++) if (partes[i] > saldos[i]) throw new Error(`${atores[i].name} não consegue pagar a parte dele (${s.formatarPreco(partes[i])}).`);

    // Votação entre os jogadores conectados
    const eleitores = game.users.filter((u) => u.active && !u.isGM).map((u) => u.id);
    const id = novoId();
    const resumo = { id, lojaId, loja: loja.nome, quem: quem.name, itens: linhas.map((l) => `${l.qtd > 1 ? `${l.qtd}× ` : ''}${l.item.nome}`), total: s.formatarPreco(total), partes: atores.map((a, i) => `${a.name}: ${s.formatarPreco(partes[i])}`), modo: loja.compraGrupo?.aprovacao ?? 'maioria' };
    const aprovado = !eleitores.length ? true : await new Promise((resolve) => {
        const v = { eleitores, votos: {}, resolve, modo: resumo.modo };
        VOTACOES.set(id, v);
        avisar('votacao', resumo, eleitores);
        setTimeout(() => decidir(id, true), 5 * 60 * 1000);
    });
    avisar('votacaoFim', { id, aprovado });
    if (!aprovado) {
        await cartaoLojista(loja, { tipo: 'recusa', fala: '', titulo: 'Compra em grupo recusada na votação', linhas: linhas.map((l) => ({ img: l.item.img, nome: l.item.nome, valor: '' })) });
        return { status: 'recusada' };
    }
    for (let i = 0; i < atores.length; i++) await cobrar(atores[i], partes[i]);
    const l2 = obterLoja(lojaId);
    for (const l of linhas) {
        const { item } = acharItem(l2, l.secaoId, l.item.uid);
        await entregarItem(quem, l.item.uuid, l.qtd);
        if (item?.estoque != null) item.estoque -= l.qtd;
    }
    if (l2.caixa?.limitado) l2.caixa.valor += total;
    const ganhoGrupo = humorDaCompra(l2, total);
    if (ganhoGrupo) variarHumor(l2, ganhoGrupo);
    registrar(l2, { tipo: 'compra', quem: atores.map((a) => a.name).join(', '), texto: `(em grupo) ${resumo.itens.join(', ')}`, valor: total });
    await salvarLoja(l2);
    if (ganhoGrupo) await propagarGrupo(l2, { humor: ganhoGrupo });
    await cartaoLojista(l2, { tipo: 'compra', titulo: 'Compra em grupo', linhas: linhas.map((l) => ({ img: l.item.img, nome: l.item.nome, valor: s.formatarPreco(l.preco * l.qtd) })), total: s.formatarPreco(total), rodape: resumo.partes.join(' · ') });
    return { status: 'aprovada' };
});

function decidir(id, fim = false) {
    const v = VOTACOES.get(id);
    if (!v) return;
    const sim = Object.values(v.votos).filter(Boolean).length;
    const nao = Object.values(v.votos).filter((x) => !x).length;
    const n = v.eleitores.length;
    let r = null;
    if (v.modo === 'unanimidade') {
        if (nao > 0) r = false;
        else if (sim === n) r = true;
    } else {
        if (sim > n / 2) r = true;
        else if (nao >= n / 2 && n > 0) r = false;
    }
    if (r === null && (fim || sim + nao === n)) r = v.modo === 'unanimidade' ? sim === n && n > 0 : sim > nao;
    if (r === null) return;
    VOTACOES.delete(id);
    v.resolve(r);
}

aoPedido('votar', async ({ id, sim }, usuario) => {
    const v = VOTACOES.get(id);
    if (!v || !v.eleitores.includes(usuario.id)) return;
    v.votos[usuario.id] = !!sim;
    decidir(id);
});

/** Janela de votação nos jogadores. */
const JANELAS_VOTO = new Map();
aoAviso('votacao', async (r) => {
    const content = `<div class="lp-dialogo"><p><b>${esc(r.quem)}</b> propõe uma compra em grupo em <b>${esc(r.loja)}</b>:</p>
      <ul>${r.itens.map((i) => `<li>${esc(i)}</li>`).join('')}</ul><p>Total: <b>${esc(r.total)}</b></p><p>${r.partes.map(esc).join('<br>')}</p>
      <p class="lp-dica">Aprovação: ${r.modo === 'unanimidade' ? 'todos precisam concordar' : 'maioria'}.</p></div>`;
    dialogo(obterLoja(r.lojaId), {
        window: { title: 'Compra em grupo: votação' }, content,
        render: (_e, d) => JANELAS_VOTO.set(r.id, d),
        buttons: [
            { action: 'sim', label: 'Aprovar', icon: 'fa-solid fa-thumbs-up', default: true, callback: () => pedir('votar', { id: r.id, sim: true }) },
            { action: 'nao', label: 'Recusar', icon: 'fa-solid fa-thumbs-down', callback: () => pedir('votar', { id: r.id, sim: false }) }
        ]
    });
});
aoAviso('votacaoFim', ({ id, aprovado }) => {
    JANELAS_VOTO.get(id)?.close();
    JANELAS_VOTO.delete(id);
    ui.notifications.info(aprovado ? 'A compra em grupo foi aprovada.' : 'A compra em grupo foi recusada.');
});

/* ------------------------------------------------------------------ */
/*  Encomendas                                                         */
/* ------------------------------------------------------------------ */

aoPedido('encomendar', async ({ lojaId, actorId, secaoId, uid }) => {
    const loja = obterLoja(lojaId);
    const actor = game.actors.get(actorId);
    const { secao, item } = acharItem(loja, secaoId, uid);
    if (!item) throw new Error('Item não encontrado.');
    checarAcesso(loja, actor, secao);
    const { preco } = precoFinal(loja, item, actor);
    await cobrar(actor, preco);
    loja.encomendas.lista.push({ id: novoId(), actorId, uuid: item.uuid, nome: item.nome, img: item.img, preco, secaoId });
    if (loja.caixa?.limitado) loja.caixa.valor += preco;
    registrar(loja, { tipo: 'encomenda', quem: actor.name, texto: item.nome, valor: preco });
    await salvarLoja(loja);
    await cartaoLojista(loja, { tipo: 'compra', titulo: `${actor.name} encomendou`, linhas: [{ img: item.img, nome: item.nome, valor: sistema().formatarPreco(preco) }], rodape: 'Chega na próxima reposição.' });
    return { status: 'ok' };
});

/** Entrega as encomendas pagas (chamado pelo mestre ou depois de um sorteio). */
export async function entregarEncomendas(lojaId) {
    const loja = obterLoja(lojaId);
    const lista = loja.encomendas?.lista ?? [];
    if (!lista.length) return 0;
    const desfaz = podeDesfazer(loja);
    for (const e of lista) {
        const a = game.actors.get(e.actorId);
        if (!a) continue;
        await entregarItem(a, e.uuid, 1);
        ChatMessage.create({ content: `<p>A encomenda de <b>${esc(a.name)}</b> chegou em <b>${esc(loja.nome)}</b>: ${esc(e.nome)}.</p>`, whisper: [...donosDe(a), ...game.users.filter((u) => u.isGM).map((u) => u.id)] });
    }
    registrar(loja, { tipo: 'encomenda', quem: '—', texto: `${lista.length} encomenda(s) entregue(s)`, valor: null });
    loja.encomendas.lista = [];
    if (desfaz) manterDesfazer(loja);
    await salvarLoja(loja);
    return lista.length;
}

/* ------------------------------------------------------------------ */
/*  Conversar com o lojista                                            */
/* ------------------------------------------------------------------ */

aoPedido('conversar', async ({ lojaId, actorId }) => {
    const loja = obterLoja(lojaId);
    const actor = game.actors.get(actorId);
    if (!loja || !actor) throw new Error('Loja ou personagem não encontrado.');
    const sugestao = falaDoLojista(loja, 'conversa');
    const content = `<div class="lp-dialogo">${frente(actor.img, `<b>${esc(actor.name)}</b> puxa conversa com <b>${esc(loja.lojista.nome)}</b>.`)}
      <label class="lp-campo">O que ${esc(loja.lojista.nome)} responde <textarea name="texto" rows="3">${esc(sugestao)}</textarea></label>
      <button type="button" class="lp-b" data-lp-sortear><i class="fa-solid fa-dice"></i> Sortear outra fala</button></div>`;
    const r = await dialogo(loja, {
        window: { title: `Conversa em ${loja.nome}` }, content, rejectClose: false,
        render: (_e, d) => {
            d.element.querySelector('[data-lp-sortear]')?.addEventListener('click', () => {
                d.element.querySelector('[name=texto]').value = falaDoLojista(obterLoja(lojaId), 'conversa');
            });
        },
        buttons: [
            { action: 'responder', label: 'Responder', icon: 'fa-solid fa-comment', default: true, callback: (_e, b) => b.form.elements.texto.value },
            { action: 'ignorar', label: 'Ignorar', icon: 'fa-solid fa-xmark', callback: () => null }
        ]
    });
    if (!r?.trim()) return { status: 'ignorada' };
    await cartaoLojista(loja, { tipo: 'conversa', fala: r.trim() });
    return { status: 'ok' };
});

/* ------------------------------------------------------------------ */
/*  Abrir a loja para os jogadores                                     */
/* ------------------------------------------------------------------ */

aoAviso('abrirLoja', ({ lojaId }) => {
    game.modules.get(MOD).api.abrirLoja(lojaId);
});

aoAviso('abrirEstante', ({ lojaId }) => {
    game.modules.get(MOD).api.abrirEstante(lojaId);
});

