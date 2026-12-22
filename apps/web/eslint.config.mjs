import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // New in eslint-plugin-react-hooks 7: they flag the pages' fetch-on-mount effects, which work as intended
    rules: {
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/purity': 'warn',
    },
  },
  // Root .js files are CommonJS build configuration
  globalIgnores(['.next/**', 'out/**', 'public/**', 'next-env.d.ts', '*.js']),
]);
