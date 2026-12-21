import { CopyButton } from '@/components/landing/copy-button'
import { hero } from '@/constants/content'

/**
 * 安装命令条(纯 CSS 版):$ 提示符立即落位,光标陪场 320ms 后消失,
 * 命令随后淡入——节奏全在 globals.css 的 install-fade / caret-vanish,
 * 组件本体零 JS、可服务端渲染。
 */
export function InstallStrip() {
  return (
    <div className="install-strip">
      <span className="install-prompt" aria-hidden="true">
        $
      </span>
      <span className="caret" aria-hidden="true" />
      <code className="install-command">{hero.install}</code>
      <CopyButton text={hero.install} />
    </div>
  )
}
