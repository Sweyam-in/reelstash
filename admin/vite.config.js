import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// reelstash-admin: the ReelStash console (admin.html), which routes /admin, /files and /downloads
// itself. The media library (media/) is a separate app.
const APP_PATH = /^\/(files|downloads)(\/|$|\?)/;

function routeToConsole(req, _res, next) {
  const accept = req.headers.accept || '';
  if (req.method === 'GET' && accept.includes('text/html') && (APP_PATH.test(req.url) || /^\/(admin(\/|$|\?)|$|\?)/.test(req.url))) req.url = '/admin.html';
  next();
}

// Both `vite` and `vite preview` serve the console on its paths, as nginx does.
function appEntries() {
  return {
    name: 'reelstash-admin-entry',
    configureServer(server) { server.middlewares.use(routeToConsole); },
    configurePreviewServer(server) { server.middlewares.use(routeToConsole); },
  };
}

// In development it talks to the admin API server (scripts/dev.sh starts it on :8903).
const adminApi = process.env.REELSTASH_ADMIN_API || 'http://localhost:8903';

export default defineConfig({
  plugins: [react(), appEntries()],
  build: {
    target: ['es2020', 'chrome87', 'firefox78', 'safari14', 'edge88'],
    rollupOptions: { input: { admin: 'admin.html' } },
  },
  server: {
    port: 3001,
    proxy: {
      '/api': adminApi,
      '/auth': adminApi,
      '/healthz': adminApi,
    },
  },
});
