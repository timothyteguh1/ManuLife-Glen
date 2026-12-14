import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Skill packages (npx skills add ...) — kode/demo pihak ketiga yang
    // di-symlink ke sini, bukan source project. Tanpa ini, ESLint ikut
    // nge-parse asset seperti three.min.js yang dibundel demo skill
    // WebGL/3D dan meledakkan jumlah masalah jadi puluhan ribu — bukan
    // hasil dari kode project, dan bikin `npm run lint` nggak kepakai.
    ".agents/**",
    // Edge Function Deno terpisah (runtime Deno, bukan Node/Next.js) —
    // import URL remote & global `Deno` bikin ESLint (dikonfigurasi buat
    // Next.js) salah nge-flag semuanya. Dicek independen lewat `deno check`
    // atau `supabase functions deploy`, bukan `npm run lint`.
    "supabase/functions/**",
  ]),
]);

export default eslintConfig;
