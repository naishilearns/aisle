// 24px grid, 2px stroke, round caps/joins, currentColor — matches StoreIcon style.
// All icons are aria-hidden; the visible label next to them carries the accessible name.
export default function CategoryIcon({ category, size = 16, color = 'currentColor' }) {
  const attrs = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    style: { flexShrink: 0 },
  }

  switch (category) {
    case 'Produce':
      // Two-branch leaf with stem
      return (
        <svg {...attrs}>
          <path d="M12 22v-9" />
          <path d="M12 13C10 10 6 9 3 11c1 5 5 8 9 7" />
          <path d="M12 13c2-3 6-4 9-2-1 5-5 8-9 7" />
        </svg>
      )

    case 'Protein':
      // Fish silhouette with tail and eye
      return (
        <svg {...attrs}>
          <path d="M2 12c0 0 3-7 10-7 2 0 4 1 5 2l1 5-1 5c-1 1-3 2-5 2C5 19 2 12 2 12z" />
          <path d="M2 9l-1-2M2 15l-1 2" />
          <circle cx="16" cy="12" r="1.5" fill={color} stroke="none" />
        </svg>
      )

    case 'Dairy':
      // Milk carton: rectangular body with a pointed top
      return (
        <svg {...attrs}>
          <path d="M8 2h8l1 3H7L8 2z" />
          <path d="M6 5h12l-1 16H7L6 5z" />
          <path d="M9 10h6" />
        </svg>
      )

    case 'Frozen':
      // Classic 6-line snowflake
      return (
        <svg {...attrs}>
          <line x1="12" y1="2"    x2="12" y2="22" />
          <line x1="2"  y1="12"   x2="22" y2="12" />
          <line x1="4.9"  y1="4.9"  x2="19.1" y2="19.1" />
          <line x1="19.1" y1="4.9"  x2="4.9"  y2="19.1" />
          <line x1="12" y1="2"    x2="10" y2="6" />
          <line x1="12" y1="2"    x2="14" y2="6" />
          <line x1="12" y1="22"   x2="10" y2="18" />
          <line x1="12" y1="22"   x2="14" y2="18" />
        </svg>
      )

    case 'Pantry':
      // Jar with lid and label line
      return (
        <svg {...attrs}>
          <path d="M8 3h8v2H8V3z" />
          <path d="M7 5h10l1 15H6L7 5z" />
          <path d="M6 9h12" />
          <path d="M9 14h6" />
        </svg>
      )

    case 'Spices':
      // Chili pepper
      return (
        <svg {...attrs}>
          <path d="M14 2c0 2-1 3-2 4-2 1-4 4-3 8 1 3 4 5 7 4" />
          <path d="M9 18c-2 0-4-2-4-5 0-4 3-6 6-6" />
          <path d="M16 2c1 1 1 3 0 4" />
        </svg>
      )

    case 'Snacks':
      // Cookie circle with chocolate chip dots
      return (
        <svg {...attrs}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="9"    cy="10"   r="1.5" fill={color} stroke="none" />
          <circle cx="14.5" cy="9.5"  r="1.5" fill={color} stroke="none" />
          <circle cx="10.5" cy="14.5" r="1.5" fill={color} stroke="none" />
        </svg>
      )

    case 'Beverages':
      // Tapered cup with steam line
      return (
        <svg {...attrs}>
          <path d="M5 3h14l-2 16H7L5 3z" />
          <path d="M5 7h14" />
          <path d="M18 10c2 0 3 2 1 3" />
        </svg>
      )

    case 'Bakery':
      // Bread loaf: rounded top + rectangular base
      return (
        <svg {...attrs}>
          <path d="M6 11a6 6 0 0 1 12 0v3H6v-3z" />
          <path d="M4 14h16v6H4z" />
        </svg>
      )

    case 'Household':
      // Spray bottle
      return (
        <svg {...attrs}>
          <path d="M11 3h4v4h-4V3z" />
          <path d="M15 5h3" />
          <path d="M9 7h8l1 13H8L9 7z" />
          <path d="M9 11h8" />
          <path d="M18 7c2 1 3 3 2 5" />
        </svg>
      )

    case 'Bulk':
      // 3D box / crate
      return (
        <svg {...attrs}>
          <path d="M2 7l10-5 10 5v10L12 22 2 17V7z" />
          <path d="M2 7l10 5 10-5" />
          <path d="M12 12v10" />
        </svg>
      )

    default:
      // Generic circle-clock fallback
      return (
        <svg {...attrs}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 3" />
        </svg>
      )
  }
}
