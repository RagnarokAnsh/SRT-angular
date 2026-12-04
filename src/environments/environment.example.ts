import type { Environment } from './environment.type';

// Template for the two environment files, which are not in git. Copy it to
// environment.ts (development builds) and environment.prod.ts (production builds,
// `production: true`) and set apiUrl for each.
export const environment: Environment = {
  production: false,
  // The local backend (../local-dev/docker-compose.yml), the live server, or a backend on the
  // network (`php artisan serve --host 0.0.0.0`):
  apiUrl: 'http://localhost:8000/api',
  // apiUrl: 'https://ready.unilearn.org.in/sribackend/api',
  requestTimeoutMs: 30_000,
  idleTimeoutMinutes: 30,
};
