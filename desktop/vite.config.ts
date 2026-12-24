import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const resolve = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export default defineConfig({
  define: { 'process.env.NEXT_PUBLIC_DESKTOP': 'true' },
  resolve: { alias: {
    '@': resolve('../'),
    'next/link': resolve('./navigation.tsx'),
    'next/navigation': resolve('./navigation.tsx'),
  } },
  build: { target: ['es2020', 'safari14', 'chrome100'] },
  server: { host: '127.0.0.1', port: 1430, strictPort: true, fs: { allow: [resolve('../')] } },
});
