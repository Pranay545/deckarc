import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#0D1016",
        "paper-deep": "#07080B",
        "paper-light": "#12161F",
        ink: "#F4F1EA",
        "ink-soft": "#BDBAB2",
        "ink-faint": "#A1A1AA",
        line: "#21252E",
        "line-strong": "#343A46",
        accent: "#F59E0B",
        "accent-deep": "#B45309",
        crimson: "#E11D48",
        "crimson-soft": "#2A0D17",
        olive: "#A3E635",
        "olive-soft": "#1B230D",
        gold: "#FBBF24",
        "gold-soft": "#2A2110",
        rust: "#FB7185",
        "rust-soft": "#2B1118",
        sky: "#7DD3FC",
        "sky-soft": "#0D2430",
        hardware: "#07080B",
        "hardware-soft": "#10131A",
        "hardware-line": "#2A303C",
        "hardware-ink": "#F4F1EA",
        "hw-glow": "#F59E0B"
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "Georgia", "serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"]
      },
      boxShadow: {
        panel: "0 1px 0 rgba(0, 0, 0, 0.4)",
        lifted: "0 34px 90px -40px rgba(0, 0, 0, 0.95)"
      }
    }
  },
  plugins: []
};

export default config;
