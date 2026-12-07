const raw: string | undefined = import.meta.env.VITE_DEMO_LOGIN;
const split = raw ? raw.indexOf(':') : -1;

export const DEMO_LOGIN = raw && split > 0 ? { username: raw.slice(0, split), password: raw.slice(split + 1) } : null;
