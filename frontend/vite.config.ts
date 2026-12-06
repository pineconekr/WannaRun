import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Android 빌드 산출물은 Gradle이 잠그고 있어 감시하면 개발 서버가 EBUSY로 죽습니다.
  server: { proxy: { '/api': 'http://127.0.0.1:8000' }, watch: { ignored: ['**/android/**'] } },
});
