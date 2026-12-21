import { ArrowRight, CircleDot } from 'lucide-react'

import { Avatar } from '@/components/landing/avatar'
import { Eyebrow } from '@/components/landing/eyebrow'
import { Reveal } from '@/components/landing/reveal'
import { humans, humansMeta } from '@/constants/content'

export function HumansSection() {
  return (
    <section
      className="section bg-default"
      id="humans"
      aria-labelledby="humans-title"
    >
      <div className="container-page text-center">
        <Reveal>
          <Eyebrow className="justify-center">{humansMeta.eyebrow}</Eyebrow>
          <h2 className="display-2 mt-3" id="humans-title">
            {humansMeta.title}
          </h2>
        </Reveal>

        <div className="avatar-row">
          {humans.map((person, index) => (
            <Reveal key={person.initials} delay={index * 0.04}>
              <Avatar {...person} />
            </Reveal>
          ))}
        </div>

        <p className="caption mt-5">{humansMeta.note}</p>

        <a className="issues-card" href={humansMeta.issues.href}>
          <CircleDot size={18} strokeWidth={2} aria-hidden="true" />
          <span className="issues-text">{humansMeta.issues.text}</span>
          <span className="link-draw issues-link">
            {humansMeta.issues.linkLabel}
            <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
          </span>
        </a>
      </div>
    </section>
  )
}
