// Loads apps/web/.env* the way Next.js does. Import it first: other modules read process.env on load.
import path from 'path';
import { loadEnvConfig } from '@next/env';

const webRoot = path.join(__dirname, '../..');
loadEnvConfig(webRoot);
// The same folder the web app uses, whichever directory the worker is started from
process.env.UPLOAD_DIR ||= path.join(webRoot, '.uploads');
