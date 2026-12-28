export function BrandMark() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="9" fill="#111827" />
      <path
        d="M9.5 16.5C9.5 12.634 12.634 9.5 16.5 9.5C19.04 9.5 21.26 10.852 22.49 12.875"
        stroke="#34D399"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M22.5 15.5C22.5 19.366 19.366 22.5 15.5 22.5C12.96 22.5 10.74 21.148 9.51 19.125"
        stroke="#F5F3EE"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M19.8 12.8H22.8V9.8"
        stroke="#34D399"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="16" r="2.2" fill="#34D399" />
    </svg>
  );
}

export function StatusPill({ value }) {
  const raw = String(value || "UNKNOWN");
  const key = raw.toLowerCase();
  return (
    <span className={`pill pill-${key}`}>
      <span className="pill-dot" />
      {raw.replaceAll("_", " ")}
    </span>
  );
}
