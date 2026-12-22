'use client'

import { ArrowRight, CircleDot } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'

import { Avatar } from '@/components/landing/avatar'
import { Eyebrow } from '@/components/landing/eyebrow'
import { Reveal } from '@/components/landing/reveal'
import { humans, humansMeta } from '@/constants/content'
import { EASE_OUT } from '@/lib/motion'

export function HumansSection() {
  const reduce = useReducedMotion()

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
            <motion.div
              key={person.initials}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.4 }}
              transition={{
                duration: 0.35,
                ease: EASE_OUT,
                delay: index * 0.04,
              }}
            >
              <Avatar {...person} />
            </motion.div>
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
