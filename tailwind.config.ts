import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#071019",
        surface: "#f9faf8",
        mint: "#98f5ca",
        lime: "#d5fe70",
        ocean: "#54d4ff"
      },
      fontFamily: {
        sans: ["'Manrope'", "system-ui", "sans-serif"],
        display: ["'Space Grotesk'", "system-ui", "sans-serif"]
      },
      boxShadow: {
        panel: "0 24px 80px rgba(7, 16, 25, 0.1)"
      }
    }
  },
  plugins: []
};

export default config;
