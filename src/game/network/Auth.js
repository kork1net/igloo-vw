import { io } from 'socket.io-client';

export const SERVER_URL = import.meta.env.VITE_SERVER_URL
    || (import.meta.env.DEV ? `http://${window.location.hostname}:3001` : window.location.origin);
const TOKEN_KEY = 'vw.session';
export function savedToken() {
    try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
}
export function saveToken(token) {
    try {
        if (token) sessionStorage.setItem(TOKEN_KEY, token);
        else sessionStorage.removeItem(TOKEN_KEY);
    } catch { /* Login still works when browser storage is unavailable. */ }
}

export function requestAccount(action, data, signal) {
    return requestPublicSocket(`auth:${action}`, data, signal);
}

export function requestBlogAuthor(postId, signal) {
    return requestPublicSocket('blog:author', { postId }, signal);
}

export function requestBetaStatus(signal) {
    return requestPublicSocket('beta:status', {}, signal);
}

function requestPublicSocket(event, data, signal) {
    return new Promise((resolve, reject) => {
        const socket = io(SERVER_URL, { auth: { account: true }, reconnection: false, timeout: 5000 });
        let finished = false;
        const finish = (error, result) => {
            if (finished) return;
            finished = true;
            clearTimeout(timer);
            signal?.removeEventListener('abort', abort);
            socket.disconnect();
            if (error) reject(error); else resolve(result);
        };
        const abort = () => finish(new Error('הפעולה בוטלה.'));
        const timer = setTimeout(() => finish(new Error('לא התקבלה תשובה מהשרת. נסו שוב.')), 10000);
        signal?.addEventListener('abort', abort, { once: true });
        if (signal?.aborted) { abort(); return; }
        socket.once('connect_error', () => finish(new Error('לא ניתן להתחבר לשרת המשחק.')));
        socket.once('connect', () => {
            socket.emit(event, data, result => {
                if (!result?.ok) finish(new Error(result?.error || 'הפעולה נכשלה.'));
                else finish(null, result);
            });
        });
    });
}
