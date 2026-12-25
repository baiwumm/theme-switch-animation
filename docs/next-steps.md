# 待办

> 本文件只装**还开着的待办**，做完一项删一项。2026-09-14 ~ 09-24 的十轮已完结记录（原 §1–§10
> 台账）已随 docs 精简移出工作树，随时可查 git 历史：`git log --all -- docs/next-steps.md`。
> 引擎矩阵环境（PW_DIR / FF_WORK_DIR）的固定路径见 AGENTS.md「引擎矩阵」小节。
> 原 §1（2026-12-22 审计修复收尾）已随 P1-03 示例编译门禁完成关闭并删除；§2 编号保持不变。
> §3 为 P2-2 LOGO_MASK 的 Design candidate 跟踪项：设计稿与 9 项推荐口径已完成确认，按「暂不立项」口径仅作候选登记，待未来是否解冻立项时再推进或移除。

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

## §3 Design candidate（未立项，受类型冻结约束）

- [ ] **（Design candidate，暂不立项）P2-2 LOGO_MASK 自定义轮廓候选**：消毒规则、几何内切半径推导与
      兜底方案见设计稿 `docs/logo-mask-design.md`，§8 九项推荐口径已于 2026-12-25 确认（见
      `docs/requirements.md` §10 v1.32 第 2 条）。推荐口径①明确**暂不立项、不新增类型**；动画类型自
      2026-09-24 起冻结（见 `docs/animation-roadmap.md` §1 / §4），若未来重启优先作为既有形状族类型的
      自定义轮廓选项而非第 16 个类型。只有在需求方显式解除冻结并批准立项后才进入实现，本条在此之前
      作为设计候选常驻跟踪，**不代表已立项或排期开发中**。

