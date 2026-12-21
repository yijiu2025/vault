/**
 * 藏宝阁（vault）资源消费提示词生成器
 *
 * 读者是**拿到资源 id 的外部 AI**：给它一段自包含说明 + 具体 publicId，
 * 它就能自己调 API 读详情、取文件、判断每个文件的用途并使用/复刻资源。
 * 与 `ingest-guide.js`（入库规范）同一模式：正文单一来源，可整段复制。
 *
 * 正文由 item.service#buildAiPrompt 动态拼装调用：
 *   · `baseUrl` 来自请求 host（接口根，见 guide.js#resolveBaseUrl 同口径）；
 *   · `item` / `template` / `blockDocs` 来自 DB 当前值，不落缓存。
 *
 * 约束：
 *   1. 正文不出现仓库路径与内部实现名词；
 *   2. 出现接口就给可执行的调用形态（响应信封、字段路径、相对 URL 拼法都要写准）；
 *   3. 积木说明逐条来自积木定义的 specPrompt + fieldSchema/fileSlots 摘要。
 *
 * @author yijiu2025
 * @since 2026-12-19
 */

/**
 * 生成单个积位的说明段（specPrompt 优先，缺省回落到字段/槽位摘要）
 * @param {{code: string, name: string, specPrompt?: string, fieldSchema?: object[], fileSlots?: object[]}} block 积木定义
 * @returns {string} 该积木的说明（多行）
 */
function describeBlock(block) {
  const lines = [`- 【${block.name}】(${block.code})`];
  const spec = String(block.specPrompt || '').trim();
  if (spec) {
    for (const line of spec.split('\n')) lines.push(`  ${line.trim()}`.trimEnd());
    return lines.join('\n');
  }
  const fields = Array.isArray(block.fieldSchema) ? block.fieldSchema : [];
  for (const field of fields) {
    const req = field?.required ? '必填' : '可选';
    lines.push(`  - 字段 ${field.key}（${field.label || field.key}，${field.type || 'string'}，${req}）`);
  }
  const slots = Array.isArray(block.fileSlots) ? block.fileSlots : [];
  for (const slot of slots) {
    const role = String(slot?.role || '').trim();
    const mimes = Array.isArray(slot?.mimes) && slot.mimes.length ? `，接受 ${slot.mimes.join('/')}` : '';
    const custom = slot?.allowCustomRoles === true ? '，允许自定义 role' : '';
    if (role) lines.push(`  - 文件槽 ${slot.slot || role}：role=${role}${mimes}${custom}`);
    else if (custom) lines.push(`  - 文件槽 ${slot.slot || '（未命名）'}：允许自定义 role${mimes}`);
  }
  if (lines.length === 1) lines.push('  （该积木没有额外说明，数据见条目详情 blocks[].other）');
  return lines.join('\n');
}

/**
 * 生成资源消费提示词全文
 * @param {{baseUrl: string, item: object, template: object|null, blockDocs: object[]}} params
 *   baseUrl 接口根（形如 https://host/api/vault/v1）；item 条目视图；template 模板行；blockDocs 模板绑定积木的定义列表
 * @returns {string} Markdown 文本
 */
function buildResourcePrompt({ baseUrl, item, template, blockDocs }) {
  const L = [];
  const push = (...xs) => xs.forEach(x => L.push(x));
  const base = String(baseUrl || '').replace(/\/+$/, '');
  const origin = base.endsWith('/api/vault/v1') ? base.slice(0, -'/api/vault/v1'.length) : base;
  const pid = encodeURIComponent(item.publicId);

  push(
    '你是资源使用助手，请按以下说明自助获取并使用该藏宝阁资源。',
    '',
    `当前资源 ID 为：${item.publicId}`,
    `资源详情 API：GET ${base}/items/${pid}`,
    '  （响应信封为 { code, message, data }，条目本体在 data.item：',
    '    title / summary / tags / visibility / coverType / blocks[] / files[] / permissions。',
    '    blocks[] 每项含 code / name / other / files[]（槽位引用，只有 role/index/name/mime/size/sha256）；',
    '    files[] 每项含 role / index / name / mime / size / sha256 / url）',
    `文件下载 API：GET ${base}/items/${pid}/files/{role}?i=<序号>`,
    '  （同一个 role 可有多张，i 从 0 起，0 是主文件；响应即文件流）',
    '认证方式：请求头 Authorization: Bearer <个人访问令牌>',
    '  （在账号中心「账号与安全」创建个人访问令牌：应用作用域选 vault，按需勾选具体权限如 vault:item:read / vault:item:write；',
    '    默认作用域 admin 的令牌不能访问 vault。令牌只放请求头，不要写进 URL 或分享给他人）',
    '权限说明：令牌权限是所属账号在该应用下权限的子集（只能收窄、不能提权）；读按条目的 visibility 分层',
    '  （public 所有登录用户可读；vip_only 需高级会员；admin_only 需管理员）；',
    '  修改 / 上传 / 删除文件需令牌所属账号具备对应写权限，且是该条目的创作者或管理员。',
    '使用方法：',
    '  1) 先调详情 API 读懂 title / summary / tags 与 blocks[].other，判断是否匹配需求；',
    '  2) 按 files[].role 与 mime 判断每个文件用途；下载用文件下载 API，或直接用 files[].url',
    `     （files[].url 是相对路径，需在前面拼上 API 源地址 ${origin}，并同样带 Authorization 请求头）；`,
    `  3) 仅在用户明确要求修改且令牌有写权限时调 PATCH ${base}/items/${pid}：只传要改的字段，`,
    '     blocks 传了才按 blockCode 局部更新，不会清空未传入的积木位。',
    ''
  );

  const templateName = template?.name || template?.code || '';
  if (templateName) {
    push(`本资源所属模板「${templateName}」的积木说明：`);
    const docs = Array.isArray(blockDocs) ? blockDocs : [];
    if (docs.length === 0) push('- （该模板没有绑定积木，全部信息在条目详情的 title/summary/tags 里）');
    else {
      for (const doc of docs) push(describeBlock(doc));
      push('使用建议：先读内容头判断是否匹配需求；需要现成提示词时直接取「提示词积木」的 prompt 原文；需要查看效果/复用素材时再下载对应 role 的文件。');
    }
  }

  return L.join('\n').trimEnd();
}

const resourceGuide = { buildResourcePrompt };
export { buildResourcePrompt, describeBlock };
export default resourceGuide;
