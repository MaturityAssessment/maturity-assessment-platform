import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-conic":
          "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      colors: {
        portal: {
          action: "rgb(var(--portal-action) / <alpha-value>)",
          "action-hover": "rgb(var(--portal-action-hover) / <alpha-value>)",
          50: "rgb(var(--portal-50) / <alpha-value>)",
          100: "rgb(var(--portal-100) / <alpha-value>)",
          200: "rgb(var(--portal-200) / <alpha-value>)",
          300: "rgb(var(--portal-300) / <alpha-value>)",
          400: "rgb(var(--portal-400) / <alpha-value>)",
          500: "rgb(var(--portal-500) / <alpha-value>)",
          600: "rgb(var(--portal-600) / <alpha-value>)",
          700: "rgb(var(--portal-700) / <alpha-value>)",
          800: "rgb(var(--portal-800) / <alpha-value>)",
          900: "rgb(var(--portal-900) / <alpha-value>)",
          950: "rgb(var(--portal-950) / <alpha-value>)",
        },
        background: "var(--background)",
        foreground: "var(--foreground)",
        card: {
          DEFAULT: "var(--card)",
          foreground: "var(--card-foreground)",
        },
        popover: {
          DEFAULT: "var(--popover)",
          foreground: "var(--popover-foreground)",
        },
        primary: {
          DEFAULT: "var(--primary)",
          foreground: "var(--primary-foreground)",
        },
        secondary: {
          DEFAULT: "var(--secondary)",
          foreground: "var(--secondary-foreground)",
        },
        muted: {
          DEFAULT: "var(--muted)",
          foreground: "var(--muted-foreground)",
        },
        accent: {
          DEFAULT: "var(--accent)",
          foreground: "var(--accent-foreground)",
        },
        destructive: {
          DEFAULT: "var(--destructive)",
          foreground: "var(--destructive-foreground)",
        },
        border: "var(--border)",
        input: "var(--input)",
        ring: "var(--ring)",
        chart: {
          "1": "var(--chart-1)",
          "2": "var(--chart-2)",
          "3": "var(--chart-3)",
          "4": "var(--chart-4)",
          "5": "var(--chart-5)",
        },
      },
      animation: {
        "infinite-slider": "infiniteSlider 25s linear infinite",
      },
      keyframes: {
        infiniteSlider: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(calc(-150px * 5))" },
        },
      },
    },
  },
  plugins: [
    require("tailwindcss-animate"),
    require("@tailwindcss/forms"),
    require("tailwind-scrollbar"),
    require("@tailwindcss/container-queries"),
  ],
};
export default config;
