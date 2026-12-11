// The app's one API client instance. The app configures it once at start (base URL from settings); every reader
// calls api() so tests can swap the whole client with configureApi.
import { makeApi, type Api, type ApiOptions } from './client';

let current: Api = makeApi();

export function configureApi(options: ApiOptions): void { current = makeApi(options); }
export function api(): Api { return current; }

export { makeApi, readError, type Api, type ApiError, type ApiOptions, type Result } from './client';
