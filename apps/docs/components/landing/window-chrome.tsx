/** 编辑器窗口红绿灯 chrome(纯装饰) */
export function WindowChrome({ title }: { title: string }) {
  return (
    <div className="chrome">
      <div className="chrome-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <span className="chrome-title">{title}</span>
    </div>
  )
}
