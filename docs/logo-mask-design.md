# `LOGO_MASK` 消毒规则与几何设计（草案，推荐口径已确认）

> 状态：**设计草案（2026-12-25 确认 §8 九项推荐口径；仍不立项、未实现）**。本文只定消毒规则、输入/输出契约、几何测量口径与专项单测清单，
> 不改 `packages/core`，不改 `ThemeAnimationType`（仍为 15 种），不新增动画类型。
> 日期：2026-12-25
> 对应底稿：`docs/animation-roadmap.md` §3 P2-2（消毒规则设计稿前置；原 `docs/next-steps.md` §1 启动期待办已随本文产出关闭）。
> 后续门槛：§8 九项推荐口径已定；是否解冻 / 立项另行决策，立项后按 `docs/requirements.md` §10 补修订记录再开工。

---

## 1. 范围与冻结约束

本稿只回答两件事：**用户提供的轮廓如何安全地进入蒙版字符串**，以及**未知轮廓的终尺寸如何保证末帧覆盖**。

- **不解除类型冻结**：`docs/animation-roadmap.md` §1 / §4 的结论不变，动画类型停在 15 种。P2-2 是 2026-09-28 局部解冻留下的候选，前置门槛就是本文；本文产出不等于批准立项；§8-1 推荐若以后解冻获批，优先作为既有形状族类型的自定义轮廓选项而非新增第 16 个类型。
- **不引入新机制**：若后续立项，仍走形状族既有的 SVG data-URI 蒙版 + `mask-size` / `mask-position` 从 0 长到终尺寸（`pinCenterGeometry` 同构），不碰 `clip-path`、WAAPI、`transform` 或 CSS filter，不违反 roadmap §1 两条硬约束。
- **明确不做**：不接受 `<g>` / `<defs>` / `<style>` / `<script>` / `<use>` / `<image>` / `<foreignObject>` / `<filter>` / `<mask>` / `<clipPath>` / `<animate>` / `<set>` / 文本 / 描边 / 渐变 / 变换 / 外部引用；不接受 `on*`、`href` / `xlink:href`、`style`、`class`、`id`、`fill`、`stroke`、`fill-rule`、`transform`、`opacity`、`width` / `height` 等任何非白名单属性。
- **本轮不改 core**：不改现有 15 个类型的输出、不改 `getMaskGeometry` 行为、不新增公开导出、不记 changeset（纯 `docs/` 改动不进 npm tarball）。

---

## 2. 威胁模型：为什么用户 SVG 是真实 XSS 面

把用户输入拼进 `mask-image: url("data:image/svg+xml,...")` 有两层风险：值本身可能打破 SVG 片段或 CSS `url()` 的语法边界；即使作为图片加载，也不应把安全性建立在某个引擎「恰好不执行脚本」的实现细节上。蒙版字符串最终写进注入 `<style>` 的 `textContent`，且清洗后的 SVG 若被复用（文档站 Demo、导出片段、测试夹具），同一份字符串会在别的上下文里再次生效。

| 攻击面 | 典型载荷 | 不设防的后果 | 本稿处置 |
| --- | --- | --- | --- |
| 脚本 / 事件处理器 | `<script>`、`onload`、`onerror`、`onclick`、`onbegin` | 一旦 SVG 被当作文档或 SVG 内嵌文档加载即执行 | 非白名单元素与属性一律整体拒绝 |
| HTML 命名空间混入 | `<foreignObject><div xmlns="http://www.w3.org/1999/xhtml">…` | mXSS：XML 解析与 HTML 重解析结果不一致 | 只识别三种 SVG 名称，其它标签直接拒绝，不经过 HTML 解析器 |
| 外部 / 脚本引用 | `<use href>`、`<image href>`、`<a xlink:href>` 指向 `javascript:` / `data:` / `http(s):` | 执行脚本、外联请求、泄露 Referer / IP | `href` / `xlink:href` 不在白名单；任何带命名空间前缀的名字拒绝 |
| 样式与资源加载 | `<style>`、`style="fill:url(...)"`、`<filter>`、`<mask>`、`<feImage>` | CSS 注入、`@import`、外链资源、读本地身份 ID | 只允许固定几何元素；输出 `fill="#fff"` 由生成器写死，不继承用户样式 |
| XML 声明 / DTD / 实体 | `<!DOCTYPE>`、`<!ENTITY>`、`<![CDATA[`、处理指令、注释 | XXE、实体展开、解析器差异、夹带内容 | 预检即拒绝 `<!` 与 `<?`；DOM 侧不做实体解码 |
| 属性逃逸 / CSS 逃逸 | `d='M0 0" onload="…'`、`viewBox="0 0 1 1);background:url(//evil)"`、`&quot;` / `&#34;` | 打破 SVG 属性、data URI 或 `url("…")` 边界 | 数值与路径文法逐 token 校验后重新序列化；最终整串 `encodeURIComponent`；不复制原始子串 |
| 解析差异 | 大小写变体、重复属性、未闭合标签、命名空间别名、多根节点 | 清洗器看到的与浏览器渲染的不是同一棵树 | 自建最小白名单文法解析器，只接受精确拼写与单一结构；失败即整体拒绝 |
| 资源耗尽 | 巨长 path / 数万点 / 超大指数 / 极端宽高比 | 主线程卡死、蒙版栅格内存暴涨 | §4.4 的输入限额与数值范围；超限即拒绝 |

