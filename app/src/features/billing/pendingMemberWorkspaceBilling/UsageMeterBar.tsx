type Props = {
  used: number;
  cap: number;
  color: string;
  trackBackground?: string;
  /** Bar height in px; default 9 */
  height?: number;
  /** Passed from call sites for display variants; width math unchanged from legacy */
  uncapped?: boolean;
};

/**
 * Slim usage strip. Optional `height`/`uncapped` match legacy call sites (behavior preserved).
 */
export function UsageMeterBar({ used, cap, color, trackBackground, height = 9 }: Props) {
  const capFinite = Number.isFinite(cap) && cap > 0;
  const pct = capFinite ? Math.min(100, Math.max(0, (used / cap) * 100)) : 0;
  return (
    <div
      style={{
        height,
        borderRadius: 999,
        background:
          trackBackground || 'linear-gradient(180deg, rgba(15,23,42,0.06), rgba(15,23,42,0.04))',
        overflow: 'hidden',
        marginTop: 6,
      }}
    >
      <div
        style={{
          height: '100%',
          width: `${pct}%`,
          borderRadius: 999,
          background: `linear-gradient(90deg, ${color}, ${color}dd)`,
          boxShadow: pct > 0 ? `0 0 12px ${color}44` : 'none',
          transition: 'width 0.5s cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      />
    </div>
  );
}
