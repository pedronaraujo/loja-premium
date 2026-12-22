import { novoId, aviso, esc, comSinal } from './util.mjs';
import { aoPedido, aoAviso, avisar, pedir } from './socket.mjs';
import { dialogo } from './dialogo.mjs';
import { TesteApp } from './apps/teste-app.mjs';

/*
 * Testes pedidos pela loja (pechincha e furto).
 * Quem rola é sempre o jogador, na tela dele e com a rolagem do próprio sistema:
 * assim valem os traços, as experiências e as habilidades do personagem.
 */

const ESPERANDO = new Map(); // id -> { usuario, resolve }  (no mestre)
const ABERTOS = new Map(); // id -> TesteApp                (em quem rola)

function abrir(dados) {
    return new Promise((resolve) => {
        const app = new TesteApp(dados, (r) => { ABERTOS.delete(dados.id); resolve(r); });
        ABERTOS.set(dados.id, app);
        app.render({ force: true });
    });
}

/**
 * Pede o teste a quem fez o pedido e espera o resultado.
 * Devolve { total, critico, detalhe, nome } ou null se o teste não aconteceu.
 */
export async function pedirTeste(loja, actor, usuario, { titulo, traco, dificuldade, mostrar = true, modificador = 0, vantagem = 0 }) {
    const dados = { id: novoId(), lojaId: loja.id, actorId: actor.id, titulo, traco, dificuldade: mostrar ? dificuldade : null, modificador, vantagem };
    // O mestre usando "Ver como": a janela abre para ele mesmo
    if (!usuario || usuario.id === game.user.id) return abrir(dados);

    let janela = null;
    let sair = null;
    const resultado = await new Promise((resolve) => {
        ESPERANDO.set(dados.id, { usuario: usuario.id, resolve });
        sair = Hooks.on('userConnected', (u, conectado) => {
            if (u.id !== usuario.id || conectado) return;
            aviso(`${u.name} saiu antes de fazer o teste.`, 'warn');
            resolve(null);
        });
        avisar('pedirTeste', dados, [usuario.id]);
        dialogo(loja, {
            window: { title: titulo },
            content: `<div class="lp-dialogo"><div class="lp-frente"><img src="${esc(actor.img)}" alt=""><div><p>Esperando a rolagem de <b>${esc(usuario.name)}</b>.</p><p class="lp-dica">${esc(actor.name)}, dificuldade ${dificuldade}${modificador ? `, bônus ${comSinal(modificador)}` : ''}. A janela do teste abriu na tela dele.</p></div></div></div>`,
            position: { width: 400 },
            render: (_e, d) => { janela = d; },
            // Fechar no X só esconde esta janela; o botão é que cancela
            buttons: [{ action: 'cancelar', label: 'Cancelar o pedido', class: 'lp-discreto', icon: 'fa-solid fa-xmark', callback: () => 'cancelar' }]
        }).then((r) => {
            if (r !== 'cancelar' || !ESPERANDO.has(dados.id)) return;
            avisar('cancelarTeste', { id: dados.id }, [usuario.id]);
            resolve(null);
        });
    });
    ESPERANDO.delete(dados.id);
    Hooks.off('userConnected', sair);
    if (janela?.rendered) janela.close();
    return resultado;
}

aoAviso('pedirTeste', async (dados) => {
    const resultado = await abrir(dados);
    pedir('resultadoTeste', { id: dados.id, resultado }).catch((e) => aviso(e.message, 'warn'));
});

aoAviso('cancelarTeste', ({ id }) => {
    const app = ABERTOS.get(id);
    if (!app) return;
    aviso('O mestre cancelou o teste.', 'warn');
    app.close();
});

aoPedido('resultadoTeste', ({ id, resultado }, usuario) => {
    const e = ESPERANDO.get(id);
    if (e && e.usuario === usuario?.id) e.resolve(resultado);
    return true;
});

