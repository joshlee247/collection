export function PageSkeleton() {
  return (
    <div className="tui-screen" aria-busy="true" aria-label="Loading">
      <div className="tui-window">
        <div className="tui-titlebar">
          <span className="tui-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <p className="tui-brand">
            <span aria-hidden="true">▲ </span>vault
          </p>
        </div>
        <div className="tui-body">
          <div className="tui-panel" style={{ margin: 12, height: 240 }} />
        </div>
      </div>
    </div>
  )
}