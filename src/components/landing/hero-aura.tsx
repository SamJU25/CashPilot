/**
 * Full-viewport ambient backdrop (`fixed inset-0`) so there is never a mid-page
 * cutoff seam behind sections: soft drifting radial daylight aura only.
 */
export function HeroAura() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="cp-hero-aura absolute -inset-6 will-change-transform" />
    </div>
  );
}
