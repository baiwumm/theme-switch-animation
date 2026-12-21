import { Eyebrow } from '@/components/landing/eyebrow'
import { FeatureCard } from '@/components/landing/feature-card'
import { Reveal } from '@/components/landing/reveal'
import { features, site } from '@/constants/content'

export function FeaturesSection() {
  return (
    <section className="section" id="features" aria-labelledby="features-title">
      <div className="container-page">
        <Reveal>
          <Eyebrow>{`WHY ${site.name.toUpperCase()}`}</Eyebrow>
          <h2 className="display-2 mt-3" id="features-title">
            六个特性,零星号注脚。
          </h2>
        </Reveal>

        <div className="features-grid">
          {features.map((feature, index) => (
            <Reveal key={feature.title} delay={index * 0.05}>
              <FeatureCard {...feature} />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
