import { MOD, path, aviso, novoId } from '../util.mjs';
import { sistema } from '../sistemas/index.mjs';
import { todasLojas, obterLoja, salvarLoja, apagarLoja, novaLoja, alterarLoja } from '../loja.mjs';
import { sortearSecao } from '../catalogo.mjs';

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;

/** Lista de lojas: o mestre cria e organiza; o jogador vê as abertas. */
export class LojasApp extends HandlebarsApplicationMixin(ApplicationV2) {
    static DEFAULT_OPTIONS = {
        id: 'loja-premium-lojas',
        classes: ['loja-premium', 'lp-lojas'],
        window: { title: 'Lojas', resizable: true, icon: 'fa-solid fa-store' },
        position: { width: 560, height: 520 },
        actions: {
            nova: LojasApp.prototype._onNova,
            abrir: LojasApp.prototype._onAbrir,
            gerenciar: LojasApp.prototype._onGerenciar,
            duplicar: LojasApp.prototype._onDuplicar,
            apagar: LojasApp.prototype._onApagar,
            alternar: LojasApp.prototype._onAlternar,
            cena: LojasApp.prototype._onCena,
            estante: LojasApp.prototype._onEstante
        }
    };

    static PARTS = { main: { template: path('templates/lojas.hbs'), scrollable: ['.lp-lojas-lista'] } };

    async _prepareContext() {
        const isGM = game.user.isGM;
        const s = sistema();
        const lojas = Object.values(todasLojas())
            .filter((l) => l.sistema === game.system.id && (isGM || l.aberta))
            .sort((a, b) => a.nome.localeCompare(b.nome))
            .map((l) => ({ id: l.id, nome: l.nome, img: l.lojista.retrato || l.imagem, lojista: l.lojista.nome, aberta: l.aberta, itens: l.secoes.reduce((t, x) => t + x.itens.length, 0), temCena: !!game.scenes.get(l.cena?.sceneId) }));
        return { isGM, lojas, suportado: !!s };
    }

    async _onNova() {
        const nome = await DialogV2.prompt({
            window: { title: 'Nova loja' },
            content: '<label class="lp-campo">Nome da loja <input type="text" name="nome" value="Nova loja" autofocus></label><label class="lp-check"><input type="checkbox" name="sortear" checked> Já sortear a primeira seção</label>',
            ok: { label: 'Criar', callback: (_e, b) => ({ nome: b.form.elements.nome.value, sortear: b.form.elements.sortear.checked }) },
            rejectClose: false
        });
        if (!nome?.nome) return;
        const loja = novaLoja({ nome: nome.nome });
        if (nome.sortear) await sortearSecao(loja, loja.secoes[0]);
        await salvarLoja(loja);
        game.modules.get(MOD).api.gerenciar(loja.id);
        game.modules.get(MOD).api.abrirLoja(loja.id);
    }

    _onAbrir(_e, t) {
        game.modules.get(MOD).api.abrirLoja(t.dataset.id);
    }

    _onEstante(_e, t) {
        game.modules.get(MOD).api.abrirEstante(t.dataset.id);
    }

    _onGerenciar(_e, t) {
        game.modules.get(MOD).api.gerenciar(t.dataset.id);
    }

    async _onDuplicar(_e, t) {
        const l = obterLoja(t.dataset.id);
        const nova = foundry.utils.deepClone(l);
        nova.id = novoId();
        nova.nome = `${l.nome} (cópia)`;
        nova.livro = [];
        nova.aberta = false;
        await salvarLoja(nova);
    }

    async _onApagar(_e, t) {
        const l = obterLoja(t.dataset.id);
        const ok = await DialogV2.confirm({ window: { title: 'Apagar loja' }, content: `<p>Apagar <b>${foundry.utils.escapeHTML(l.nome)}</b> para sempre? Isso não pode ser desfeito.</p>` });
        if (ok) await apagarLoja(t.dataset.id);
    }

    async _onCena(_e, t) {
        await game.scenes.get(obterLoja(t.dataset.id)?.cena?.sceneId)?.view();
    }

    async _onAlternar(_e, t) {
        await alterarLoja(t.dataset.id, (l) => { l.aberta = !l.aberta; });
    }
}
