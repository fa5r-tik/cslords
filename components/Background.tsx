export default function Background() {
  return (
    <>
      <picture>
        <source media="(max-width: 639px)" srcSet="/bg/phone%20web%20prev2.png" />
        <source media="(max-width: 1023px)" srcSet="/bg/tablie%20web%20prev2.png" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/bg/desktop%20web%20prev%20(2).png"
          alt=""
          fetchPriority="high"
          className="fixed inset-0 -z-20 h-full w-full object-cover object-center opacity-35"
        />
      </picture>
      <div className="smoke" />
      <div className="fixed inset-0 -z-10 bg-gradient-to-b from-[#05070B]/80 via-[#05070B]/85 to-[#05070B]" />
    </>
  );
}
