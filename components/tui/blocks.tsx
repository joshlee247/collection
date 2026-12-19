export function BlockBar({ ratio, color, width = 16 }: { ratio: number; color: string; width?: number }) {
  const count = ratio <= 0 ? 0 : Math.max(1, Math.round(Math.min(1, ratio) * width))
  return (
    <span aria-hidden="true" className="tui-blocks" style={{ color }}>
      {"█".repeat(count)}
    </span>
  )
}
