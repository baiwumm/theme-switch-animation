#!/usr/bin/env node
/**
 * PR changeset 覆盖门禁（P1-01）。
 *
 * 判定口径（纯逻辑在 scripts/lib/changeset-coverage.mjs，单测覆盖）：
 * - 用户可见 = `git diff <merge-base>...HEAD` 里存在非豁免路径；`README.md`（随包发布）、根 `package.json`、
 *   `packages/**` 与 `tsup.config.ts`（产物形状）都算可见。
 * - 必须在本 PR 相对 merge-base **新增** `.changeset/*.md` 条目，且至少一条声明根包
 *   `theme-switch-animation` 的 major / minor / patch 发布；main 上已攒批的待消费条目只服务它所属的
 *   那次改动，不能被后续无条目 PR 反复借用。
 * - 自动豁免：纯豁免路径改动、`changeset:skip` 标签、同仓库 `changeset-release/` 分支、以及 `changeset version`
 *   发版消费提交（删除 `.changeset/*.md` 且根包版本号严格提升）——支持发版 commit 放进普通聚合分支合入。
 * - 非豁免通过分支再跑 `changeset status --since=<base>` 校验本 PR 新增条目的 frontmatter 与包名可解析
 *   （注意：changesets v3.2 对 `packages/*` 这类 private 子包改动会因 `privatePackages.version=false`
 *   不把包变更算作 versionable，故不能用 `status` 单独替代上面的可见改动判定）。
 *
 * 用法：node scripts/check-changeset-coverage.mjs [--base origin/main]
 * 环境：PR_LABELS（逗号分隔）、GITHUB_HEAD_REF（分支名）、PR_SAME_REPOSITORY（true/false）。
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { evaluateChangesetCoverage, isTopLevelChangeset, parseNameStatus } from './lib/changeset-coverage.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function argValue(name, fallback) {
  const index = process.argv.indexOf(name)
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback
}

function git(args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
}

function readRootVersion(ref) {
  try {
    return JSON.parse(git(['show', `${ref}:package.json`])).version ?? null
  } catch {
    return null
  }
}

function readRootPackageName(ref) {
  try {
    return JSON.parse(git(['show', `${ref}:package.json`])).name ?? null
  } catch {
    return null
  }
}

function log(message) {
  console.log(`[changeset] ${message}`)
}

const base = argValue('--base', 'origin/main')
const labels = (process.env.PR_LABELS ?? '').split(',').map((label) => label.trim()).filter(Boolean)
const headRef = process.env.GITHUB_HEAD_REF ?? ''
const sameRepository = process.env.PR_SAME_REPOSITORY === 'true'

let mergeBase
try {
  mergeBase = git(['merge-base', base, 'HEAD'])
} catch {
  console.error(`[changeset] 无法计算 ${base} 与 HEAD 的 merge-base——确认基线分支已 fetch（fetch-depth: 0）`)
  process.exit(1)
}

let changes
try {
  const raw = git(['diff', '--name-status', `${mergeBase}...HEAD`])
  changes = parseNameStatus(raw)
} catch {
  console.error(`[changeset] 读取 ${mergeBase}...HEAD 差异失败`)
  process.exit(1)
}

const result = evaluateChangesetCoverage({
  changes,
  baseVersion: readRootVersion(mergeBase),
  headVersion: readRootVersion('HEAD'),
  labels,
  headRef,
  sameRepository,
  changesetContents: Object.fromEntries(
    changes
      .filter((entry) => entry.status === 'A' && isTopLevelChangeset(entry.path))
      .map((entry) => {
        try {
          return [entry.path, git(['show', `HEAD:${entry.path}`])]
        } catch {
          return [entry.path, '']
        }
      }),
  ),
  rootPackageName: readRootPackageName('HEAD') ?? 'theme-switch-animation',
})

if (!result.ok) {
  console.error(`[changeset] ${result.message}：`)
  for (const file of result.visible) console.error(`  - ${file}`)
  console.error('')
  console.error('修复：本地跑 `pnpm changeset`（选根包 theme-switch-animation 与 patch / minor，按 0.x 语义）生成条目后提交；')
  console.error('纯文档 / CI / 试验场 / 脚本变更本应自动跳过；仅依赖升级等无需发版的情况可在 PR 打 `changeset:skip` 标签')
  console.error('（打/撤标签会自动重跑本 job，理由请写进 PR 描述；若仅修改了 PR 描述文字，GitHub 不会自动重跑，需手动 rerun 或再推提交）。')
  process.exit(1)
}

if (result.code !== 'covered') {
  log(result.message)
  process.exit(0)
}

// 条目存在也要能用：格式错误（缺 frontmatter、未知包名）留给 CLI 提前暴露。
// 直接跑 CLI 的 bin.js：Windows 上 `pnpm.cmd` 经 shell 拼接有注入面（DEP0190），而
// `execFileSync('pnpm')` 又受 .cmd 限制；node + bin.js 两平台同一条路径，无 shell。
const binPath = fileURLToPath(import.meta.resolve('@changesets/cli/bin.js'))
const status = spawnSync(process.execPath, [binPath, 'status', `--since=${base}`], {
  cwd: root,
  stdio: 'inherit',
})
if (status.status !== 0) {
  console.error('[changeset] `changeset status` 未通过——检查本 PR 新增 .changeset/*.md 的 frontmatter 与包名')
  process.exit(1)
}

log(`${result.message}（${result.addedChangesets.join(', ')}）`)
