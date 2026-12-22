'use client'

import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'

import { CopyButton } from '@/components/landing/copy-button'
import { hero } from '@/constants/content'

/** 安装命令条:$ 提示符先落位,320ms 后命令淡入(打字感由时间差暗示) */
export function InstallStrip() {
  const reduce = useReducedMotion()
  const [ready, setReady] = useState(!reduce)

  useEffect(() => {
    if (reduce) {
      setReady(true)
      return
    }
    const timer = window.setTimeout(() => setReady(true), 320)
    return () => window.clearTimeout(timer)
  }, [reduce])

  return (
    <div className="install-strip">
      <span className="install-prompt" aria-hidden="true">
        $
      </span>
      {!ready ? <span className="caret" aria-hidden="true" /> : null}
      <motion.code
        className="install-command"
        initial={reduce ? false : { opacity: 0 }}
        animate={{ opacity: ready ? 1 : 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
      >
        {hero.install}
      </motion.code>
      <CopyButton text={hero.install} />
    </div>
  )
}
