# Changesets

本目录由 [`@changesets/cli`](https://changesets.dev) 管理版本与 CHANGELOG。

- 只有根包 `theme-switch-animation` 会被发布；`packages/*` 下的私有包（如 `@theme-switch-animation/core`）
  不参与版本号与 tag（`privatePackages.version = false`）。
- 提交带有用户可见变更的 PR 时，运行 `pnpm changeset` 生成一条 changeset 描述。
- PR 门禁要求新增条目明确选择根包 `theme-switch-animation` 的 `major` / `minor` / `patch`；
  只声明私有内部包、空 frontmatter 或 `none` 不能替代根包发布声明。
- **PR 门禁**（2026-12-24 起，`.github/workflows/ci.yml` 的 `changeset coverage` job）：
  `scripts/check-changeset-coverage.mjs` 判断改动是否触碰 npm 产物；只改文档 / CI / 试验场 /
  脚本 / 工程配置时自动跳过（`scripts/copy-nuxt-runtime.mjs` 会生成发布产物，属例外）。
  同仓库发版分支与仅依赖升级的 PR
  打 `changeset:skip` 标签豁免，理由写进 PR 描述。`changeset status` 在零条目时也 exit 0，
  所以不能只靠它当门禁。
- 发布流程（v0.2.0 起：tag 触发 CI 发包，见 `.github/workflows/release.yml`）：
  1. `pnpm changeset version` 消费 changeset，写 `package.json` 的 version 与 CHANGELOG；
  2. 发版 commit **走 PR 合进 `main`**（`main` 已开分支保护，2026-11-23）；
  3. 合并后在 `main` 顶端打轻量 tag：`git tag v0.x.x && git push origin v0.x.x`，触发 Release
     workflow——校验版本 / 清单、构建、`npm publish --provenance`（OIDC 免密，不需要 secret）、
     创建 GitHub Release；
  4. **不要再手动跑 `changeset publish`**：仓库安装的 `@changesets/cli`（版本以 lockfile 为准）
     不支持 provenance（走不了 Trusted Publishing），而且它会自己另打一个
     `theme-switch-animation@x.y.z` tag，与流水线的 `v*` 约定冲突。changesets 的职责到
     `version` 为止，发布归 CI。

常见问题见 [FAQ](https://changesets.dev/faq)。