**为什么不走「解析成 DOM → 删危险节点 → 序列化」**：DOMParser、HTML 解析器、第三方 sanitizer 各有自己的实体、命名空间与容错规则，清洗者与渲染者一旦不是同一套文法就会产生解析差异（mXSS 的温床）；而且它在 SSR / Node 下不可用。本稿改为**自建只认识白名单文法的极小解析器**，不把输入挂进 DOM、不把输入节点交给浏览器解析：解析失败的字符根本没有合法通路。这与仓库现行的「非法值静默回落、绝不猜用户意图」策略一致。CSP 侧不变：`img-src data:` 仍需允许，严格 `style-src` 下由现有 nonce 机制（v1.31 P2-03）覆盖。

---

## 3. 白名单：唯一允许的输入面

**只收 `<path d>`、`<polygon points>`、`<svg viewBox>` 三项；其余一切拒绝。** 白名单是元素级 + 属性级双重封闭，且采用 **fail-closed**：只要出现一个非白名单节点/属性或一处文法错误，整份输入作废，不做「删掉危险部分、保留其余路径」的部分清洗。

| 允许项 | 允许属性 | 校验规则 | 输出侧 |
| --- | --- | --- | --- |
| 根元素 `<svg>`（唯一根，必须闭合） | 仅 `viewBox` | 恰好四个有限数 `minX minY width height`；`width > 0`、`height > 0`；幅度与精度见 §4.4 | 输出由生成器固定补 `xmlns="http://www.w3.org/2000/svg"`；`xmlns` 不从输入读取 |
| `<path/>`（合计至少 1 个、至多 `MAX_LOGO_SHAPES` 个） | 仅 `d` | 必须是非空、完整的 SVG path 文法（§4.3） | 生成器固定写 `fill="#fff"`，不继承、不复制任何样式属性 |
| `<polygon/>`（计入合计上限） | 仅 `points` | 至少 3 对、至多上限个有限数（§4.3） | 同上，`fill="#fff"` 由生成器写死 |
| 元素间文本 | 仅空白字符（空格 / `\t` / `\n` / `\r`） | 出现任何非空白文本即整体拒绝 | 输出重新排版，不保留输入空白 |

显式拒绝清单（不穷举，按类别列出）：

- 元素：`<g>`、`<defs>`、`<style>`、`<script>`、`<use>`、`<image>`、`<a>`、`<text>`、`<tspan>`、`<rect>`、`<circle>`、`<ellipse>`、`<line>`、`<polyline>`、`<foreignObject>`、`<iframe>`、`<embed>`、`<object>`、`<animate>`、`<set>`、`<animateTransform>`、`<filter>`、`<fe*>`、`<mask>`、`<clipPath>`、`<pattern>`、`<symbol>`、`<marker>`、`<linearGradient>` / `<radialGradient>`、`<stop>`、嵌套 `<svg>`、以及任意自定义/未知标签。
- 属性：`on*`（含大小写与命名空间变体）、`href`、`xlink:href`、`style`、`class`、`id`、`fill`、`fill-rule`、`stroke`、`stroke-*`、`transform`、`opacity`、`filter`、`mask`、`clip-path`、`width`、`height`、`preserveAspectRatio`、`xmlns`（含 `xmlns:xlink`）、`xml:space`、`data-*` 与任意未知属性。
- 节点类型：DOCTYPE、ENTITY、CDATA、注释、处理指令、XML 声明（`<?xml …?>`）、根外文本、多根节点。
- 字符引用：任何 `&...;` 实体（含 `&quot;`、`&#34;`）都拒绝——白名单值只含数字、字母、空白与允许的分隔符，合法输入不需要实体。
- 大小写与命名空间：标签与属性名按 XML 精确大小写匹配（`viewBox` 合法，`viewbox` / `VIEWBOX` 拒绝）；带 `:` 前缀的名字一律拒绝。

