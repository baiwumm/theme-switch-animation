type Props = {
  initials: string
  name: string
  role: string
}

/** 头像:键盘可达(hover/focus 出 tooltip),触屏端 tooltip 随媒体查询隐藏 */
export function Avatar({ initials, name, role }: Props) {
  return (
    <div
      className="avatar"
      role="img"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: tooltip 靠键盘 focus 显形,可聚焦是刻意的
      tabIndex={0}
      aria-label={`${name},${role}`}
    >
      <span aria-hidden="true">{initials}</span>
      <span className="avatar-tip" aria-hidden="true">
        <span className="avatar-tip-name">{name}</span>
        <span className="avatar-tip-role">{role}</span>
      </span>
    </div>
  )
}
