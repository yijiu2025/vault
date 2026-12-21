/**
 * 结构图积木预览入口（dev-only，不进路由、不进构建产物）
 */
import { createApp } from 'vue';
// noinspection TypeScriptUnresolvedReference —— .vue 由 vite 插件编译
import Preview from './preview.vue';

createApp(Preview).mount('#app');
