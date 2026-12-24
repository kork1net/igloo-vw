import { defineConfig, mergeConfig } from 'vite';
import webConfig from './config.prod.mjs';

// Separate output prevents an app preview from replacing Render's website build.
const server = new URL(process.env.VITE_SERVER_URL || 'https://igloo-world.co.il');
if (server.protocol !== 'https:' || server.username || server.password || server.pathname !== '/' || server.search || server.hash) {
    throw new Error('The native preview requires an HTTPS game-server origin in VITE_SERVER_URL.');
}

export default mergeConfig(webConfig, defineConfig({
    define: { 'import.meta.env.VITE_SERVER_URL': JSON.stringify(server.origin) },
    build: { outDir: 'dist-native' }
}));
