/**
 * 藏宝阁控制台入口（应用自带管理后台，平台通过 web.console 自动挂载）
 *
 * 只挂一个审核页；页面骨架 / 顶栏 / 二级导航 / 返回 / 主题切换全部由平台
 * AppConsole 容器提供，这里只渲染业务内容，不自绘侧栏与品牌壳。
 *
 * @author yijiu2025
 * @since 2026-12-21
 */
import { createApp } from 'vue';
import App from './App.vue';

createApp(App).mount('#app');
