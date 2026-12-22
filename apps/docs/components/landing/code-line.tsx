import type { CodeLine as CodeLineData } from '@/constants/content'

type Props = {
  line: CodeLineData
  /** output 行当前已打出的字符数;普通行不传 */
  typed?: number
}

export function CodeLine({ line, typed }: Props) {
  if (line.output) {
    const text = line.tokens.map((token) => token.text).join('')
    const visible = typeof typed === 'number' ? text.slice(0, typed) : text
    return (
      <span className="code-line code-line--output">
        <span className="tok-com">{visible}</span>
        {typeof typed === 'number' && typed < text.length ? (
          <span className="caret" aria-hidden="true" />
        ) : null}
      </span>
    )
  }

  return (
    <span className="code-line">
      {line.tokens.map((token, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: tokens 是静态字面量,顺序恒定
        <span key={index} className={`tok-${token.t}`}>
          {token.text}
        </span>
      ))}
    </span>
  )
}

export function lineText(line: CodeLineData) {
  return line.tokens.map((token) => token.text).join('')
}
