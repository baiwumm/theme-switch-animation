'use client'

import { useEffect, useState } from 'react'

import { site } from '@/constants/content'

/**
 * GitHub stars:静态导出站点无法内嵌构建后的实时值,挂载后向 GitHub 公共
 * API 补一次请求(未授权限额 60 次/时/IP,低流量站足够);失败或超时回落
 * constants/content.ts 的静态快照。首帧先渲染快照值,避免水合不一致。
 */
export function StarCount() {
  const [stars, setStars] = useState(site.stars)

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 4000)
    fetch('https://api.github.com/repos/baiwumm/theme-switch-animation', {
      signal: controller.signal,
    })
      .then((res) =>
        res.ok ? res.json() : Promise.reject(new Error(String(res.status))),
      )
      .then((data: { stargazers_count?: number }) => {
        if (typeof data.stargazers_count === 'number') {
          setStars(data.stargazers_count)
        }
      })
      .catch(() => {
        // 网络/API 不可用:保留静态快照
      })
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [])

  return <>{stars}</>
}
