import { CircleDot } from 'lucide-react'
import Link from 'next/link'
import type { ComponentType } from 'react'

import { GithubIcon, NpmIcon } from '@/components/ui/brand-icons'
import { footer } from '@/constants/content'
import { AUTHOR_URL, BEIAN } from '@/constants/site'

/** 公安备案号里提取纯数字，拼查询链接（better-admin 同款做法） */
const POLICE_CODE = BEIAN.police.match(/\d+/)?.[0] ?? ''

/** simple-icons 徽标没有 size 入口，包一层对齐 lucide 的签名 */
function GithubGlyph() {
  return <GithubIcon className="size-3.5 shrink-0" />
}

function NpmGlyph() {
  return <NpmIcon className="size-3.5 shrink-0" />
}

const LINK_GLYPHS: ComponentType<{ size?: number }>[] = [
  GithubGlyph,
  CircleDot,
  NpmGlyph,
]

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container-page">
        <div className="footer-grid">
          <div>
            <div className="footer-brand">
              {/* 项目 Logo:亮暗双图靠 CSS 切换 */}
              {/* biome-ignore lint/performance/noImgElement: 装饰性 logo(alt=""),不值得上 next/image */}
              <img
                src="/logo-light.svg"
                alt=""
                className="size-5 rounded-md dark:hidden"
              />
              {/* biome-ignore lint/performance/noImgElement: 同上,暗色档 logo */}
              <img
                src="/logo-dark.svg"
                alt=""
                className="hidden size-5 rounded-md dark:block"
              />
              theme-switch-animation
            </div>
            <p className="footer-line">{footer.line}</p>
          </div>

          <nav aria-label="社区链接" className="community">
            {footer.community.map((item, index) => {
              const Glyph = LINK_GLYPHS[index] ?? GithubGlyph
              return (
                <a
                  key={item.label}
                  className="community-link"
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Glyph size={13} />
                  {item.label}
                </a>
              )
            })}
          </nav>

          <div className="footer-note">
            <p>{footer.note}</p>
            <p>
              <Link
                href={AUTHOR_URL}
                target="_blank"
                rel="noreferrer"
                className="link-draw"
              >
                baiwumm.com
              </Link>
            </p>
          </div>
        </div>

        <div className="footer-bottom">
          <span>{footer.bottom}</span>

          {/* 备案两连（Env 可覆盖，设空串隐藏） */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {BEIAN.icp ? (
              <a
                href="https://beian.miit.gov.cn/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 transition-colors hover:text-[var(--foreground)]"
              >
                {/* biome-ignore lint/performance/noImgElement: 备案官方小图标，不值得上 next/image */}
                <img
                  src="/beian/icp.png"
                  alt=""
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                  width={14}
                  height={14}
                  loading="lazy"
                />
                {BEIAN.icp}
              </a>
            ) : null}
            {POLICE_CODE ? (
              <a
                href={`https://beian.mps.gov.cn/#/query/webSearch?code=${POLICE_CODE}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 transition-colors hover:text-[var(--foreground)]"
              >
                {/* biome-ignore lint/performance/noImgElement: 同上，公安备案图标 */}
                <img
                  src="/beian/gongan.png"
                  alt=""
                  aria-hidden="true"
                  className="size-3.5 shrink-0"
                  width={14}
                  height={14}
                  loading="lazy"
                />
                {BEIAN.police}
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </footer>
  )
}
