'use client'

import { Plus } from 'lucide-react'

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

/**
 * 单条版本记录:高度动画由 globals.css 的 grid-template-rows 0fr↔1fr
 * 过渡完成(零 motion),`+` 旋 45° 变 `×`,展开时圆点填绿。
 */
export function LogEntry({ entry, open, onToggle }: Props) {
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

      <section
        className="log-body"
        id={panelId}
        aria-labelledby={triggerId}
        aria-hidden={!open}
        inert={!open}
      >
        <div className="log-body-inner">
          <p className="log-copy">{entry.body}</p>
        </div>
      </section>
    </article>
  )
}