> 备注：通用 SVG 导出文件常带 `xmlns`、`width` / `height`、`<g>` 包装、`fill` / `stroke` 或 `fill-rule="evenodd"`。按本稿白名单它们都会被拒绝，这是有意的安全收紧；§8-2 / §8-6 已确认 v1 继续拒绝根节点 `xmlns` 与 `fill-rule`，兼容需求另立修订。

---

## 4. 解析、校验与输出管线（fail-closed）

### 4.1 流程

1. **输入预检**：必须是 `string`；按 UTF-8 字节数计 ≤ `MAX_LOGO_SOURCE_BYTES`；拒绝 NUL 与非空白控制字符；拒绝出现 `<!`（DOCTYPE / ENTITY / CDATA / 注释）与 `<?`（XML 声明 / 处理指令）。BOM 若存在只允许在最前且先剥除，不计入语法。
2. **最小白名单解析**：手写扫描器只接受 `<svg viewBox="…">` 起始、随后至少 1 个、至多 `MAX_LOGO_SHAPES` 个 `<path d="…"/>` / `<polygon points="…"/>`（合计）、最后 `</svg>` 结束；属性值引号只接受 `"` 或 `'`，属性名精确匹配，重复属性拒绝；值内不允许裸 `<` / `>` / `&`；标签不允许自闭合根 `<svg/>`（没有轮廓可画，直接拒绝）。不使用 `DOMParser`、`innerHTML`、`Range` 或任何 HTML/SVG 解析器。
3. **值文法校验与规范化**：`viewBox`、`d`、`points` 各自过独立校验器（§4.2 / §4.3）；数字统一解析为有限数值，超精度按上限规范化，超限即拒绝。解析结果是一个**结构化中间模型** `SanitizedLogo = { viewBox, shapes: Array<{ kind: 'path', d } | { kind: 'polygon', points }> }`，不含任何原始字符串片段。
4. **固定模板合成**：由生成器拼出最终 SVG（结构固定：`xmlns`、`viewBox`、`fill="#fff"` 全由生成器写死；`d` / `points` 只写规范化后的数字与命令字母）：
   `<svg xmlns="http://www.w3.org/2000/svg" viewBox="…"><path fill="#fff" d="…"/><polygon fill="#fff" points="…"/></svg>`
5. **data-URI 编码**：`url("data:image/svg+xml,${encodeURIComponent(svg)}")`。生成串只含模板字符与校验后的字母数字，`encodeURIComponent` 是第二道保险（`"`、`)`、`;`、空白等都会编码）。
6. **错误契约**：内部返回判别式结果 `{ ok: true, value } | { ok: false, code }`；`code` 只给稳定原因码（如 `E_ELEMENT`、`E_ATTRIBUTE`、`E_VIEWBOX`、`E_PATH`、`E_POINTS`、`E_LIMIT`），**不回显原始输入**（避免日志注入与二次泄露）。公开侧采用「非法 logo 输入不抛同步异常，静默回落 `CIRCLE`（若以既有形状类型选项形式暴露则回落该类型默认轮廓），仅开发环境 `warn` 一次且不回显原文，不改无动画直切」（§8-3）。

### 4.2 `viewBox` 校验

- 恰好 4 个数字，顺序 `minX minY width height`；分隔符为空白与可选逗号；不允许单位（`px` / `%`）、`NaN` / `Infinity`、额外尾随字符。
- `width > 0`、`height > 0`；四数均为有限数，绝对值 ≤ `MAX_ABS_NUMBER`；宽高比 `max(width, height) / min(width, height) ≤ MAX_LOGO_ASPECT_RATIO`（避免终尺寸因极端比例失控）。
- 输出 `viewBox` 不在本步归一化；几何阶段会按实测紧包围盒重写为正方形（§5）。

### 4.3 `d` 与 `points` 文法

