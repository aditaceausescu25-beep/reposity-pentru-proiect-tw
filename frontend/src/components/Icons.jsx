const baseProps = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

export function IconSearch({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.8-3.8" />
    </svg>
  );
}

export function IconPlus({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconCart({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <circle cx="9" cy="20" r="1.5" />
      <circle cx="18" cy="20" r="1.5" />
      <path d="M2.5 3.5h2.6l2.2 11.2a1.8 1.8 0 0 0 1.8 1.5h8.6a1.8 1.8 0 0 0 1.8-1.4L21 7.5H6.1" />
    </svg>
  );
}

export function IconHeart({ size = 16, filled = false, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      {...baseProps}
      fill={filled ? "currentColor" : "none"}
    >
      <path d="M19.5 13.2 12 20.4l-7.5-7.2a5 5 0 0 1 7.1-7.1l.4.4.4-.4a5 5 0 0 1 7.1 7.1Z" />
    </svg>
  );
}

export function IconLeaf({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M11 20A7 7 0 0 1 4 13C4 7.5 11 4 20 4c0 9-3.5 16-9 16Z" />
      <path d="M4 20c2.5-2.5 5.5-5 10-7.5" />
    </svg>
  );
}

export function IconRecycle({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M7 19H4.8a1.8 1.8 0 0 1-1.5-2.7L5.6 12" />
      <path d="m11 19 8.2-.1a1.8 1.8 0 0 0 1.5-2.7L18.4 12" />
      <path d="M14.5 5.5 12 2 9.5 5.5" />
      <path d="M9.6 6.1 12 2l2.4 4.1 2.1 3.6" />
      <path d="m13 17-2 2 2 2" />
      <path d="M5.6 12 7.5 8.8" />
    </svg>
  );
}

export function IconMapPin({ size = 15, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 1 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.3" />
    </svg>
  );
}

export function IconMap({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2V6Z" />
      <path d="M9 4v14M15 6v14" />
    </svg>
  );
}

export function IconGrid({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </svg>
  );
}

export function IconCompare({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M7 16H3m0 0 3-3m-3 3 3 3" />
      <path d="M17 8h4m0 0-3-3m3 3-3 3" />
      <path d="M3 8h11a3 3 0 0 1 3 3v1" />
      <path d="M21 16H10a3 3 0 0 1-3-3v-1" />
    </svg>
  );
}

export function IconClock({ size = 14, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function IconTrash({ size = 15, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

export function IconSun({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2.5M12 19.5V22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M2 12h2.5M19.5 12H22M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
    </svg>
  );
}

export function IconMoon({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.8 6.8 0 0 0 11 11Z" />
    </svg>
  );
}

export function IconCheck({ size = 15, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

export function IconSparkles({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
      <path d="M19 3v3M20.5 4.5h-3M5 17v3M6.5 18.5h-3" />
    </svg>
  );
}

export function IconClose({ size = 15, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

export function IconArrowRight({ size = 15, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

export function IconSliders({ size = 15, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M4 6h16M4 12h16M4 18h16" />
      <circle cx="9" cy="6" r="2" fill="var(--card)" />
      <circle cx="15" cy="12" r="2" fill="var(--card)" />
      <circle cx="11" cy="18" r="2" fill="var(--card)" />
    </svg>
  );
}

export function IconArrowLeft({ size = 15, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

export function IconShare({ size = 15, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <path d="m8.3 13.3 7.4 4.4M15.7 6.3 8.3 10.7" />
    </svg>
  );
}

export function IconMaximize({ size = 15, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
    </svg>
  );
}

export function IconMessage({ size = 15, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-2.9-.4-4.1-1L3 21l1.5-5.1A8.5 8.5 0 1 1 21 12Z" />
    </svg>
  );
}

export function IconPackage({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="m12 2.8 8.5 4.7v9L12 21.2l-8.5-4.7v-9L12 2.8Z" />
      <path d="M12 21.2V12M20.5 7.5 12 12 3.5 7.5" />
    </svg>
  );
}

export function IconEdit({ size = 15, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5Z" />
    </svg>
  );
}

export function IconCard({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
      <path d="M2.5 10h19M7 15h4" />
    </svg>
  );
}

export function IconStar({ size = 15, filled = false, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      {...baseProps}
      fill={filled ? "currentColor" : "none"}
    >
      <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3Z" />
    </svg>
  );
}

export function IconThumbsUp({ size = 14, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M7 11v9H4a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1h3Zm0 0 3.7-6.8a1.6 1.6 0 0 1 2.9.8L13 9h5.4a2 2 0 0 1 2 2.4l-1.2 6.5A2.2 2.2 0 0 1 17 20H7" />
    </svg>
  );
}

export function IconShield({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M12 3 4.5 6.2v5.6c0 4.6 3.2 8.2 7.5 9.4 4.3-1.2 7.5-4.8 7.5-9.4V6.2L12 3Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function IconEye({ size = 16, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </svg>
  );
}

export function IconCommand({ size = 14, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3Z" />
    </svg>
  );
}

export function IconFilter({ size = 15, className = "" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} {...baseProps}>
      <path d="M3 5h18l-7 8.2V19l-4 2v-7.8L3 5Z" />
    </svg>
  );
}
