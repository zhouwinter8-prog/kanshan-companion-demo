import { handleRequest } from '../server.js';

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const route = url.searchParams.get('__kanshan_path');
  // Rewrites provide the matched API path even if the runtime uses the function's URL.
  if (route !== null) {
    url.pathname = '/api/' + route;
    url.searchParams.delete('__kanshan_path');
    req.url = url.pathname + url.search;
  }
  return handleRequest(req, res);
}
