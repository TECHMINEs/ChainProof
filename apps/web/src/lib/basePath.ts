/** Prefix for files in public/: '' when served at the root, '/ChainProof' on GitHub Pages. */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

/** True only in the browser demo, where sample data stands in for the API. */
export const IS_DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
