// @ts-check
/**
 * PR changeset 覆盖门禁的纯判定层（P1-01；与 CLI 壳 check-changeset-coverage.mjs 分离便于 vitest 回归）。
 *
 * 为什么判「相对 merge-base 新增的 .changeset/*.md」而不是目录现存条目数：
 * 仓库 main 上会长期攒批保留未消费 changeset。若只看目录非空，任何后续 PR 不改 changeset 也能
 * 借 main 继承的旧条目通过（2026-12-25 验收实测：main 有 9 条时改 packages/core/src/types.ts
 * 零新增照样 exit 0）。同理，官方 `changeset status --since` 对本仓库也不够：
 * packages/* 均为 private 子包（发布物是根包 tsup 汇总产物），changesets 的 getChangedPackagesSinceRef
 * 把 packages/core/** 归给私有子包后按 privatePackages.version=false 跳过，因此改动 packages/core
 * 在它眼里不属于「versionable 包变更」。所以可见文件口径由本文件自行维护，CLI 只用来校验条目格式。
 */

import { parseChangesetFile } from '@changesets/parse'

export const EXEMPT_PREFIXES = [
  '.changeset/', // 版本意图与配置本身
  '.github/', // CI、issue 模板、发布 workflow
  'docs/', // 活文档与归档（含中文 README：刻意放在 docs/ 以免 npm 误当包页 readme）
  'apps/docs/', // 文档站（静态导出，不进包）
  'playgrounds/', // 五个实机试验场（不进包）
  'scripts/', // 验证 / 门禁 / 文档脚本（不进包；发布产物脚本见下方显式集合）
  'assets/', // README 宣发截图（不进包）
]

export const EXEMPT_FILES = new Set([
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
  'vitest.config.ts',
  'vitest.setup.ts',
  // 注意：tsup.config.ts 决定 npm 发布产物的形状（dist 入口 / 外部依赖 / dts），刻意【不】豁免，
  // 与文件头注释、README/AGENTS 及 requirements §9-13 的「可见改动」口径一致。
])

/** postbuild 会把这里列出的脚本产物复制进发布目录 dist/，不能随 scripts/ 前缀整体豁免。 */
export const PUBLISH_IMPACTING_SCRIPT_FILES = new Set([
  'scripts/copy-nuxt-runtime.mjs',
])

/** @param {string} file */
export function isExemptFile(file) {
  if (PUBLISH_IMPACTING_SCRIPT_FILES.has(file)) return false
  return (
    EXEMPT_FILES.has(file) ||
    EXEMPT_PREFIXES.some((prefix) => file === prefix.slice(0, -1) || file.startsWith(prefix))
  )
}

/** 顶层 changeset 条目路径（排除 .changeset/README.md 与子目录如 pre/） */
export function isTopLevelChangeset(file) {
  return /^\.changeset\/[^/]+\.md$/.test(file) && file !== '.changeset/README.md'
}

/**
 * 解析 `git diff --name-status` 输出（兼容 A / M / D / T 与 R100 重命名双路径）。
 * @param {string} text
 * @returns {{ status: string, path: string, oldPath?: string }[]}
 */
export function parseNameStatus(text) {
  const out = []
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue
    const parts = line.split('\t')
    const status = parts[0].slice(0, 1)
    if (status === 'R' || status === 'C') {
      // 重命名：新路径是本次变更后的位置；旧路径若属可见文件也必须保留检查（把 packages/a.ts 改名到 docs/ 不能逃过门禁）
      out.push({ status, path: parts[2] ?? '', oldPath: parts[1] ?? '' })
    } else if (parts[1]) {
      out.push({ status, path: parts[1] })
    }
  }
  return out
}

/**
 * 比较 semver x.y.z（忽略预发布后缀），a > b 返回正数，相等 0，a < b 负数；无法解析返回 0。
 * @param {string} a @param {string} b
 */
function compareSemver(a, b) {
  const pa = String(a).replace(/^v/, '').split('-')[0].split('.').map((n) => Number.parseInt(n, 10))
  const pb = String(b).replace(/^v/, '').split('-')[0].split('.').map((n) => Number.parseInt(n, 10))
  if (pa.some(Number.isNaN) || pb.some(Number.isNaN) || pa.length < 3 || pb.length < 3) return 0
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i]
  }
  return 0
}

