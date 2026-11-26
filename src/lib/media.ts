import api from '../services/api';

const API_BASE: string = import.meta.env.VITE_API_URL || 'http://localhost:5218/api';
const API_ORIGIN = API_BASE.replace(/\/api\/?$/, '');

/** Imagens enviadas ao site são salvas como "/api/images/<id>"; aqui viram URL absoluta da API. */
export const mediaUrl = (src?: string | null): string | undefined => {
    if (!src) return undefined;
    return src.startsWith('/api/') ? API_ORIGIN + src : src;
};

/** Link do perfil público no estilo Instagram: /username (cai para /users/:id se não houver username). */
export const profilePath = (user?: { id: string; username?: string } | null, fallbackId?: string): string => {
    if (user?.username) return `/${user.username}`;
    return `/users/${user?.id ?? fallbackId ?? ''}`;
};

/**
 * Reduz a imagem no navegador antes do envio (corte quadrado no centro, WebP).
 * Uma foto de celular de 4 MB vira ~30-80 KB.
 */
export async function resizeImage(file: File, size = 512, quality = 0.85): Promise<Blob> {
    if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = (bitmap.height - side) / 2;
    const target = Math.min(size, side);

    const canvas = document.createElement('canvas');
    canvas.width = target;
    canvas.height = target;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, target, target);
    bitmap.close();

    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/webp', quality));
    if (blob) return blob;
    // Safari antigo não gera WebP: usa JPEG
    const jpeg = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', quality));
    if (!jpeg) throw new Error('Não foi possível processar a imagem.');
    return jpeg;
}

/** Reduz e envia; retorna o caminho "/api/images/<id>" para salvar no avatar/capa. */
export async function uploadImage(file: File, kind: 'avatar' | 'cover'): Promise<string> {
    const blob = await resizeImage(file);
    const form = new FormData();
    form.append('file', blob, blob.type === 'image/webp' ? 'image.webp' : 'image.jpg');
    form.append('kind', kind);
    const r = await api.post<{ url: string }>('/images', form);
    return r.data.url;
}
