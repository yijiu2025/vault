/**
 * 藏宝阁生成规范拼装（前端镜像 · 供模板编辑「从积木契约生成提示词」）
 *
 * 与后端 `src/app/vault/utils/generation-spec.js` 同口径的三字段正交：
 *   · `specPrompt`  —— 语义：要什么数据、怎么获取、怎么用
 *   · `fieldSchema` —— 结构：字段清单 / 类型 / 必填 / 上限（唯一真相源）
 *   · `sampleValues` —— 参考格式：一份填好的样子（few-shot）
 *   · `fileSlots`   —— 文件槽位（role / mime 白名单 / 多选）一行摘要
 *
 * 模板作者在模板编辑弹窗点「从积木契约生成」时，把模板绑定的积木按编排顺序
 * 拼成一份 aiPrompt 草稿写入 textarea，作者再按情况自由修改（生成即覆盖，可重来）。
 *
 * @author yijiu2025
 * @since 2026-12-20
 */
import type { VaultBlock, VaultFieldSchema, VaultFileSlot } from '@/api/types';

/** 生成规范参考格式里剔除的预览专用保留键（与后端 RESERVED_SAMPLE_KEYS 一致） */
const RESERVED_SAMPLE_KEYS = ['files', 'item'];

/**
 * field_schema → 紧凑字段清单（与后端 describeSchema 同口径）
 * 形如：`prompt:string(必填,<=8000), tech:array<string>(<=20), ratios:object`
 */
function describeSchema(fieldSchema: VaultFieldSchema[] = []): string {
  if (!Array.isArray(fieldSchema) || !fieldSchema.length) return '';
  const parts: string[] = [];
  for (const f of fieldSchema) {
    if (!f || typeof f.key !== 'string' || !f.key) continue;
    let type = String(f.type || 'string');
    if (type === 'array' && f.itemType) type = `array<${f.itemType}>`;
    const flags: string[] = [];
    if (f.required) flags.push('必填');
    const loose = f as VaultFieldSchema & { maxLength?: number };
    const max = Number(loose.maxLength || f.maxItems);
    if (Number.isFinite(max) && max > 0) flags.push(`<=${max}`);
    if (Array.isArray(f.values) && f.values.length) flags.push(`枚举:${f.values.join('|')}`);
    parts.push(`${f.key}:${type}${flags.length ? `(${flags.join(',')})` : ''}`);
  }
  return parts.join(', ');
}

/**
 * 文件槽位 → 一行摘要
 * 形如：`图片 / 动图（media-image，image/*，可多张）；视频（media-video，video/*，可多张）`
 */
function describeFileSlots(fileSlots: VaultFileSlot[] = []): string {
  if (!Array.isArray(fileSlots) || !fileSlots.length) return '';
  return fileSlots
    .filter(slot => slot && (slot.slot || slot.role))
    .map(slot => {
      const label = String(slot.label || slot.slot || slot.role || '').trim();
      const role = String(slot.role || slot.slot || '').trim();
      const mime = Array.isArray(slot.mimes) && slot.mimes.length ? slot.mimes.join('、') : String(slot.accept || '*/*');
      const count = slot.multiple ? '可多张' : '单张';
      const required = slot.required ? '，必填' : '';
      return `${label}（role=${role}，${mime}，${count}${required}）`;
    })
    .join('；');
}

/**
 * 取用于参考格式的样例对象（剔除未声明的预览保留键；与后端 sampleForReference 同口径）
 */
function sampleForReference(
  sampleValues: Record<string, unknown> | null | undefined,
  fieldSchema: VaultFieldSchema[] = []
): Record<string, unknown> | null {
  if (!sampleValues || typeof sampleValues !== 'object' || Array.isArray(sampleValues)) return null;
  const declared = new Set((fieldSchema ?? []).map(field => field?.key).filter(Boolean));
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(sampleValues)) {
    if (RESERVED_SAMPLE_KEYS.includes(key) && !declared.has(key)) continue;
    out[key] = value;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * 拼装单个积木的生成规范（与后端 buildGenerationSpec 同口径 + 文件槽位摘要）
 *
 * @param block 积木定义（specPrompt / fieldSchema / sampleValues / fileSlots）
 * @returns 生成规范；无内容时返回空串
 */
function buildBlockSpec(block: VaultBlock | null | undefined): string {
  if (!block) return '';
  const parts: string[] = [];
  const specPrompt = typeof block.specPrompt === 'string' ? block.specPrompt.trim() : '';
  if (specPrompt) parts.push(specPrompt);
  const schemaText = describeSchema(block.fieldSchema);
  if (schemaText) parts.push(`输出字段：${schemaText}`);
  const slotsText = describeFileSlots(block.fileSlots);
  if (slotsText) parts.push(`文件槽位：${slotsText}`);
  const sample = sampleForReference(block.sampleValues, block.fieldSchema);
  if (sample) {
    try {
      parts.push(`参考格式：${JSON.stringify(sample)}`);
    } catch {
      // 循环引用等异常 JSON：跳过样例，不影响语义段与结构段
    }
  }
  return parts.join('\n');
}

/**
 * 把模板绑定的积木按顺序合并成一份 aiPrompt 草稿
 *
 * 每块积木一段：`【名称 · code】` + 该积木的生成规范；块与块之间空行分隔。
 * 作者在模板编辑弹窗点击「从积木契约生成」时得到这份文本，可自由修改。
 *
 * @param blocks 已按模板编排顺序排好的积木定义（调用方过滤 enabled / 排序）
 * @returns 合并后的提示词文本；无任何积木内容时返回空串
 */
function composeTemplateAiPrompt(blocks: Array<VaultBlock | null | undefined>): string {
  const sections: string[] = [];
  for (const block of blocks ?? []) {
    if (!block) continue;
    const spec = buildBlockSpec(block);
    if (!spec) continue;
    const name = String(block.name || block.code || '').trim();
    const code = String(block.code || '').trim();
    const title = name && code && name !== code ? `${name} · ${code}` : name || code;
    sections.push(title ? `【${title}】\n${spec}` : spec);
  }
  return sections.join('\n\n');
}

export { describeSchema, describeFileSlots, buildBlockSpec, composeTemplateAiPrompt };