- **`d`（SVG path）**：完整支持 `M/m`、`L/l`、`H/h`、`V/v`、`C/c`、`S/s`、`Q/q`、`T/t`、`A/a`、`Z/z`；按 SVG 规范处理隐式重复命令、命令参数数量、`A` 命令的 `large-arc-flag` / `sweep-flag`（只接受 `0` / `1`，含紧凑写法）；第一条命令必须是 `M` / `m`；空 `d` 拒绝。
- 数字词法只接受十进制（可选符号、小数点、科学计数法 `e/E`），解析后必须有限且 |x| ≤ `MAX_ABS_NUMBER`；拒绝 `NaN`、`Infinity`、十六进制、单位（`px` / `mm`）、分号、引号、括号、反斜杠、`#`、`url(` 等任何文法外字符。坐标不强制落在 `viewBox` 内（输出以实测包围盒为准，见 §5）。
- 规范化：命令字母保留，数字统一格式化为最多 `MAX_NUMBER_DECIMALS` 位小数（去尾零、去多余前导零）；`A` 的两个 flag 固定输出 `0` / `1`。
- **`points`（polygon）**：空白/逗号分隔的 `x,y` 数对，必须为偶数个、至少 3 对；每对均通过同样的有限数校验与精度规范化。

### 4.4 限额（建议初值，立项时按样本校准）

这些常量只用于阻断资源耗尽，不是功能语义；超限一律整体拒绝。

| 常量（建议名） | 初值 | 理由 |
| --- | --- | --- |
| `MAX_LOGO_SOURCE_BYTES` | 16 KiB（UTF-8） | 常见图标 path 约 1–3 KiB；给复杂 logo 留余量，同时限制解析与内存 |
| `MAX_LOGO_SHAPES` | 32 | 限制 `<path>` + `<polygon>` 总数与测量节点数 |
| `MAX_LOGO_PATH_COMMANDS` | 2048（全文件累计） | 限制 path 分段与栅格化开销 |
| `MAX_LOGO_POLYGON_POINTS` | 1024（全文件累计） | 同上，覆盖多点多边形 |
| `MAX_ABS_NUMBER` | 1,000,000 | 防数值溢出与极端几何；正常坐标远小于此 |
| `MAX_NUMBER_DECIMALS` | 4 | 与 `polygonMaskImage` 现有 `roundTo(…, 4)` 口径一致；输出串长度可控 |
| `MAX_LOGO_ASPECT_RATIO` | 4:1 | 限制 `q = min/max` 下界（≥ 0.25），避免终尺寸无界放大 |

---

## 5. 几何测量：`getBBox` 实测内切半径 + 外接方框兜底

### 5.1 机制不变

若立项，LOGO_MASK 仍走形状族的几何形态：SVG 蒙版从 `0px 0px` 长到正方形终尺寸，`mask-position` 从触发点移到 `触发点 − 终尺寸 / 2`，保证蒙版中心钉在触发点；`mask-repeat: no-repeat`；`mask-size` / `mask-position` 保持整数 px，复用现有防分数像素抖动口径。本稿不涉及 `reverse` 与 `direction`（§8-7）。

### 5.2 `getBBox` 测量步骤（主路径）

1. 只在**浏览器里有目标 `doc`** 且清洗成功后执行；用 `doc.createElementNS(SVG_NS, …)` 按结构化模型建节点（绝不经 `innerHTML`）。
2. 建一个离屏测量宿主 `<svg>`：`position: fixed; left: -10000px; top: -10000px; width: 100px; height: 100px; visibility: hidden; pointer-events: none`，设置源 `viewBox`，追加各 `<path>` / `<polygon>`，挂到 `doc.body ?? doc.documentElement`。必须用 `visibility: hidden` 而不是 `display: none`——后者在很多引擎里没有布局盒，`getBBox()` 会返回 0 或抛错。
3. 对每个形状子元素调用 `getBBox()`，在用户坐标系取并集 `B = { x, y, width, height }`（不依赖根元素的 viewBox 缩放）；`try/finally` 保证测量结束立刻从 DOM 移除宿主，不留下节点。
4. 整个测量同步完成，不发起图片加载、不执行脚本、不依赖网络；不同 `doc`（iframe）使用调用方传入的 `doc`，不读全局 `document`。
5. 若 `getBBox` 不存在、抛错、结果非有限，或并集 `width ≤ 0` / `height ≤ 0`，进入 §5.4 兜底。

