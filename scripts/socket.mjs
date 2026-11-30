import { MOD, novoId } from './util.mjs';

const CANAL = `module.${MOD}`;
const HANDLERS = {};
const PENDENTES = new Map();

/** Registra o que o mestre ativo faz para cada pedido. */
export function aoPedido(acao, fn) {
    HANDLERS[acao] = fn;
}

/** Mensagens que todos os clientes tratam (ex.: abrir uma janela de votação). */
const OUVINTES = {};
export function aoAviso(acao, fn) {
    OUVINTES[acao] = fn;
}

export function iniciarSocket() {
    game.socket.on(CANAL, async (msg) => {
        if (msg.tipo === 'resposta') {
            if (msg.para !== game.user.id) return;
            const p = PENDENTES.get(msg.id);
            if (!p) return;
            PENDENTES.delete(msg.id);
            msg.erro ? p.reject(new Error(msg.erro)) : p.resolve(msg.resultado);
            return;
        }
        if (msg.tipo === 'aviso') {
            if (msg.para && !msg.para.includes(game.user.id)) return;
            OUVINTES[msg.acao]?.(msg.dados);
            return;
        }
        if (msg.tipo === 'pedido' && game.user === game.users.activeGM) {
            let resultado, erro;
            try {
                resultado = await executar(msg.acao, msg.dados, game.users.get(msg.de));
            } catch (e) {
                console.error(`${MOD} |`, e);
                erro = e.message;
            }
            game.socket.emit(CANAL, { tipo: 'resposta', id: msg.id, para: msg.de, resultado, erro });
        }
    });
}

async function executar(acao, dados, usuario) {
    const fn = HANDLERS[acao];
    if (!fn) throw new Error(`Ação desconhecida: ${acao}`);
    return fn(dados, usuario);
}

/** Pede ao mestre ativo. No próprio mestre, executa direto. */
export function pedir(acao, dados = {}) {
    if (game.user === game.users.activeGM) return executar(acao, dados, game.user);
    if (!game.users.activeGM) return Promise.reject(new Error('Nenhum mestre conectado: a loja precisa do mestre online.'));
    const id = novoId();
    return new Promise((resolve, reject) => {
        PENDENTES.set(id, { resolve, reject });
        game.socket.emit(CANAL, { tipo: 'pedido', id, acao, dados, de: game.user.id });
        setTimeout(() => {
            if (PENDENTES.has(id)) {
                PENDENTES.delete(id);
                reject(new Error('O mestre não respondeu a tempo.'));
            }
        }, 15 * 60 * 1000);
    });
}

/** Envia um aviso a alguns usuários (ou a todos) e também o trata localmente se for o caso. */
export function avisar(acao, dados, para = null) {
    game.socket.emit(CANAL, { tipo: 'aviso', acao, dados, para });
    if (!para || para.includes(game.user.id)) OUVINTES[acao]?.(dados);
}
