import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        greenhouse: {
          50: "#f0f7f1",
          100: "#dcecdf",
          200: "#bcdac2",
          300: "#8fbf99",
          400: "#5f9d6d",
          500: "#3f8250",
          600: "#2f6a3f",
          700: "#275434",
          800: "#21432c",
          900: "#1b3724",
        },
        leaf: {
          400: "#7cc47f",
          500: "#57ad5c",
        },
        surface: "#ffffff",
      },
      boxShadow: {
        card: "0 1px 2px rgba(16, 40, 24, 0.04), 0 1px 3px rgba(16, 40, 24, 0.06)",
        "card-hover": "0 4px 12px rgba(16, 40, 24, 0.10)",
      },
      fontFamily: {
        sans: [
          "Inter",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
    },
  },
  plugins: [],
} satisfies Config;
