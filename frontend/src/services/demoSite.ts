// 시연용 사이트(별도 Vercel 프로젝트 + Neon demo 브랜치)에서만 빌드 때 넣는 시연 계정.
// VITE_DEMO_LOGIN="아이디:비밀번호". 실서비스 빌드에는 없어서 null입니다.
const raw: string | undefined = import.meta.env.VITE_DEMO_LOGIN;
const split = raw ? raw.indexOf(':') : -1;

export const DEMO_LOGIN = raw && split > 0 ? { username: raw.slice(0, split), password: raw.slice(split + 1) } : null;
