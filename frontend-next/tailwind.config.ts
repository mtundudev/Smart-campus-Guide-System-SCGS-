import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          navy: "#0B2545",
          primary: "#0F2C59",
          secondary: "#F59E0B",
          amber: "#F5A623",
          route: "#1D6FD8",
          teal: "#0EA5E9",
          green: "#15803D",
          bg: "#F8FAFC",
          surface: "#FFFFFF",
          ink: "#1E293B",
          muted: "#64748B",
        },
      },
      fontFamily: {
        heading: ["var(--font-heading)", "Plus Jakarta Sans", "sans-serif"],
        body: ["var(--font-body)", "Inter", "sans-serif"],
      },
      boxShadow: {
        soft: "0 6px 20px rgba(11, 37, 69, 0.08)",
        float: "0 12px 34px rgba(11, 37, 69, 0.16)",
        card: "0 2px 10px rgba(11, 37, 69, 0.06)",
      },
    },
  },
  plugins: [],
};

export default config;
