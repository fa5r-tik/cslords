import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: { extend: { colors: { neon: "#3b82f6", neonred: "#ff1a1a" },
    fontFamily: { sans: ["var(--font-cairo)", "var(--font-inter)", "sans-serif"] } } },
  plugins: [],
} satisfies Config;
