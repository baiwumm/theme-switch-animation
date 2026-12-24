'use client'

import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

type Props = {
  text: string
  label?: string
}

/**
 * 复制按钮:剪贴板不可用时回落 execCommand。
 * execCommand 返回布尔值——false 表示浏览器实际没写入（CSP、只读文档、权限拒绝），
 * 此时不能显示"已复制"；两条路径都失败就保持原样，让用户重试。
 */
export function CopyButton({ text, label = '复制' }: Props) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    return () => window.clearTimeout(timer.current)
  }, [])

  async function copy() {
    let ok = false
    try {
      await navigator.clipboard.writeText(text)
      ok = true
    } catch {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      try {
        ok = document.execCommand('copy')
      } catch {
        ok = false
      } finally {
        document.body.removeChild(area)
      }
    }
    if (!ok) return
    setCopied(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 1400)
  }

  return (
    <button
      type="button"
      className="copy-btn"
      data-copied={copied}
      onClick={copy}
      aria-label={copied ? `${label}:已复制` : `${label}安装命令`}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      <span>{copied ? '已复制 ✓' : label}</span>
      <span className="sr-only" aria-live="polite">
        {copied ? '已复制到剪贴板' : ''}
      </span>
    </button>
  )
}
