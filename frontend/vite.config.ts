import { fileURLToPath } from 'node:url';
import { defineConfig, searchForWorkspaceRoot } from 'vite';
import react from '@vitejs/plugin-react';

const frontendRoot = fileURLToPath(new URL('.', import.meta.url));
const sharedRules = fileURLToPath(new URL('../backend/rules.json', import.meta.url));

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://127.0.0.1:8000' },
    watch: { ignored: ['**/android/**'] },
    fs: { allow: [searchForWorkspaceRoot(frontendRoot), sharedRules] },
  },
});
