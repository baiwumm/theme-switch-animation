'use client'

import { Plus } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'

import { EASE_IO } from '@/lib/motion'

type Entry = {
  version: string
  kind: 'minor' | 'patch'
  summary: string
  body: string
}

type Props = {
  entry: Entry
  open: boolean
  onToggle: () => void
}

/** 单条版本记录:motion 高度过渡的手风琴,`+` 旋 45° 变 `×`,展开时圆点填绿 */
export function LogEntry({ entry, open, onToggle }: Props) {
  const reduce = useReducedMotion()
  const panelId = `log-${entry.version.replace(/\./g, '-')}`
  const triggerId = `${panelId}-trigger`

  return (
    <article className="log-entry" data-open={open}>
      <h3>
        <button
          type="button"
          id={triggerId}
          className="log-header"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
        >
          <span className="log-version">
            <span
              className="log-dot"
              data-kind={entry.kind}
              aria-hidden="true"
            />
            <span className="sr-only">版本 </span>
            {entry.version}
          </span>
          <span className="log-summary">{entry.summary}</span>
          <span className="log-chevron" aria-hidden="true">
            <Plus size={16} strokeWidth={2} />
          </span>
        </button>
      </h3>

      <motion.div
        className="log-body"
        id={panelId}
        role="region"
        aria-labelledby={triggerId}
        aria-hidden={!open}
        inert={!open}
        initial={false}
        animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }}
        transition={
          reduce ? { duration: 0 } : { duration: 0.24, ease: EASE_IO }
        }
      >
        <div className="log-body-inner">
          <p className="log-copy">{entry.body}</p>
        </div>
      </motion.div>
    </article>
  )
}
