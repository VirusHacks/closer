export class MissingConfigError extends Error {
    constructor() {
        super('Set COMMANDO_URL and COMMANDO_TOKEN (Commando -> Settings -> Connect your editor).');
        this.name = 'MissingConfigError';
    }
}
export async function api(path, init = {}) {
    const baseUrl = process.env.COMMANDO_URL?.trim();
    const token = process.env.COMMANDO_TOKEN?.trim();
    if (!baseUrl || !token) {
        throw new MissingConfigError();
    }
    const url = `${baseUrl.replace(/\/+$/, '')}${path.startsWith('/') ? path : `/${path}`}`;
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }
    const res = await fetch(url, {
        ...init,
        headers,
    });
    const text = await res.text();
    let parsed = null;
    try {
        parsed = text ? JSON.parse(text) : null;
    }
    catch {
        parsed = text;
    }
    if (!res.ok) {
        const errMsg = (parsed && typeof parsed === 'object' && typeof parsed.error === 'string'
            ? parsed.error
            : typeof parsed === 'string' && parsed
                ? parsed
                : res.statusText) || 'Request failed';
        throw new Error(`Commando: ${res.status} ${errMsg}`);
    }
    return parsed;
}
