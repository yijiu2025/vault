/**
 * 路径别名**单一来源**（vite.config 消费；tsconfig 手抄对照）
 *
 * 形态对齐 oauth21/config/aliases.ts（2026-12-20 拆库时同步引入）。
 *
 * === 双形态：都用「源码直供」，只是源码根不同 ===
 *
 * vault 的依赖包在 npm 上都有发布（skinsuite / wb-logkit / stable-deviceid），
 * package.json 里声明版本号让 lockfile / 供应链审计说得通；但**运行期真伪以
 * 本文件为准**：
 *
 *   - **monorepo/本地形态**（仓内有 packages/，本仓常态）：指向
 *     `packages/<包>/<入口>`——本地包源码改动即时生效（dev 冷启 / build 都
 *     走同一份），用于调试依赖包的最新改动，不用先发 npm 版。
 *   - **纯 npm 形态**（本地 packages/ 不存在，如 CI / 删掉 packages 调试）：
 *     回落 `node_modules/<pkg>/...`——npm 包 `files` 里带 src（skinsuite /
 *     wb-logkit），源码随包发布，仍是源码直供；stable-deviceid 只发 dist，
 *     探不到源码就自然不注册（回落 node_modules 的正常解析）。
 *
 * 🔴 为什么「探测不到就不注册」而不是删键回落（oauth21 2026-10-15 踩坑）：
 *   alias 键在、文件不存在 = `Failed to resolve import`，**不会自动回落
 *   node_modules**。所以每条都先 `existsSync` 探路径。
 *
 * 🔴 子路径必须排在父路径之前：Vite 的 alias 对字符串 find 用前缀匹配
 *   （`importee === find || importee.startsWith(find + '/')`）。若 `skinsuite`
 *   在前，`skinsuite/vue` 会被改写成 `…/index.ts/vue`（oauth21 2026-10-17 实测）。
 *
 * 🔴 `vue` 必须钉到宿主安装的那份（oauth21 2026-10-25 实测）：本地包源码直供时
 *   它自带的 node_modules/vue 可能与宿主版本不同——同一构建两份 vue 声明，
 *   类型层 ts2769 / pinia RefSymbol 不认，运行层 rollup 双 vue 风险。
 *
 * ⚠️ tsconfig.json 的 paths 仍是手抄（静态 JSON 无法求值 TS 模块），改动本表
 *   时需同步（本仓规模小，暂不设关卡脚本比对）。
 *
 * @author yijiu2025
 * @since 2026-12-20
 */
import path from 'node:path';
import { existsSync } from 'node:fs';

const HERE = import.meta.dirname;

/** vault 工程根（config/ 的上一级）。 */
export const VAULT_ROOT = path.resolve(HERE, '..');

/**
 * 本地包的入口声明（`说明符 → 包目录名 / 包内相对路径`）。
 * 键顺序即注册顺序（子路径在前）。
 */
const LOCAL_PKG_ENTRIES: ReadonlyArray<{ readonly spec: string; readonly dir: string; readonly rel: string }> = [
  { spec: 'skinsuite/vue', dir: 'theme-core', rel: 'src/vue/index.ts' },
  { spec: 'skinsuite/vite', dir: 'theme-core', rel: 'src/vite/index.ts' },
  { spec: 'skinsuite', dir: 'theme-core', rel: 'src/index.ts' },
  { spec: 'challenge-client', dir: 'challenge-client', rel: 'src/index.ts' },
  // 日志库源码直供（只走浏览器入口，Node 入口不进包）
  { spec: 'wb-logkit', dir: 'log', rel: 'src/index.js' }
];

/** 纯 npm 形态的源码根候选：hoist 到根或落在本仓 node_modules 都认 */
const INSTALLED_ROOTS = [path.resolve(VAULT_ROOT, '..', 'node_modules'), path.resolve(VAULT_ROOT, 'node_modules')];

/** 别名表：键 = import 说明符，值 = 绝对路径 */
export const aliases: Record<string, string> = {
  '@': path.resolve(VAULT_ROOT, 'src')
};

for (const { spec, dir, rel } of LOCAL_PKG_ENTRIES) {
  // 本地形态：仓内 packages/ 源码直供（实时调试最新版）
  const local = path.resolve(VAULT_ROOT, 'packages', dir, rel);
  if (existsSync(local)) {
    aliases[spec] = local;
    continue;
  }
  // 纯 npm 形态：node_modules 里随包发布的源码（skinsuite/wb-logkit files 带 src）
  for (const root of INSTALLED_ROOTS) {
    const installed = path.resolve(root, pkgNameOf(dir), rel);
    if (existsSync(installed)) {
      aliases[spec] = installed;
      break;
    }
  }
}

/** 包目录名 → npm 包名（大部分同名） */
function pkgNameOf(dir: string): string {
  if (dir === 'theme-core') return 'skinsuite';
  if (dir === 'log') return 'wb-logkit';
  if (dir === 'shared-device') return 'stable-deviceid';
  return dir;
}

// ---------------------------------------------------------------------------
// 🔴 `vue` 钉到宿主安装的那份（见文件头说明）
// ---------------------------------------------------------------------------
const vueHostRoot = INSTALLED_ROOTS.map(root => path.resolve(root, 'vue')).find(dir => existsSync(dir));
if (vueHostRoot) {
  aliases['vue'] = vueHostRoot;
}

export default aliases;