### 5.3 归一化与终尺寸公式

记实测紧包围盒为 `(x, y, w, h)`，中心 `(cx, cy) = (x + w/2, y + h/2)`，长边 `side = max(w, h)`。

- **输出 `viewBox`**：`cx − side/2  cy − side/2  side  side`（正方形、中心对准包围盒中心）。不重写路径坐标；宽高比原样保留；输入 `viewBox` 仅作为坐标系与合法性参考，输出以实测紧包围盒为准（输入自带的裁剪语义不保留）。
- **有效内切半径比例**：`q = min(w, h) / max(w, h)`，向下取整到 4 位小数（`floor4`）。`getBBox` 本身只给紧包围盒，不直接给任意轮廓的最大内切圆；本稿把**紧包围盒内切圆半径（短边一半）**作为 `q` 的口径：在归一化正方形 viewBox 中，它占半边长度的比例就是 `q = min/max`。
- **终尺寸**：
  `endSize = ceil(2 × LOGO_COVERAGE_MARGIN × maxRadius / q)`，其中 `maxRadius = getMaxRadiusToCorners(center, viewport)` 沿用现有实现，`LOGO_COVERAGE_MARGIN = 1.05` 与形状族 5% 余量同源；`ceil` 向上取整到整数 px，避免向下舍入吃掉余量。位置按现有整数 px 口径固定为 `center − endSize / 2`。
- **覆盖不等式**：紧包围盒内切圆在蒙版中的实际半径为 `q × endSize / 2 ≥ 1.05 × maxRadius`，大于触发点到视口最远角的距离，留 5% 余量。
- **成立前提与中心覆盖校验（§8-4 已确认口径）**：上述不等式只保证「**以紧包围盒中心为圆心、半径 `q × side / 2` 的圆被轮廓完全填充**」时的末帧覆盖；`getBBox` 只给紧包围盒，量不到填充区域，因此对任意用户轮廓 q 只是外接代理，不是覆盖证明。实心圆、圆角方形等中心饱满且包含紧包围盒内切圆的轮廓成立；五角星、L/C 形、月牙、细线框、空心环、中心或内切圆内有镂空的 logo 都不成立（即使无限放大也会在中心或缺口处漏出）。因此主路径必须加**强制中心覆盖校验**：`isPointInFill` 可用时，在归一化坐标中以包围盒中心为圆心，检查圆心及半径 `0.5r`、`0.98r`（`r = q × side / 2`）的 32 个方向采样点，全部落在**所有形状填充区域的并集**（任一 `<path>` / `<polygon>` 填充该点即算覆盖）才采用 q；任一采样失败、`isPointInFill` 不存在或抛错 → 降级 §5.4 外接方框。该校验是实用守卫而非数学证明（凹槽 / 细缝可能落在采样之间），文档只对通过校验的轮廓承诺末帧覆盖；v1 不增加调用方显式内切半径参数。

### 5.4 外接方框兜底

当没有可用 DOM / `getBBox` 不可用 / 返回无效包围盒 / §5.3 中心覆盖校验未通过时，**不猜内切半径，直接退化为外接方框实心蒙版**：

- 兜底不渲染用户轮廓，直接用**外接方框实心蒙版**：取源 `viewBox` 的外接正方形（中心 `ox = minX + width / 2`、`oy = minY + height / 2`，边长 `side = max(width, height)`，边界 `x0 = ox - side / 2`、`y0 = oy - side / 2`、`x1 = ox + side / 2`、`y1 = oy + side / 2`），由生成器写入覆盖该正方形的实心 `<path>`（`M x0 y0 H x1 V y1 H x0 Z`，坐标来自已校验数值），几何复用现有 `SQUARE` / `getSquareMaskGeometry` 的轴对齐覆盖口径，不依赖用户轮廓的凹凸，末帧数学上必然全覆盖。§8-5 已确认采用正方形兜底，不做 `RECTANGLE` 宽高比分支；未来若需按 `viewBox` 宽高比保留矩形，另立修订评估。实心 `path` 只作方框蒙版，也可直接复用现有实心矩形蒙版常量。
- 观感上会在测量失败时退化成方框揭示（比轮廓「偏大」），这是可用性兜底而非主路径；主路径在真实浏览器的 `startViewTransition` 之前同步测量，正常不会走到兜底。
- 兜底同样不输出任何未校验输入；不会因为测量失败抛出同步异常或破坏主题状态。

