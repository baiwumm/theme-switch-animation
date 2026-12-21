'use client'

import { useState } from 'react'

import { Eyebrow } from '@/components/landing/eyebrow'
import { LogEntry } from '@/components/landing/log-entry'
import { Reveal } from '@/components/landing/reveal'
import { changelog } from '@/constants/content'

/** 更新日志手风琴:默认展开最新一条,同一时间只开一条 */
export function ChangelogSection() {
  const [openIndex, setOpenIndex] = useState(0)

  return (
    <section
      className="section bg-default"
      id="changelog"
      aria-labelledby="changelog-title"
    >
      <div className="container-narrow">
        <Reveal>
          <Eyebrow>{changelog.eyebrow}</Eyebrow>
          <h2 className="display-2 mt-3" id="changelog-title">
            {changelog.title}
          </h2>
        </Reveal>

        <div className="log-list">
          {changelog.entries.map((entry, index) => (
            <Reveal key={entry.version} delay={index * 0.05}>
              <LogEntry
                entry={entry}
                open={index === openIndex}
                onToggle={() => setOpenIndex(index === openIndex ? -1 : index)}
              />
            </Reveal>
          ))}
        </div>

        <p className="log-close">{changelog.closing}</p>
      </div>
    </section>
  )
}
