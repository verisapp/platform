// Icon sprite of the landing page, ported from prototype/index.html. Every arrow, chevron, plus and
// close mark is an SVG icon, never a typed character.

export function LandingSprite() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <symbol id="i-chevron" viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5" /></symbol>
      <symbol id="i-arrow" viewBox="0 0 16 16"><path d="M3 8h10M9 4l4 4-4 4" /></symbol>
      <symbol id="i-arrow-up-right" viewBox="0 0 16 16"><path d="M5 11 11 5M6 5h5v5" /></symbol>
      <symbol id="i-close" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" /></symbol>
      <symbol id="i-plus" viewBox="0 0 16 16"><path d="M8 3v10M3 8h10" /></symbol>
      <symbol id="i-file" viewBox="0 0 20 20"><path d="M5 2.5h7l3.5 3.5v11.5h-10.5z" /><path d="M12 2.5V6h3.5M7.5 10.5h5M7.5 13.5h5" /></symbol>
      <symbol id="i-rule" viewBox="0 0 20 20"><rect x="3" y="3" width="14" height="14" rx="3" /><path d="M7 10l2 2 4-4.5" /></symbol>
      <symbol id="i-size" viewBox="0 0 20 20"><path d="M3 17h14M5 17V9M10 17V4M15 17v-6" /></symbol>
      <symbol id="i-drop" viewBox="0 0 20 20"><path d="M3 5l5 6 3-3 6 7" /><path d="M13 15h4v-4" /></symbol>
      <symbol id="i-clock" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7" /><path d="M10 6v4l2.5 2" /></symbol>
      <symbol id="i-coins" viewBox="0 0 20 20"><ellipse cx="8" cy="6" rx="5" ry="2.5" /><path d="M3 6v4c0 1.4 2.2 2.5 5 2.5M3 10v4c0 1.4 2.2 2.5 5 2.5" /><ellipse cx="13" cy="11" rx="4.5" ry="2.2" /><path d="M8.5 11v3.5c0 1.2 2 2.2 4.5 2.2s4.5-1 4.5-2.2V11" /></symbol>
      <symbol id="i-wave" viewBox="0 0 20 20"><path d="M2 12c2.5 0 2.5-6 5-6s2.5 8 5 8 2.5-5 5-5h1" /></symbol>
      <symbol id="i-scale" viewBox="0 0 20 20"><path d="M10 3v14M5 17h10M4 7h12M4 7l-2 5h4zM16 7l-2 5h4z" /></symbol>
      <symbol id="i-link" viewBox="0 0 20 20"><path d="M8.5 11.5a3 3 0 0 0 4.2 0l2.6-2.6a3 3 0 0 0-4.2-4.2l-.9.9" /><path d="M11.5 8.5a3 3 0 0 0-4.2 0l-2.6 2.6a3 3 0 0 0 4.2 4.2l.9-.9" /></symbol>
      <symbol id="i-repeat" viewBox="0 0 20 20"><path d="M4 9V7.5A2.5 2.5 0 0 1 6.5 5H16M13 2l3 3-3 3M16 11v1.5a2.5 2.5 0 0 1-2.5 2.5H4M7 18l-3-3 3-3" /></symbol>
      <symbol id="i-lock" viewBox="0 0 20 20"><rect x="4" y="9" width="12" height="8.5" rx="2" /><path d="M7 9V6.5a3 3 0 0 1 6 0V9" /></symbol>
      <symbol id="i-monitor" viewBox="0 0 20 20"><rect x="2.5" y="3.5" width="15" height="10" rx="1.5" /><path d="M7 17h6M10 13.5V17" /></symbol>
      <symbol id="i-trash" viewBox="0 0 20 20"><path d="M3.5 5.5h13M8 5.5V3.5h4v2M5.5 5.5l.8 11h7.4l.8-11" /></symbol>
      <symbol id="i-flag" viewBox="0 0 20 20"><path d="M4.5 17.5V3M4.5 3.5h10l-2 3.5 2 3.5h-10" /></symbol>
    </svg>
  );
}
