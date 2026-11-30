import { MOD, aviso } from './util.mjs';
import { obterLoja } from './loja.mjs';

/** Ficha que representa a loja na cena (uma por loja, criada sob demanda). */
async function fichaDaLoja(loja) {
    let a = game.actors.find((x) => x.getFlag(MOD, 'lojaId') === loja.id);
    const img = loja.tokenImg || loja.lojista.retrato || 'icons/environment/settlement/market-stall.webp';
    const tipo = game.system.id === 'daggerheart' ? 'npc' : 'npc';
    if (!a) {
        let pasta = game.folders.find((f) => f.type === 'Actor' && f.getFlag(MOD, 'pasta'));
        if (!pasta) pasta = await Folder.create({ name: 'Lojas', type: 'Actor', flags: { [MOD]: { pasta: true } } });
        a = await Actor.create({
            name: loja.nome, type: tipo, img, folder: pasta.id,
            ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.LIMITED },
            prototypeToken: { name: loja.nome, texture: { src: img }, displayName: CONST.TOKEN_DISPLAY_MODES.HOVER, actorLink: true, disposition: CONST.TOKEN_DISPOSITIONS.NEUTRAL },
            flags: { [MOD]: { lojaId: loja.id } }
        });
    } else {
        await a.update({ name: loja.nome, img, 'prototypeToken.texture.src': img, 'prototypeToken.name': loja.nome });
    }
    return a;
}

/** Coloca o token da loja no centro da tela atual. */
export async function colocarNaCena(lojaId) {
    const loja = obterLoja(lojaId);
    if (!canvas.scene) return aviso('Abra uma cena primeiro.', 'warn');
    const a = await fichaDaLoja(loja);
    const { x, y } = canvas.stage.pivot;
    const gs = canvas.scene.grid.size;
    const t = await a.getTokenDocument({ x: Math.round(x / gs) * gs, y: Math.round(y / gs) * gs });
    await canvas.scene.createEmbeddedDocuments('Token', [t.toObject()]);
    aviso('Token da loja colocado no centro da tela. Os jogadores entram com dois cliques quando a loja estiver aberta.');
}

/** Dois cliques num token de loja abrem a loja em vez da ficha. */
export function ligarCliqueNoToken() {
    const Token = foundry.canvas.placeables.Token;
    const original = Token.prototype._onClickLeft2;
    Token.prototype._onClickLeft2 = function (event) {
        const lojaId = this.actor?.getFlag(MOD, 'lojaId');
        if (lojaId && obterLoja(lojaId)) {
            const loja = obterLoja(lojaId);
            if (!game.user.isGM && !loja.aberta) return aviso(`${loja.nome} está fechada.`, 'warn');
            return game.modules.get(MOD).api.abrirLoja(lojaId);
        }
        return original.call(this, event);
    };
}
