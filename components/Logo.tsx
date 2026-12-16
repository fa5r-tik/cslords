export default function Logo({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="10" fill="#090D14" />
      <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="9.25" stroke="#1E6EFF" strokeOpacity="0.55" strokeWidth="1.5" />
      <path d="M15 14L9.5 20L15 26" stroke="#3985FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M25 14L30.5 20L25 26" stroke="#3985FF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22 12L18 28" stroke="#F8FAFC" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
