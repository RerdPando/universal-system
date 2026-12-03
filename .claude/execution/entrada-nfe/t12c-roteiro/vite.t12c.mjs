import { pathToFileURL } from 'node:url';
const R = 'C:/rerd/foodsystem/foodsystem';
const { defineConfig } = await import(pathToFileURL(R + '/node_modules/vite/dist/node/index.js').href);
const react = (await import(pathToFileURL(R + '/node_modules/@vitejs/plugin-react/dist/index.js').href)).default;
export default defineConfig({
  root: R + '/apps/restaurant/backoffice',
  plugins: [react()],
  resolve: { dedupe: ['react', 'react-dom'], alias: { '@totem-destaque': R + '/apps/restaurant/kiosk/src/assets/destaque' } },
  base: './',
  clearScreen: false,
  server: { host: '127.0.0.1', port: 5512, strictPort: true, watch: null, hmr: false, proxy: { '/api': { target: 'http://127.0.0.1:3512', changeOrigin: true, rewrite: (c) => c.replace(/^\/api/, '') } } },
});
