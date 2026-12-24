import { defineConfig, mergeConfig } from 'vite';
import webConfig from './config.prod.mjs';
import { readFileSync } from 'node:fs';

// Keep a local error page/assets without replacing Render's website build.
// The personal preview loads the hosted client configured in Capacitor.
const app = JSON.parse(readFileSync(new URL('../capacitor.config.json', import.meta.url), 'utf8'));
const server = new URL(app.server.url);
if (server.protocol !== 'https:' || server.username || server.password || server.pathname !== '/' || server.search || server.hash) {
    throw new Error('The native preview requires an HTTPS origin in capacitor.config.json server.url.');
}
if (process.env.VITE_SERVER_URL && process.env.VITE_SERVER_URL !== server.origin) {
    throw new Error('VITE_SERVER_URL must match capacitor.config.json server.url for the hosted preview.');
}

export default mergeConfig(webConfig, defineConfig({
    define: { 'import.meta.env.VITE_SERVER_URL': JSON.stringify(server.origin) },
    build: { outDir: 'dist-native' }
}));
