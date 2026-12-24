import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: { colors: { ink: "#111111", paper: "#F7F7F5", muted: "#777873", line: "#E7E7E3" } } },
  plugins: [],
};
export default config;
