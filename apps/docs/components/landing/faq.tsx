'use client'

import { motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'

import { Eyebrow } from '@/components/landing/eyebrow'
import { Reveal } from '@/components/landing/reveal'
import { faqEntries } from '@/constants/content'
import { EASE_IO } from '@/lib/motion'

/**
 * FAQ(「版本记录」卡片手风琴的形态,motion height auto):
 * 编号当版本位、圆点统一 minor 观感;样式全在 globals.css 的 .log-*。
 * 默认展开第一条,同一时间只开一条。
 */
export function FaqSection() {
  const [openIndex, setOpenIndex] = useState(0)
  const reduce = useReducedMotion()

  return (
    <section
      className="section bg-default"
      id="faq"
      aria-labelledby="faq-title"
    >
      <div className="container-narrow">
        <Reveal>
          <Eyebrow>FAQ</Eyebrow>
          <h2 className="display-2 mt-3" id="faq-title">
            常见问题。
          </h2>
        </Reveal>

        <div className="log-list">
          {faqEntries.map((entry, index) => {
            const open = index === openIndex
            const panelId = `faq-${index}`
            const triggerId = `${panelId}-trigger`
            return (
              <Reveal key={entry.version} delay={index * 0.05}>
                <article className="log-entry" data-open={open}>
                  <h3>
                    <button
                      type="button"
                      id={triggerId}
                      className="log-header"
                      aria-expanded={open}
                      aria-controls={panelId}
                      onClick={() => setOpenIndex(open ? -1 : index)}
                    >
                      <span className="log-version">
                        <span
                          className="log-dot"
                          data-kind={entry.kind}
                          aria-hidden="true"
                        />
                        <span className="sr-only">问题 </span>
                        {entry.version}
                      </span>
                      <span className="log-summary">{entry.summary}</span>
                    </button>
                  </h3>

                  <motion.section
                    className="log-body"
                    id={panelId}
                    aria-labelledby={triggerId}
                    aria-hidden={!open}
                    inert={!open}
                    initial={false}
                    animate={{
                      height: open ? 'auto' : 0,
                      opacity: open ? 1 : 0,
                    }}
                    transition={
                      reduce
                        ? { duration: 0 }
                        : { duration: 0.24, ease: EASE_IO }
                    }
                  >
                    <div className="log-body-inner">
                      <p className="log-copy">{entry.body}</p>
                    </div>
                  </motion.section>
                </article>
              </Reveal>
            )
          })}
        </div>

        <p className="log-close">
          更多问题欢迎到 GitHub Discussions 或 Issues 提问。
        </p>
      </div>
    </section>
  )
}
