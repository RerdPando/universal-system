// Build ESTRITAMENTE local: envDir = o do dev (backoffice/.env), nunca deploy/. Uso: npx vite build --config <este> --mode development
// DIST (variavel de ambiente) escolhe a pasta de saida (no scratchpad).
import { pathToFileURL } from 'node:url';
const R = 'C:/rerd/foodsystem/foodsystem';
const FONTE = process.env.FONTE || R + '/apps/restaurant/backoffice';
const { defineConfig } = await import(pathToFileURL(R + '/node_modules/vite/dist/node/index.js').href);
const react = (await import(pathToFileURL(R + '/node_modules/@vitejs/plugin-react/dist/index.js').href)).default;
export default defineConfig({
  root: FONTE,
  envDir: R + '/apps/restaurant/backoffice',
  plugins: [react()],
  resolve: { dedupe: ['react', 'react-dom'], alias: { '@totem-destaque': R + '/apps/restaurant/kiosk/src/assets/destaque' } },
  base: './',
  clearScreen: false,
  build: { outDir: process.env.DIST, emptyOutDir: true },
});