---

## 6. 专项单测清单

以下为立项后必须落地的专项单测（不写实现代码，先把验收面锁死）；除特别注明外均为 Node / jsdom 可跑，真实 `getBBox` 行为另由浏览器验收补齐。

### 6.1 白名单接受（正面）

- [ ] 最小合法输入 `<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>` 通过；输出由固定模板合成（仅 `svg` / `path` / `polygon`，`fill="#fff"`、`xmlns` 由生成器写入）。
- [ ] 多 `<path>` + `<polygon>` 混排、`<path/>` / `<polygon/>` 自闭合、单双引号包裹属性、元素间空白与换行均接受。
- [ ] `viewBox` 支持负数起点（如 `-50 -50 100 100`）、小数、科学计数法；输出规范化后数值有限、精度受控。
- [ ] `d` 覆盖全部命令（`M/m L/l H/h V/v C/c S/s Q/q T/t A/a Z/z`）、隐式重复参数、紧凑弧标志、多子路径、`Z` 后接新 `m`。
- [ ] `points` 覆盖空白/逗号分隔、负数、小数、3 点及以上。
- [ ] 合法输入生成 `mask-image` 为 `url("data:image/svg+xml,…")`，整串经 `encodeURIComponent`，不含裸 `"` / `)` / `;` /空白。

### 6.2 白名单拒绝与 XSS（负面；每条都断言「整体拒绝」，不是部分提取）

- [ ] `<script>alert(1)</script>`、事件属性（`onload` / `onerror` / `onclick` / `onbegin` 及大小写变体）出现在根、`<path>`、`<polygon>` 上 → 拒绝。
- [ ] 合法 `<path>` 后追加 `<script>`、`<style>`、`<foreignObject>`（含 XHTML `img onerror`）、`<iframe>`、`<embed>`、`<object>`、`<image>`、`<use>`、`<a>`、`<animate>`、`<set>`、`<filter>`、`<feImage>`、`<mask>`、`<clipPath>` → 整份输入拒绝，不能只保留前面的合法 path。
- [ ] 非白名单包装：`<svg><g><path d="…"/></g></svg>`、`<svg><defs>…</defs></svg>`、嵌套 `<svg>`、`<rect>` / `<circle>` / `<polyline>` / `<text>` → 拒绝。
- [ ] `href` / `xlink:href` 指向 `javascript:alert(1)`、`data:image/svg+xml,…`、`https://evil.example/x.svg`、`//evil`；即使挂在 `path` / `polygon` / 未知元素上 → 拒绝。
- [ ] `style="fill:url(https://evil)"`、`fill="#000"`、`stroke="red"`、`transform="scale(2)"`、`fill-rule="evenodd"`、`opacity="0"`、`id` / `class`、`width` / `height`、`preserveAspectRatio`、`xmlns:xlink`、`xml:space`、`data-x` → 拒绝。
- [ ] 属性逃逸与实体：`d='M0 0" onload="alert(1)'`、`viewBox="0 0 24 24&quot; onload=&quot;alert(1)"`、`d="M0 0 &#34; onload=alert(1)"`、含 `&foo;` / `&quot;` / `&#34;` → 拒绝（不依赖实体解码）。
- [ ] CSS / URL 逃逸：`d='M0 0);background:url(//evil)'`、`points="0,0 1,1 0,1;style=x"`、含 `</style>`、反引号、反斜杠、`{` / `}` → 拒绝。
- [ ] XML 层攻击：`<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>`、`<!ENTITY>`、`<![CDATA[…]]>`、`<!-- 注释 -->`、`<?xml version="1.0"?>`、`<?pi?>`、大小写标签（`<SVG>` / `<Path>`）、命名空间前缀（`<svg:path>`）、重复属性（两个 `viewBox` 或两个 `d`）、未闭合标签、错配闭合标签、多根节点、根外文本 → 拒绝。
- [ ] 对每个拒绝样例断言：返回值 `ok === false`，不产生 data URI，不在错误信息或 `console.warn` 中回显原始载荷；开发态 warning 最多一条且不携带原始字符串。

### 6.3 文法边界（数值与路径 / 点集）

