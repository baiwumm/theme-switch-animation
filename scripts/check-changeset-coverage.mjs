/**
 * PR changeset 覆盖门禁（P1-01）。
 *
 * 为什么需要：changesets 只在 `changeset version` 时才把差异写成版本号；`main` 上曾出现
 * 「新增公开类型但没有 changeset」。而 `changeset status` 在**没有待消费条目时也 exit 0**
 * （2026-12-22 审计 §6.1；本轮实测 v3.2.0 空输出、退出码 0），单靠它无法当门禁。因此这里
 * 先判「有用户可见改动却零待消费 changeset」，再跑 `changeset status` 校验条目本身可解析。
 *
 * 判定口径：
 * - 用户可见 = `git diff base...HEAD` 里存在非豁免路径。豁免面 = 不进 npm 产物的文档 / CI /
 *   试验场 / 验证脚本 / 工程配置；`README.md`（随包发布）、`package.json`（exports / files）、
 *   `packages/**` 与 `tsup.config.ts`（产物形状）都算可见。
 * - 纯文档 / CI 变更自动跳过；发版 PR（`changeset version` 已把条目消费成 CHANGELOG 与
 *   version）与仅依赖升级的 PR 用 `changeset:skip` 标签豁免，标签理由写进 PR 描述。
 *   发版 PR 的 changeset 在 version 提交里已被消费，若不放行，聚合发版 PR 必然红。
 *
 * 用法：node scripts/check-changeset-coverage.mjs [--base origin/main]
 * 环境：PR_LABELS（逗号分隔）、GITHUB_HEAD_REF（分支名）。
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// 这些路径只影响开发 / 文档 / 验证，不进 npm tarball（tarball = dist + README + LICENSE）。
const EXEMPT_PREFIXES = [
  '.changeset/', // 版本意图与配置本身
  '.github/', // CI、issue 模板、发布 workflow
  'docs/', // 活文档与归档（含中文 README：刻意放在 docs/ 以免 npm 误当包页 readme）
  'apps/docs/', // 文档站（静态导出，不进包）
  'playgrounds/', // 五个实机试验场（不进包）
  'scripts/', // 验证 / 门禁 / 构建后处理脚本（不进包）
  'assets/', // README 宣发截图（不进包）
]
const EXEMPT_FILES = new Set([
  'AGENTS.md',
  'CONTRIBUTING.md',
  'CODE_OF_CONDUCT.md',
  'SECURITY.md',
  'LICENSE',
  '.gitattributes',
  '.gitignore',
  '.npmrc',
  'eslint.config.js',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.json',
  'tsconfig.node.json',
  'tsup.config.ts',
  'vitest.config.ts',
  'vitest.setup.ts',
])

function argValue(name, fallback) {
  const index = process.argv.indexOf(name)
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback
}

const base = argValue('--base', 'origin/main')
const labels = (process.env.PR_LABELS ?? '').split(',').map((label) => label.trim())
const headRef = process.env.GITHUB_HEAD_REF ?? ''

function log(message) {
  console.log(`[changeset] ${message}`)
}

if (labels.includes('changeset:skip')) {
  log('PR 带 changeset:skip 标签，跳过门禁（请在 PR 描述里写明豁免理由）')
  process.exit(0)
}
if (headRef.startsWith('changeset-release/')) {
  log(`发版分支 ${headRef}：changeset 已在 version 提交里消费，跳过`)
  process.exit(0)
}

let changed = []
try {
  changed = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { cwd: root, encoding: 'utf8' })
    .trim()
    .split('\n')
    .filter(Boolean)
} catch {
  console.error(`[changeset] 读取 ${base}...HEAD 差异失败——确认基线分支已 fetch（fetch-depth: 0）`)
  process.exit(1)
}

const isExempt = (file) =>
  EXEMPT_FILES.has(file) || EXEMPT_PREFIXES.some((prefix) => file === prefix.slice(0, -1) || file.startsWith(prefix))
const visible = changed.filter((file) => !isExempt(file))

if (visible.length === 0) {
  log(`本 PR 只改豁免路径（${changed.length} 个文件，文档 / CI / 试验场 / 脚本），无需 changeset`)
  process.exit(0)
}

const pending = readdirSync(resolve(root, '.changeset')).filter((file) => file.endsWith('.md') && file !== 'README.md')
if (pending.length === 0) {
  console.error('[changeset] 检测到用户可见改动，但 .changeset/ 没有待消费条目：')
  for (const file of visible) console.error(`  - ${file}`)
  console.error('')
  console.error('修复：本地跑 `pnpm changeset`（选 patch / minor，按 0.x 语义）生成条目后提交；')
  console.error('纯文档 / CI 变更本应自动跳过，若路径判定有漏，请在 PR 描述说明后打 `changeset:skip` 标签。')
  process.exit(1)
}

// 条目存在也要能用：格式错误（缺 frontmatter、未知包名）留给这里提前暴露。
// 直接跑 CLI 的 bin.js：Windows 上 `pnpm.cmd` 经 shell 拼接有注入面（DEP0190），而
// `execFileSync('pnpm')` 又受 .cmd 限制；node + bin.js 两平台同一条路径，无 shell。
const binPath = fileURLToPath(import.meta.resolve('@changesets/cli/bin.js'))
const status = spawnSync(process.execPath, [binPath, 'status', `--since=${base}`], {
  cwd: root,
  stdio: 'inherit',
})
if (status.status !== 0) {
  console.error('[changeset] `changeset status` 未通过——检查 .changeset/*.md 的 frontmatter 与包名')
  process.exit(1)
}

log(`覆盖通过：${visible.length} 个可见文件对应 ${pending.length} 条待消费 changeset（${pending.join(', ')}）`)