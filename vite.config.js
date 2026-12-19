import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function vercelApiDevPlugin() {
  return {
    name: 'vercel-api-dev-middleware',
    configureServer(server) {
      const env = loadEnv('development', process.cwd(), '');
      for (const [k, v] of Object.entries(env)) {
        if (process.env[k] === undefined) {
          process.env[k] = v;
        }
      }

      server.middlewares.use('/api', async (req, res, next) => {
        try {
          const urlObj = new URL(req.url || '/', 'http://localhost');
          const cleanPath = urlObj.pathname.replace(/^\/+|\/+$/g, '');
          const apiRoot = path.resolve(process.cwd(), 'api');

          const query = Object.fromEntries(urlObj.searchParams.entries());
          let targetFile = null;

          const directFile = path.join(apiRoot, `${cleanPath}.js`);
          const indexFile = path.join(apiRoot, cleanPath, 'index.js');

          if (cleanPath && fs.existsSync(directFile)) {
            targetFile = directFile;
          } else if (fs.existsSync(indexFile)) {
            targetFile = indexFile;
          } else {
            // Support dynamic route /api/items/:id -> api/items/[id].js
            const segments = cleanPath.split('/').filter(Boolean);
            if (segments.length === 2 && segments[0] === 'items') {
              const dynFile = path.join(apiRoot, 'items', '[id].js');
              if (fs.existsSync(dynFile)) {
                targetFile = dynFile;
                query.id = segments[1];
              }
            }
          }

          if (!targetFile) {
            res.statusCode = 404;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ success: false, error: { code: 'NOT_FOUND', message: 'API route not found' } }));
            return;
          }

          let body = {};
          if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method || '')) {
            const chunks = [];
            for await (const chunk of req) chunks.push(chunk);
            const raw = Buffer.concat(chunks).toString('utf8');
            if (raw) {
              try {
                body = JSON.parse(raw);
              } catch {
                body = {};
              }
            }
          }

          req.query = query;
          req.body = body;
          res.status = (code) => {
            res.statusCode = code;
            return res;
          };
          res.json = (payload) => {
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify(payload));
            return res;
          };

          const mod = await server.ssrLoadModule(targetFile);
          await mod.default(req, res);
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), vercelApiDevPlugin()],
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'firebase-vendor': ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          'charts-vendor': ['recharts'],
          'icons-vendor': ['lucide-react'],
        },
      },
    },
  },
});
