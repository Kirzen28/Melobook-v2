import fs from 'fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

const APP_BUILD_ID = `${new Date().toISOString().replace(/[-:.TZ]/g, '').slice(0, 14)}-${Math.random().toString(36).slice(2, 6)}`;

function buildVersionPlugin(): Plugin {
  const payload = JSON.stringify({ buildId: APP_BUILD_ID });
  let resolvedOutDir = 'dist';

  return {
    name: 'melobook-build-version',
    configResolved(config) {
      resolvedOutDir = config.build.outDir || 'dist';
    },
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
        res.end(payload);
      });
      server.middlewares.use('/sw.js', (_req, res, next) => {
        const swSrcPath = path.resolve(__dirname, 'public', 'sw.js');
        if (!fs.existsSync(swSrcPath)) return next();
        const swContent = fs.readFileSync(swSrcPath, 'utf-8').replace(/__MELOBOOK_BUILD_ID__/g, APP_BUILD_ID);
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
        res.end(swContent);
      });
    },
    transformIndexHtml(html) {
      return html.replace(/20261124-01/g, APP_BUILD_ID);
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: payload,
      });
    },
    closeBundle() {
      const swOutPath = path.resolve(__dirname, resolvedOutDir, 'sw.js');
      if (fs.existsSync(swOutPath)) {
        const swContent = fs.readFileSync(swOutPath, 'utf-8').replace(/__MELOBOOK_BUILD_ID__/g, APP_BUILD_ID);
        fs.writeFileSync(swOutPath, swContent, 'utf-8');
      }
    },
  };
}

export default defineConfig(() => {
  return {
    define: {
      __APP_BUILD_ID__: JSON.stringify(APP_BUILD_ID),
    },
    plugins: [react(), tailwindcss(), buildVersionPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 900,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) return 'vendor-react';
            if (id.includes('firebase')) return 'vendor-firebase';
            if (id.includes('pdfjs-dist')) return 'vendor-pdfjs';
            if (id.includes('jspdf')) return 'vendor-pdf';
            if (id.includes('qrcode') || id.includes('jsqr')) return 'vendor-qr';
            if (id.includes('@breezystack/lamejs')) return 'vendor-lamejs';
            if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts';
            if (id.includes('motion')) return 'vendor-motion';
            if (id.includes('@ffmpeg')) return 'vendor-ffmpeg';
            if (id.includes('chordsheetjs')) return 'vendor-chordsheet';
            if (id.includes('lucide-react')) return 'vendor-icons';
            return 'vendor-core';
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify - file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
