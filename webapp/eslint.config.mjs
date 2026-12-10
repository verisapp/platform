import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // The public site is ported 1:1 from the static prototype: its vanilla scripts (public/js) run per page,
    // so site links are plain <a> (full page loads), images are plain <img> with fixed sizes, the stylesheets are
    // the prototype's own files in public/css, and copy keeps its plain apostrophes.
    files: ["app/(site)/**", "app/not-found.tsx", "app/layout.tsx", "app/(app)/app/layout.tsx", "components/site/**"],
    rules: {
      "@next/next/no-html-link-for-pages": "off",
      "@next/next/no-img-element": "off",
      "@next/next/no-css-tags": "off",
      "react/no-unescaped-entities": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Build output and the prototype's unchanged browser scripts.
    ".open-next/**",
    ".wrangler/**",
    "public/**",
  ]),
]);

export default eslintConfig;
