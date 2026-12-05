// React 的 act() 需要显式声明测试环境（@testing-library/react 依赖此标志消除 act 告警）
;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// jsdom 不实现 CSS.supports；测试需要模拟浏览器对 easing 的校验，否则合法的自定义
// timing-function 会被 resolveAnimationOptions 保守回落。SSR 用例会显式撤掉该 mock。
if (typeof (globalThis as { CSS?: unknown }).CSS === 'undefined') {
  ;(globalThis as unknown as { CSS: { supports: (property: string, value: string) => boolean } }).CSS = {
    supports: (property, value) => property === 'transition-timing-function' && !/[{};]/.test(value),
  }
}
