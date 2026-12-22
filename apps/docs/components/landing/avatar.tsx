type Props = {
  initials: string
  name: string
  role: string
  avatar?: string
}

/** 头像:有自托管 GitHub 头像就上图(圆形裁切),否则回落首字母;hover/focus 出 tooltip */
export function Avatar({ initials, name, role, avatar }: Props) {
  return (
    <div
      className="avatar"
      role="img"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: tooltip 靠键盘 focus 显形,可聚焦是刻意的
      tabIndex={0}
      aria-label={`${name},${role}`}
    >
      {avatar ? (
        // biome-ignore lint/performance/noImgElement: 头像小图且本地静态资源,不值得上 next/image
        <img src={avatar} alt="" className="avatar-img" loading="lazy" />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
      <span className="avatar-tip" aria-hidden="true">
        <span className="avatar-tip-name">{name}</span>
        <span className="avatar-tip-role">{role}</span>
      </span>
    </div>
  )
}
