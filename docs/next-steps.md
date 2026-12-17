# 待办

> 本文件只装**还开着的待办**，做完一项删一项。2026-09-14 ~ 09-24 的十轮已完结记录（原 §1–§10
> 台账）已随 docs 精简移出工作树，随时可查 git 历史：`git log --all -- docs/next-steps.md`。
> 引擎矩阵环境（PW_DIR / FF_WORK_DIR）的固定路径见 AGENTS.md「引擎矩阵」小节。

## §1 扩展执行清单（2026-09-28 排定，按优先级从上往下做）

> 条目编号沿用 `docs/animation-roadmap.md` §3（构造、历史判定与待验点都在那边，这里只装执行顺序与验收线）。
> 总原则：每项先 core + 画廊拿结论（roadmap §5），门面同步攒批押后（§6）；每项落地时同步 `requirements.md`
> 的 spec 与 §10 修订记录。单项验收 = 门禁四件套 + `pnpm verify:package` + `pnpm test:acceptance` +
> 引擎矩阵（WebKit + Firefox 录像取证）。

- [ ] **P2-2 LOGO_MASK 启动期：先出消毒规则设计稿，讨论过再立项**（解冻项；本项不排代码）
      产出 `docs/logo-mask-design.md`（活文档，命名先例同 `reverse-option-design.md`）：
      白名单只收 `<path d>` / `<polygon points>` / `viewBox`、拒绝其余一切 + 专项单测清单；
      内切半径取 `getBBox` 实测（库本来就跑 DOM 测量）、外接方框兜底。
      XSS 面与附带问题的底稿见 roadmap §3 P2-2。

## §2 外部输入触发的排查项（≠ 已验，等使用者反馈）

- [ ] **（等使用者反馈再排查，≠ 已验）系统缩放 125% / 150% 真机肉眼观感**：已覆盖的是 forced
      `deviceScaleFactor`（浏览器光栅路径，seek 模式出真设备像素）；未覆盖的是 OS 整屏分面缩放。
      反馈进来先跑：
      `MSYS2_ARG_CONV_EXCL='*' node scripts/jitter-lab/run.mjs --type=<类型> --reverse=false --direction=expand --variant=clean --dsf=1.25 --samples=24`
      读汇总里的「含真极值线」帧数（三档 CURTAIN 基线 = 1，且那一帧是 t=0 起始帧设计上透光，不是伪影）。
      `--direction` 只决定起始主题（`collapse` / `expand`）；如需指定蒙版方向，另传
      `--mask-direction=ltr|rtl|ttb|btt`。

- [ ] **（等使用者反馈再排查，≠ 已验）Safari / iOS 真机**：已覆盖 Playwright WebKit（webkit-2359，
      逐类型 15/15 + `CIRCLE` 收起洞半径逐帧插值）；未覆盖设备端合成器与触控路径。
      反馈进来按这份 ~15 分钟手动清单跑：

      1. 准备：Mac 上 `pnpm i && pnpm build && cd playgrounds/vue && pnpm build && npx vite preview --host --port 5224`，
         iPhone 与 Mac 同一局域网访问 `http://<mac-ip>:5224/`。
      2. **macOS Safari 18+**：CIRCLE 卡点两次（Reverse 停在 auto）——切暗应是暗色圆从按钮**扩散**、
         切亮应是暗色圆**收起进按钮**，约 750ms 平滑；失败形态：瞬间切换（`@property` 失效）或前半段不动、
         50% 处一跳。15 个按钮各点一次，各有各的形状/方向动画。3 秒内连点 10 次，结束后 `<html>` class、
         按钮文案、`localStorage['theme-switch-animation']` 三者一致，控制台无红错。duration 1000ms +
         easing linear 点一次 CIRCLE 收起，确认匀速（`var()` 缓动生效）。开「减弱动态效果」应直切且状态正确。
      3. **iOS Safari 18+**：重复上一步的核对点；圆心跟随点击位置（页面滚到中部再点）；
         横竖屏各收起一次，看边缘有无锯齿/线条（Apple GPU 合成路径与桌面不同）。

## §3 框架接入（已立项，分支 `feat/svelte-adapter` 实现完成，待合并发版）

- [ ] **Svelte 适配（2026-12-17 立项）**：评估结论与完整方案见 `docs/svelte-integration-evaluation.md`
      （可行；core 零改动）。决策：D1 store + action 纯 ESM、D2 peer `svelte >=4`、D3 懒读 options + 兼容
      `Readable<boolean>`、D4 配 playground + CDP 连点脚本。
      进展：分支 `feat/svelte-adapter` 已完成 M1–M4（适配层 + 34 例单测、`./svelte` 发布面 + changeset minor、
      `playgrounds/svelte` + `scripts/cdp-svelte-rapid.mjs`、README 双语 + 文档站门面）；门禁四件套 +
      `verify:package` + docs typecheck/lint/build + 五 playground typecheck + 实机连点验收（基线 + CPU 4x）
      均通过；待评审合并 main 并发版 0.8.0。
      **收尾（2026-12-17 需求方定）**：验收通过并发版后**删除** `docs/svelte-integration-evaluation.md`，
      评估结论 / 决策 / 验收结果记入 `requirements.md` §10，AGENTS.md docs 清单五 → 四，并删掉本条。
