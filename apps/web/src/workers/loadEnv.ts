// Loads apps/web/.env* the way Next.js does. Import it first: other modules read process.env on load.
import path from 'path';
import { loadEnvConfig } from '@next/env';

loadEnvConfig(path.join(__dirname, '../..'));
