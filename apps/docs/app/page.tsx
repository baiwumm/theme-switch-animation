import { ChangelogSection } from '@/components/landing/changelog'
import { CommunityCard } from '@/components/landing/community-card'
import { Counters } from '@/components/landing/counters'
import { DocsCard } from '@/components/landing/docs-card'
import { FaqSection } from '@/components/landing/faq'
import { FeaturesSection } from '@/components/landing/features'
import { Footer } from '@/components/landing/footer'
import { GallerySection } from '@/components/landing/gallery'
import { Header } from '@/components/landing/header'
import { HeroSection } from '@/components/landing/hero'
import { HumansSection } from '@/components/landing/humans'
import { Reveal } from '@/components/landing/reveal'

export default function LandingPage() {
  return (
    <>
      <a className="skip-link" href="#main">
        跳到正文
      </a>
      <Header />

      <main id="main">
        <HeroSection />
        <FeaturesSection />
        <Counters />
        <GallerySection />
        <HumansSection />

        {/* 文档 + 社区双卡 */}
        <section className="section" id="docs">
          <div className="container-page">
            <h2 className="sr-only">文档与社区</h2>
            <div className="cards-2">
              <Reveal>
                <DocsCard />
              </Reveal>
              <Reveal delay={0.06}>
                <CommunityCard />
              </Reveal>
            </div>
          </div>
        </section>

        <ChangelogSection />
        <FaqSection />
      </main>

      <Footer />
    </>
  )
}
