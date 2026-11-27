/**
 * Camadas sobrepostas abertas (janelas, menus, gavetas) na ordem em que abriram.
 * O Esc fecha só a de cima: com uma janela aberta sobre outra, o primeiro Esc fecha a de cima
 * e o segundo, a de baixo.
 */
const stack: number[] = [];
let nextId = 1;

export interface Layer {
    /** true enquanto nenhuma camada abriu depois desta. */
    isTop: () => boolean;
    /** Chamar ao fechar ou desmontar; pode ser chamado mais de uma vez. */
    close: () => void;
}

export function openLayer(): Layer {
    const id = nextId++;
    stack.push(id);
    return {
        isTop: () => stack[stack.length - 1] === id,
        close: () => {
            const i = stack.indexOf(id);
            if (i >= 0) stack.splice(i, 1);
        },
    };
}

/** Quantas camadas estão abertas agora. */
export const openLayerCount = () => stack.length;

type KeyEventLike = Pick<KeyboardEvent, 'key' | 'defaultPrevented' | 'isComposing' | 'preventDefault'>;

/**
 * Tratador de teclado de uma camada: chama onEscape só quando a tecla é Esc, a camada é a de cima,
 * ninguém já tratou o evento e a pessoa não está no meio de uma composição de texto (acentos, IME).
 */
export function escapeHandler(layer: Layer, onEscape: () => void) {
    return (e: KeyEventLike) => {
        if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || !layer.isTop()) return;
        e.preventDefault();
        onEscape();
    };
}
