/** Corpo de resposta de um erro do axios, sem depender do tipo do axios (e sem usar "any"). */
const dataOf = (e: unknown): unknown =>
    typeof e === 'object' && e !== null && 'response' in e
        ? (e as { response?: { data?: unknown } }).response?.data
        : undefined;

/** Código HTTP de um erro do axios (undefined quando não houve resposta, ex.: sem internet). */
export const errorStatus = (e: unknown): number | undefined =>
    typeof e === 'object' && e !== null && 'response' in e
        ? (e as { response?: { status?: number } }).response?.status
        : undefined;

/**
 * Mensagem legível de um erro da API: texto simples, lista do Identity ([{ description }])
 * ou erros de validação do ASP.NET. Sem nenhuma dessas, usa o texto padrão.
 */
export const errorText = (e: unknown, fallback: string): string => {
    const data = dataOf(e);
    if (typeof data === 'string' && data) return data;
    if (Array.isArray(data)) {
        const msg = data.map(x => (typeof x === 'object' && x !== null && 'description' in x ? String((x as { description: unknown }).description) : String(x))).join(' ');
        if (msg) return msg;
    }
    if (typeof data === 'object' && data !== null) {
        const d = data as { errors?: Record<string, unknown>; title?: unknown };
        if (d.errors) {
            const msg = Object.values(d.errors).flat().map(String).join(' ');
            if (msg) return msg;
        }
        if (typeof d.title === 'string' && d.title) return d.title;
    }
    return fallback;
};
