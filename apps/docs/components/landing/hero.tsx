import { Check } from 'lucide-react'
import { CodePanel } from '@/components/landing/code-panel'
import { InstallStrip } from '@/components/landing/install-strip'
import { Reveal } from '@/components/landing/reveal'
import { GithubIcon } from '@/components/ui/brand-icons'
import { hero, quickPoints } from '@/constants/content'

/**
 * Hero(模板同款):居中 mono 大标题 + 绿句点,安装条自打字,
 * 右下是五框架代码窗 + 三条速览。标题里的品牌绿句点是模板的签名细节。
 */
export function HeroSection() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="container-page">
        <div className="hero-column">
          <Reveal>
            <p className="eyebrow">{hero.eyebrow}</p>
          </Reveal>
          <Reveal delay={0.05}>
            <h1 className="display-1 mt-4" id="hero-title">
              <span className="block">{hero.titleLines[0]}</span>
              <span className="block">
                {hero.titleLines[1]}
                <span className="text-accent">.</span>
              </span>
            </h1>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="pitch mx-auto mt-5 max-w-155">{hero.pitch}</p>
          </Reveal>

          <Reveal delay={0.15}>
            <InstallStrip />
          </Reveal>

          <Reveal delay={0.2}>
            <div className="hero-actions">
              <a className="btn btn-primary" href={hero.primary.href}>
                {hero.primary.label}
              </a>
              <a
                className="btn btn-secondary"
                href={hero.secondary.href}
                target="_blank"
                rel="noreferrer"
              >
                <GithubIcon className="size-4" />
                {hero.secondary.label}
              </a>
            </div>
          </Reveal>

          <Reveal delay={0.25}>
            <p className="caption mt-5">{hero.caption}</p>
          </Reveal>
        </div>

        <div id="sample" className="mt-14">
          <Reveal>
            <CodePanel />
          </Reveal>

          <ul className="quick-lines">
            {quickPoints.map((point) => (
              <li className="quick-line" key={point}>
                <Check size={15} strokeWidth={2.4} aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
