'use client'

import { Button } from '@heroui/react'
import { Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'

import { BrandGlyph, StarGlyph } from '@/components/landing/brand-glyph'
import { ThemeToggle } from '@/components/theme/theme-toggle'
import { GithubIcon, NpmIcon } from '@/components/ui/brand-icons'
import { nav, site } from '@/constants/content'
import { NPM_URL, REPO_URL } from '@/constants/site'

/** 吸顶导航:brand + 锚点 + star 实时数 + 主题切换(本库驱动) + GitHub/npm + CTA + 移动端面板 */
export function Header() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <header className="site-header" id="top">
      <div className="container-page header-inner">
        <a className="brand" href="#top" aria-label={`${site.name},回到顶部`}>
          <BrandGlyph />
          <span>{site.name}</span>
        </a>

        <nav className="nav" aria-label="页面分区">
          {nav.map((item) => (
            <a key={item.href} className="nav-link" href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>

        <div className="header-actions">
          <span className="chip star-chip" title="GitHub stars 实时数">
            <StarGlyph />
            {site.stars}
          </span>
          <Button
            isIconOnly
            aria-label="GitHub 仓库"
            size="sm"
            variant="outline"
            className="hidden sm:inline-flex"
            onPress={() =>
              window.open(REPO_URL, '_blank', 'noopener,noreferrer')
            }
          >
            <GithubIcon className="size-4" />
          </Button>
          <Button
            isIconOnly
            aria-label="npm 包页面"
            size="sm"
            variant="outline"
            className="hidden md:inline-flex"
            onPress={() =>
              window.open(NPM_URL, '_blank', 'noopener,noreferrer')
            }
          >
            <NpmIcon className="size-4" />
          </Button>
          <ThemeToggle />
          <a
            className="btn btn-primary btn-sm hidden lg:inline-flex"
            href="#gallery"
          >
            试玩动画
          </a>
          <button
            type="button"
            className="menu-btn"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? '关闭菜单' : '打开菜单'}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {open ? (
        <div className="mobile-panel" id="mobile-nav">
          <div className="container-page">
            <nav aria-label="页面分区,移动端">
              {nav.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>
        </div>
      ) : null}
    </header>
  )
}
