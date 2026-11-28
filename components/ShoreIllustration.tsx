import type { JSX } from 'react';

/**
 * The drawing is the argument: a bottle leaves one Pioneer, a reply comes back
 * along a second path, and the returned bottle carries ink from a real person.
 * Colors follow docs/design/color-palette.md (semantic, not decorative).
 */
export function ShoreIllustration(): JSX.Element {
  return (
    <svg
      className="shore-illustration"
      viewBox="0 0 760 280"
      role="img"
      aria-label="A bottle sent to a verified Pioneer returns with a reply written in ink"
    >
      <defs>
        <marker id="shore-arrow-out" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="#c2410c" />
        </marker>
        <marker id="shore-arrow-back" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="#047857" />
        </marker>
      </defs>

      {/* Shore structure: lines, not boxes. */}
      <path className="shore-wave-line wave-one" d="M20 226 C130 212 220 240 330 226 S560 212 740 228" fill="none" stroke="#93c5fd" strokeWidth="3" />
      <path className="shore-wave-line wave-two" d="M20 246 C150 232 250 260 370 246 S600 232 740 248" fill="none" stroke="#dbeafe" strokeWidth="3" />
      <path className="shore-wave-line wave-three" d="M20 266 C150 252 250 280 370 266 S600 252 740 268" fill="none" stroke="#dbeafe" strokeWidth="3" />

      {/* Outbound journey and the verified return. */}
      <path className="journey-out" d="M184 104 C300 34 470 34 576 104" fill="none" stroke="#c2410c" strokeWidth="3" markerEnd="url(#shore-arrow-out)" />
      <path className="journey-back" d="M576 176 C470 246 300 246 184 176" fill="none" stroke="#047857" strokeWidth="3" markerEnd="url(#shore-arrow-back)" />
      <circle cx="184" cy="104" r="6" fill="#fed7aa" stroke="#c2410c" strokeWidth="2" />
      <circle cx="576" cy="176" r="6" fill="#a7f3d0" stroke="#047857" strokeWidth="2" />

      {/* Sender's bottle: cork in, note inside. */}
      <g className="bottle-out">
        <rect x="128" y="60" width="24" height="12" rx="3" fill="#fef3c7" stroke="#b45309" strokeWidth="2" />
        <path d="M132 72 h16 v16 l10 12 v62 a12 12 0 0 1 -12 12 h-12 a12 12 0 0 1 -12 -12 v-62 l10 -12 z" fill="#fed7aa" stroke="#c2410c" strokeWidth="3" />
        <path d="M130 126 c8 -7 16 7 24 0" fill="none" stroke="#374151" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Returned bottle: cork lifted, wet ink unfurled. */}
      <g className="bottle-back">
        <rect x="578" y="42" width="24" height="12" rx="3" transform="rotate(-14 590 48)" fill="#fef3c7" stroke="#b45309" strokeWidth="2" />
        <path d="M566 72 h16 v16 l10 12 v62 a12 12 0 0 1 -12 12 h-12 a12 12 0 0 1 -12 -12 v-62 l10 -12 z" fill="#a7f3d0" stroke="#047857" strokeWidth="3" />
        <path className="shore-ink" d="M562 132 C574 112 588 152 600 128" fill="none" stroke="#1e40af" strokeWidth="3" strokeLinecap="round" />
        <circle cx="600" cy="128" r="3" fill="#1e40af" />
      </g>

      {/* Free-floating labels: typography carries hierarchy, no extra boxes. */}
      <text x="140" y="190" fill="#64748b" fontSize="13" fontFamily="ui-sans-serif, system-ui, sans-serif">sent</text>
      <text x="380" y="46" fill="#c2410c" fontSize="13" fontFamily="ui-sans-serif, system-ui, sans-serif" textAnchor="middle">to one Pioneer</text>
      <text x="560" y="220" fill="#047857" fontSize="13" fontFamily="ui-sans-serif, system-ui, sans-serif">reply comes back</text>
      <text x="380" y="232" fill="#1e40af" fontSize="14" fontWeight="700" fontFamily="ui-sans-serif, system-ui, sans-serif" textAnchor="middle">written by a real human</text>
    </svg>
  );
}
