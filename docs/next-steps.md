# 待办

> 本文件只装**还开着的待办**，做完一项删一项。2026-09-14 ~ 09-24 的十轮已完结记录（原 §1–§10
> 台账）已随 docs 精简移出工作树，随时可查 git 历史：`git log --all -- docs/next-steps.md`。
> 引擎矩阵环境（PW_DIR / FF_WORK_DIR）的固定路径见 AGENTS.md「引擎矩阵」小节。

## §1 审计修复收尾（活动）

- [ ] **（审计 P1-03 剩余）可复制示例的编译门禁**：示例文字与文档站示例已校准（2026-12-25），但
      README 与 `apps/docs/constants/content.ts` 的代码片段仍是手写文本 / token 数组，未抽成
      可编译 fixture，也未纳入 typecheck。验收：React / Vue / Svelte / Next / Nuxt 示例均由
      fixture 实际编译，trigger 与受控状态可运行验证（对齐 `docs/archive/audit-2026-12-22-remediation-plan.md` P1-03）。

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
      3. **iOS Safari 18+**：重复上一步的核对点；圆心跟随绑定的触发元素中心（未绑定时为 viewport；页面滚到中部再点）；
         横竖屏各收起一次，看边缘有无锯齿/线条（Apple GPU 合成路径与桌面不同）。