- [ ] `viewBox` 缺失、3 个数、5 个数、`width ≤ 0`、`height ≤ 0`、`NaN`、`Infinity`、带单位（`24px` / `100%`）、超 `MAX_ABS_NUMBER`、宽高比超 `MAX_LOGO_ASPECT_RATIO` → 全部拒绝。
- [ ] `d` 空串、首命令非 `M`/`m`、参数不足/过多、`A` 缺 flag 或 flag 为 `2`、负弧半径、`NaN` / `Infinity`、`1e999`、`0x10`、单位 `px`、`%`、分号 / 引号 / 括号 / `#` / `url(`、`Z` 后非法 token 或非法命令字母、尾随垃圾 → 拒绝。
- [ ] `points` 空串、少于 3 对、奇数个坐标、非法分隔符（`;;`）、每对不完整、`NaN`、带单位 → 拒绝。
- [ ] 规范化断言：同一几何的 `1.0` / `1` / `+1` / `.5` / `0.50` 输出为确定形式，且小数位不超过 `MAX_NUMBER_DECIMALS`。

### 6.4 限额与拒绝面

- [ ] 恰好等于上限的输入接受；`上限 + 1` 拒绝：源字节数、形状数、path 命令总数、polygon 点数、数字位数/指数、数值幅度、宽高比。
- [ ] 超长输入在进入文法解析前即被拒绝（字节长度预检在解析前完成；可用解析器调用计数或 mock 证明未进入逐 token 解析）。

### 6.5 几何与 `getBBox` / 兜底

- [ ] 用 mock `getBBox` 覆盖：正方形包围盒（`q = 1`）、宽/窄包围盒（`q = min/max`）、带偏移 `(x, y)` 的包围盒、输入 viewBox 有大量留白但紧包围盒很紧凑（输出 viewBox 以紧包围盒为准）、非整数包围盒。
- [ ] 断言归一化 viewBox 为正方形且中心等于紧包围盒中心；`endSize` 为整数且 `q × endSize / 2 ≥ 1.05 × maxRadius`（中心、四角、视口外触发点穷举）；`endPosition` 使蒙版中心钉在触发点。
- [ ] `q` 向下取整（或终尺寸向上取整）后覆盖不等式仍成立；验证不会因四舍五入使 `q` 偏大而欠覆盖。
- [ ] 测量宿主行为：append 到传入 `doc` 的 `body` / `documentElement`；测量后即使在 `getBBox` 抛错路径也必定移除（无 DOM 泄漏）；不使用 `display: none`；不触碰全局 `document`（iframe 场景传独立 doc）。
- [ ] 兜底路径：`doc` 为 `null` / 无 `getBBox` / `getBBox` 抛错 / 返回 `0×0` / 返回 `NaN` / 返回负宽高 → 不抛异常、走外接方框实心蒙版、终尺寸仍满足轴对齐覆盖不等式。
- [ ] 中心覆盖守卫（§8-4 采用）：实心圆 / 圆角方形通过；空心环、星形、细斜线、中心镂空路径触发降级外接方框；`isPointInFill` 不存在或抛错时同样降级外接方框，不能静默把 q 当作已证覆盖。
- [ ] 中心覆盖采样：mock `isPointInFill` 逐点记录，断言覆盖圆心 + 32 个方向 × `0.5r` / `0.98r` 两圈（`r = q × side / 2`），边界点语义与失败方向均被记录。
- [ ] 与现有形状族对照：`getMaskGeometry` 等既有函数输出逐字节不变；现有 15 类型快照无变化。

### 6.6 输出与回归约束

- [ ] 生成 SVG 再用严格解析器回读，节点/属性集合只能是 `svg(viewBox, xmlns)` + `path(d, fill)` + `polygon(points, fill)`，零外链、零事件属性、零样式节点。
- [ ] `mask-image` 的 data URI 能解码回生成串；CSS 注入片段含 `mask-repeat: no-repeat`、`startSize` 为 `0px 0px`、`startPosition` 为触发点、`endPosition = 触发点 − endSize / 2`，不引入 `@property` / `clip-path` / WAAPI。
- [ ] 无 logo 输入或输入被拒绝时，现有类型输出与当前版本逐字节一致；`ThemeAnimationType` 键数量保持 15（§8-1 推荐不新增类型；若未来改为既有类型选项，类型表仍保持 15；若另立解冻新增类型，则按另立的 requirements §10 决策处理）。
- [ ] 非法输入回落契约：拒绝实例走 §4.1 公开侧行为——回落 `CIRCLE`（或既有类型默认轮廓）、不抛同步异常、开发态 warn 至多一次且不含原始载荷。
- [ ] 纯文档轮验证：本轮不新增失败测试；CI 的 Node 22 / 24、CodeQL、changeset coverage（docs-only 自动跳过）保持全绿。