/**
 * @param {object} input
 * @param {{ status: string, path: string, oldPath?: string }[]} input.changes
 * @param {string | null} input.baseVersion  merge-base 处根 package.json version
 * @param {string | null} input.headVersion  HEAD 处根 package.json version
 * @param {string[]} [input.labels]
 * @param {string} [input.headRef]
 * @param {boolean} [input.sameRepository]
 * @param {Record<string, string>} [input.changesetContents]
 * @param {string} [input.rootPackageName]
 * @returns {{ ok: boolean, code: string, message: string, visible: string[], addedChangesets: string[] }}
 */
export function evaluateChangesetCoverage({
  changes,
  baseVersion,
  headVersion,
  labels = [],
  headRef = '',
  sameRepository = false,
  changesetContents = {},
  rootPackageName = 'theme-switch-animation',
}) {
  /** @type {string[]} */
  const visiblePaths = []
  for (const entry of changes) {
    if (!isExemptFile(entry.path)) visiblePaths.push(entry.path)
    if (entry.oldPath && !isExemptFile(entry.oldPath)) visiblePaths.push(entry.oldPath)
  }
  const visible = [...new Set(visiblePaths)].sort()
  const addedChangesets = changes
    .filter((entry) => entry.status === 'A' && isTopLevelChangeset(entry.path))
    .map((entry) => entry.path)

  if (labels.includes('changeset:skip')) {
    return {
      ok: true,
      code: 'label-skip',
      message: 'PR 带 changeset:skip 标签，跳过门禁（请在 PR 描述里写明豁免理由）',
      visible,
      addedChangesets,
    }
  }

  if (sameRepository && headRef.startsWith('changeset-release/')) {
    return {
      ok: true,
      code: 'release-branch',
      message: `发版分支 ${headRef}：按 changeset-release 约定跳过`,
      visible,
      addedChangesets,
    }
  }

  // 聚合分支发版消费：`changeset version` 会把本批 .changeset/*.md 删除（D），同时把根包 version 与
  // CHANGELOG.md 更新。当前仓库约定发版 commit 放在普通聚合分支里与内容批一起合，不能指望分支名前缀；
  // 且消费后目录已空、`changeset status --since` 必报无条目，因此识别「删除条目 + 版本号严格提升」后
  // 直接豁免，不再要求打 changeset:skip 标签。
  const deletedChangesets = changes.filter((entry) => entry.status === 'D' && isTopLevelChangeset(entry.path))
  if (
    deletedChangesets.length > 0 &&
    baseVersion !== null &&
    headVersion !== null &&
    compareSemver(headVersion, baseVersion) > 0
  ) {
    return {
      ok: true,
      code: 'version-consumed',
      message: `发版消费提交（删除 ${deletedChangesets.length} 条已消费条目，版本 ${baseVersion} → ${headVersion}），跳过新增 changeset 要求`,
      visible,
      addedChangesets,
    }
  }

  if (visible.length === 0) {
    return {
      ok: true,
      code: 'exempt-only',
      message: `本 PR 只改豁免路径（${changes.length} 个文件变更，文档 / CI / 试验场 / 验证脚本 / 工程配置），无需 changeset`,
      visible,
      addedChangesets,
    }
  }

  if (addedChangesets.length === 0) {
    return {
      ok: false,
      code: 'missing-new-changeset',
      message: `检测到 ${visible.length} 个用户可见改动，但本 PR 相对 base 未新增任何 .changeset/*.md 条目（base 上已有的待消费条目不能抵扣后续 PR）`,
      visible,
      addedChangesets,
    }
  }

  let hasRootRelease = false
  for (const path of addedChangesets) {
    let parsed
    try {
      const contents = changesetContents[path]
      if (typeof contents !== 'string') throw new Error('缺少 HEAD 中的 changeset 内容')
      parsed = parseChangesetFile(contents)
    } catch (error) {
      return {
        ok: false,
        code: 'invalid-changeset',
        message: `新增 changeset ${path} 无法解析：${error instanceof Error ? error.message : String(error)}`,
        visible,
        addedChangesets,
      }
    }
    if (parsed.releases.some((release) => release.name === rootPackageName && ['major', 'minor', 'patch'].includes(release.type))) {
      hasRootRelease = true
    }
  }

  if (!hasRootRelease) {
    return {
      ok: false,
      code: 'missing-root-changeset',
      message: `检测到 ${visible.length} 个用户可见改动，但新增 changeset 未声明根包 ${rootPackageName} 的 major / minor / patch 发布；私有包、空 frontmatter 与 none 不抵扣门禁`,
      visible,
      addedChangesets,
    }
  }

  return {
    ok: true,
    code: 'covered',
    message: `覆盖通过：${visible.length} 个可见文件对应本 PR 新增 ${addedChangesets.length} 条 changeset`,
    visible,
    addedChangesets,
  }
}
