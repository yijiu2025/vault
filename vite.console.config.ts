/**
 * Vite 配置 —— 藏宝阁应用控制台（独立产物：dist/console → webapps/vault/console/）
 *
 * 控制台是应用包里的**第二个前端入口**（形态 B）：
 *   · 平台按 `src/app/vault/config.js` 的 `web.console.prefix`（`/vault-console`）
 *     挂载 `webapps/vault/console/`；
 *   · 独立 root=`console/` + 独立 outDir=`dist/console/`，避免主应用资源与
 *     控制台资源混在同一个静态目录（控制台挂载点只服务自己的目录）；
 *   · `base: './'`：资源相对引用，后端返回 HTML 时注入 `<base href="/vault-console/">`；
 *   · 只渲染业务内容，壳/导航/会话换签全部由平台应用管理 → 应用控制台负责。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.VITE_API_TARGET || 'http://127.0.0.1:3000';

  return {
    root: fileURLToPath(new URL('./console', import.meta.url)),
    base: './',
    plugins: [vue()],
    server: {
      host: '0.0.0.0',
      port: Number(env.VITE_CONSOLE_PORT) || 5179,
      strictPort: true,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true }
      }
    },
    build: {
      target: 'es2020',
      chunkSizeWarningLimit: 700,
      outDir: fileURLToPath(new URL('./dist/console', import.meta.url)),
      emptyOutDir: true,
      rollupOptions: {
        input: fileURLToPath(new URL('./console/index.html', import.meta.url))
      }
    }
  };
});
