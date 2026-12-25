import { describe, expect, it } from 'vitest'

import {
  evaluateChangesetCoverage,
  isExemptFile,
  parseNameStatus,
} from './changeset-coverage.mjs'

const A_CS = { status: 'A', path: '.changeset/tidy-tigers-sing.md' }

describe('changeset-coverage（P1-01 覆盖门禁判定口径）', () => {
  it('豁免面与可见面：tsup.config.ts 属可见，docs/playgrounds/scripts 与工程配置豁免', () => {
    expect(isExemptFile('tsup.config.ts')).toBe(false)
    expect(isExemptFile('packages/core/src/types.ts')).toBe(false)
    expect(isExemptFile('package.json')).toBe(false)
    expect(isExemptFile('README.md')).toBe(false)
    expect(isExemptFile('docs/requirements.md')).toBe(true)
    expect(isExemptFile('apps/docs/app/page.tsx')).toBe(true)
    expect(isExemptFile('playgrounds/vue/src/App.vue')).toBe(true)
    expect(isExemptFile('scripts/verify-package.mjs')).toBe(true)
    expect(isExemptFile('.github/workflows/ci.yml')).toBe(true)
    expect(isExemptFile('eslint.config.js')).toBe(true)
    expect(isExemptFile('pnpm-lock.yaml')).toBe(true)
  })

  it('核心回归：base 已有 9 条未消费条目，本 PR 改 packages/** 零新增必须拒绝（不能借继承条目抵扣）', () => {
    const result = evaluateChangesetCoverage({
      changes: [{ status: 'M', path: 'packages/core/src/types.ts' }],
      baseVersion: '0.8.0',
      headVersion: '0.8.0',
    })
    expect(result.ok).toBe(false)
    expect(result.code).toBe('missing-new-changeset')
    expect(result.visible).toEqual(['packages/core/src/types.ts'])
  })

  it('只改 tsup.config.ts 且无新增 changeset 必须拒绝（不允许豁免 tsup 构建形状变更）', () => {
    const result = evaluateChangesetCoverage({
      changes: [{ status: 'M', path: 'tsup.config.ts' }],
      baseVersion: '0.8.0',
      headVersion: '0.8.0',
    })
    expect(result.ok).toBe(false)
    expect(result.code).toBe('missing-new-changeset')
  })

  it('新增顶层 changeset 后通过；修改/重命名旧条目不算新增', () => {
    const pass = evaluateChangesetCoverage({
      changes: [{ status: 'M', path: 'packages/core/src/types.ts' }, A_CS],
      baseVersion: '0.8.0',
      headVersion: '0.8.0',
    })
    expect(pass.ok).toBe(true)
    expect(pass.code).toBe('covered')
    expect(pass.addedChangesets).toEqual(['.changeset/tidy-tigers-sing.md'])

    const modifyOldOnly = evaluateChangesetCoverage({
      changes: [{ status: 'M', path: 'packages/core/src/types.ts' }, { status: 'M', path: '.changeset/old-entry.md' }],
      baseVersion: '0.8.0',
      headVersion: '0.8.0',
    })
    expect(modifyOldOnly.ok).toBe(false)
  })

  it('README.md、.changeset/ 目录配置变更不算有效条目；只改豁免路径自动通过', () => {
    const readmeOnly = evaluateChangesetCoverage({
      changes: [{ status: 'A', path: '.changeset/README.md' }],
      baseVersion: '0.8.0',
      headVersion: '0.8.0',
    })
    expect(readmeOnly.ok).toBe(true)
    expect(readmeOnly.code).toBe('exempt-only')

    const docsOnly = evaluateChangesetCoverage({
      changes: [
        { status: 'M', path: 'docs/requirements.md' },
        { status: 'M', path: 'scripts/check-changeset-coverage.mjs' },
        { status: 'M', path: '.github/workflows/ci.yml' },
      ],
      baseVersion: '0.8.0',
      headVersion: '0.8.0',
    })
    expect(docsOnly.ok).toBe(true)
    expect(docsOnly.code).toBe('exempt-only')
  })

  it('重命名检测：把可见源码改名进豁免目录仍算触碰可见旧路径', () => {
    const result = evaluateChangesetCoverage({
      changes: [{ status: 'R', path: 'docs/archive/types.ts', oldPath: 'packages/core/src/types.ts' }],
      baseVersion: '0.8.0',
      headVersion: '0.8.0',
    })
    expect(result.visible).toContain('packages/core/src/types.ts')
    expect(result.ok).toBe(false)
  })

  it('发版消费提交（删除已消费条目 + 根包版本严格提升）自动豁免，支持普通聚合分支', () => {
    const consumed = evaluateChangesetCoverage({
      changes: [
        { status: 'D', path: '.changeset/circle-blur-end-coverage.md' },
        { status: 'D', path: '.changeset/tidy-tigers-sing.md' },
        { status: 'M', path: 'package.json' },
        { status: 'M', path: 'CHANGELOG.md' },
      ],
      baseVersion: '0.8.0',
      headVersion: '0.9.0',
      headRef: 'chore/release-0.9.0',
    })
    expect(consumed.ok).toBe(true)
    expect(consumed.code).toBe('version-consumed')

    // 防绕过：只删条目但不提升版本号，不算发版消费
    const fakeDelete = evaluateChangesetCoverage({
      changes: [
        { status: 'D', path: '.changeset/old-entry.md' },
        { status: 'M', path: 'packages/core/src/types.ts' },
      ],
      baseVersion: '0.8.0',
      headVersion: '0.8.0',
    })
    expect(fakeDelete.ok).toBe(false)

    // 防绕过：只 bump 版本号但没有任何 changeset 删除，不算发版消费
    const fakeBump = evaluateChangesetCoverage({
      changes: [{ status: 'M', path: 'package.json' }],
      baseVersion: '0.8.0',
      headVersion: '0.9.0',
    })
    expect(fakeBump.ok).toBe(false)
  })

  it('changeset:skip 标签与 changeset-release/* 分支保留豁免', () => {
    const byLabel = evaluateChangesetCoverage({
      changes: [{ status: 'M', path: 'package.json' }],
      baseVersion: '0.8.0',
      headVersion: '0.8.0',
      labels: ['dependencies', 'changeset:skip'],
    })
    expect(byLabel.ok).toBe(true)
    expect(byLabel.code).toBe('label-skip')

    const byBranch = evaluateChangesetCoverage({
      changes: [{ status: 'M', path: 'package.json' }],
      baseVersion: '0.8.0',
      headVersion: '0.9.0',
      headRef: 'changeset-release/0.9.0',
    })
    expect(byBranch.ok).toBe(true)
    expect(byBranch.code).toBe('release-branch')
  })

  it('parseNameStatus 解析 A/M/D 与 R100 行，兼容 CRLF 与空行', () => {
    const parsed = parseNameStatus('A\t.changeset/a.md\r\nM\tpackages/core/src/types.ts\nD\t.changeset/b.md\nR100\told.ts\tnew.ts\n')
    expect(parsed).toHaveLength(4)
    expect(parsed[0]).toEqual({ status: 'A', path: '.changeset/a.md' })
    expect(parsed[2]).toEqual({ status: 'D', path: '.changeset/b.md' })
    expect(parsed[3]).toEqual({ status: 'R', path: 'new.ts', oldPath: 'old.ts' })
  })
})
