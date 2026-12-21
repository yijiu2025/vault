<script setup lang="ts">
/**
 * media-block 封面流预览桩：喂一份与详情页同构的假 ctx（6 张图触发封面流）
 */
import { computed, ref } from 'vue';
import MediaBlock from './index.vue';
import type { ItemViewContext } from '@/theme/views/item';
import sampleVideoUrl from '@/assets/sample-video.mp4';

/** 造一张内联 SVG 假图（data URL，无网络请求） */
function svgData(label: string, hue: number, w = 640, h = 640): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<rect width="100%" height="100%" fill="hsl(${hue},62%,52%)"/>` +
    `<circle cx="50%" cy="42%" r="26%" fill="hsl(${(hue + 40) % 360},58%,64%)" opacity="0.8"/>` +
    `<text x="50%" y="88%" fill="#ffffff" font-size="30" font-family="sans-serif" text-anchor="middle">${label}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** 内联 HTML 假页（data URL，供沙箱 iframe 渲染） */
function htmlData(label: string): string {
  const html =
    `<!doctype html><html><head><meta charset="utf-8"><style>` +
    `body{margin:0;display:flex;align-items:center;justify-content:center;height:100vh;` +
    `background:#17181c;color:#fff;font:600 22px/1.6 sans-serif;text-align:center}` +
    `span{opacity:.55;font-size:14px;font-weight:400}` +
    `</style></head><body><div>${label}<br><span>HTML 预览样例</span></div></body></html>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

interface FakeFile {
  role: string;
  index: number;
  name: string;
  mime: string;
  size: number;
  url: string;
}

const imageFiles: FakeFile[] = [
  '蓝猫淘气3000问·怀旧经典',
  '角色立绘 · 正面',
  '场景概念图 · 夜景',
  'Gemini_Generated_image_25s9jk',
  '道具设定 · 武器',
  '分镜草稿 · 第一话'
].map((name, i) => ({
  role: 'media-image',
  index: i,
  name: `${name}.png`,
  mime: 'image/png',
  size: 524288 + i * 4096,
  url: svgData(name.slice(0, 12), (i * 63) % 360)
}));

/** 视频 / HTML 样例：验证新舞台卡 UI（真实源） */
const mediaSamples: FakeFile[] = [
  { role: 'media-video', index: 0, name: '演示视频.mp4', mime: 'video/mp4', size: 12582912, url: sampleVideoUrl },
  { role: 'media-html', index: 0, name: '交互演示.html', mime: 'text/html', size: 8192, url: htmlData('交互演示') }
];

/** 三选一预览：只喂当前所选模式的文件（与真实媒体积木一致） */
type PreviewMode = 'images' | 'videos' | 'html';
const mode = ref<PreviewMode>('images');
const fakeFiles = computed<FakeFile[]>(() => {
  if (mode.value === 'images') return imageFiles;
  if (mode.value === 'videos') return mediaSamples.filter(f => f.role === 'media-video');
  return mediaSamples.filter(f => f.role === 'media-html');
});

const item = computed(() => ({
  publicId: 'PREVIEW000',
  title: '媒体展示积木预览',
  summary: '',
  tags: [],
  files: fakeFiles.value,
  blocks: [{ code: 'media-block', name: '媒体展示', other: {}, files: fakeFiles.value }],
  permissions: { owned: true }
}));

const ctx = {
  item,
  loading: ref(false),
  error: ref(''),
  hasPermission: (code: string) => code === 'vault:item:delete' || code === 'vault:item:write',
  previewMode: ref(false),
  // 编辑弹窗开合状态（封面流的键盘守卫要读）
  editing: ref(false),
  removingKey: ref(''),
  removeFile: async (key: string) => {
    // 预览桩：模拟删除（延迟 800ms 展示按钮禁用态）；假数据数组按模式共享，直接过滤
    await new Promise(r => setTimeout(r, 800));
    const target = mode.value === 'images' ? imageFiles : mediaSamples;
    for (let i = target.length - 1; i >= 0; i -= 1) {
      if (`${target[i].role}#${target[i].index}` === key) target.splice(i, 1);
    }
  }
} as unknown as ItemViewContext;

const count = computed(() => fakeFiles.value.length);
</script>

<template>
  <div style="max-width: 1080px; margin: 0 auto; padding: 32px 24px;">
    <div class="panel">
      <div style="display: flex; gap: 8px; padding: 16px 16px 0">
        <button type="button" :class="{ on: mode === 'images' }" @click="mode = 'images'">图片</button>
        <button type="button" :class="{ on: mode === 'videos' }" @click="mode = 'videos'">视频</button>
        <button type="button" :class="{ on: mode === 'html' }" @click="mode = 'html'">HTML</button>
      </div>
      <MediaBlock :ctx="ctx as unknown as ItemViewContext" :config="{}" />
    </div>
  </div>
</template>

<style>
body {
  margin: 0;
  padding: 0;
  background: #f6f7f9;
  font-family: 'SF Pro Text', 'PingFang SC', -apple-system, 'Microsoft YaHei', sans-serif;
}
.panel {
  background: #ffffff;
  border: 1px solid #dde1e6;
  border-radius: 16px;
  overflow: hidden;
}
.panel button {
  padding: 6px 14px;
  border: 1px solid #dde1e6;
  border-radius: 8px;
  background: #fff;
  cursor: pointer;
}
.panel button.on {
  background: #4f46e5;
  border-color: #4f46e5;
  color: #fff;
}
/* --mauth-* 令牌桩（浅色） */
:root {
  --mauth-bg: #f6f7f9;
  --mauth-surface: #ffffff;
  --mauth-surface-2: #eef0f3;
  --mauth-border: #dde1e6;
  --mauth-text: #17181c;
  --mauth-text-mid: #5c6269;
  --mauth-text-faint: #8b929b;
  --mauth-primary: #4f46e5;
  --mauth-danger: #dc2626;
  --mauth-shadow-color: rgba(9, 12, 20, 0.14);
}
</style>
