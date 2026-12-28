export const hex = (list: Uint8Array) => [...list].map((byte) => byte.toString(16).padStart(2, '0')).join('');
export const bytes = (text: string) => new Uint8Array((text.match(/../g) ?? []).map((pair) => parseInt(pair, 16)));
export const sha256 = async (text: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