---

## 7. 若后续立项的实现边界（仅备查，本轮不排代码）

- 新增模块只承载「清洗 → 规范化模型 → 合成 SVG」与「测量 → 终尺寸」两段纯逻辑；清洗与 DOM 测量分离，前者 Node 可测，后者只在浏览器入口调用。
- 接入形状族的 `getMaskGeometry` 分发与 `buildAnimationCSS` 的 geometry 分支即可，不新增 CSS 机制、不新增 `@property`、不动 `orchestrate` 的同步/降级协议。
- 任何用户可见 API 都需另行补 requirements §10、双语 README、文档站与 changeset；若新增类型，还需按 roadmap §1 四关与 requirements §10 先完成解冻决策——**本轮不触碰**。

---

## 8. 推荐决策（2026-12-25 确认口径；仍不立项）

以下 9 项为 2026-12-25 按建议确认的推进口径；「暂不立项」是当前结论，正式立项前仍需按 `docs/requirements.md` §10 与 roadmap §1 另做解冻 / 立项记录。

1. **立项形态**：**暂不立项、不新增类型**。若后续解冻获批，优先作为既有形状族类型的自定义轮廓选项，而非第 16 个动画类型。
2. **输入入口**：只接受单段 SVG 字符串（内部走 §4 自建白名单解析器）；v1 不接受结构化对象，不放行 `xmlns`、XML 声明、`width` / `height`、`fill` 等非白名单内容；兼容导出文件的需求另立修订。
3. **非法输入响应**：fail-closed 后静默回落 `CIRCLE`（若以既有形状类型选项形式暴露则回落该类型默认轮廓），不抛同步异常、不改成无动画直切，仅开发态 `warn` 一次且不回显原文。
4. **内切半径口径**：保留 `getBBox` 紧包围盒 + q 的主路径，在测量阶段加**强制中心覆盖校验**：`isPointInFill` 可用时检查圆心及半径 `0.5r`、`0.98r`（`r = q × side / 2`）的 32 个方向采样点，全部通过才采用 q；任一失败、`isPointInFill` 不存在或抛错即降级外接方框。校验是实用守卫而非数学证明，v1 不增加调用方显式内切半径参数。
5. **外接方框兜底**：采用外接正方形实心蒙版，复用 `SQUARE` / `getSquareMaskGeometry`；不按 `viewBox` 宽高比做 `RECTANGLE` 兜底，未来需要时另立修订评估。
6. **白名单收紧**：继续拒绝 `fill-rule="evenodd"` 及其他非白名单属性；以后若需兼容 evenodd，另立修订只放行精确枚举值并补测试。
7. **`reverse` / `direction`**：v1 不接入；立项后单独评估，不混入消毒与几何设计。
8. **限额初值**：采用 §4.4 初值（16 KiB / 32 形状 / 2048 path 命令 / 1024 polygon 点 / |数| ≤ 1e6 / 4 位小数 / 宽高比 ≤ 4:1）；立项前用真实样本复核，特别确认细长字标是否被 4:1 挡下。
9. **缓存**：v1 不做缓存，每次转场同步清洗与测量；等 profiling 证明必要再补。

---

## 9. 本轮交付与文档同步

- 新增本文 `docs/logo-mask-design.md`（活文档，未立项前的唯一设计真源）。
- 关闭 `docs/next-steps.md` §1 P2-2 启动期待办；`docs/animation-roadmap.md` §3 P2-2 状态改为「设计草案及 9 项推荐口径已出，待立项决策」，并移除对 `next-steps.md` §1 的失效引用。
- 2026-12-25 将 §8 九项推荐口径写入本文，并同步 `docs/requirements.md` §10 v1.32；仍不立项、不实现。
- `docs/requirements.md` §10 记录 P2-2 设计稿产出（仅文档、未改 core、未新增类型、不记 changeset）。
- 本轮验证：docs lint / typecheck / build 与根 typecheck / test（425 例）通过；PR CI 结果见对应 PR。不改写历史审计报告，不改动画类型与 core 行为。
