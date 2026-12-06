import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#141414",
        canvas: "#dcdbd7",
        frame: "#e6e5e1",
        tray: "#f1f0ec",
        line: "#eceae6",
        muted: "#8a8a85",
        forest: { DEFAULT: "#2f5d45", deep: "#1e2a22", soft: "#3c7156" },
        mint: "#8dbf9e",
        sand: "#e6d6a3",
        mist: "#bfcbd1",
        lilac: "#b1add8",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 1px 0 rgba(255,255,255,.9) inset, 0 10px 28px -14px rgba(40,40,30,.14)",
        pill: "0 1px 0 rgba(255,255,255,.9) inset, 0 6px 18px -10px rgba(40,40,30,.18)",
      },
    },
  },
  plugins: [],
};

export default config;
