// Routing, body parsing and error responses. A route is { method, path, takesBody, handle }.
import { createServer } from 'node:http';

const MAX_BODY_BYTES = 1024 * 1024;

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const invalidBody = () => new ApiError(400, 'Invalid request body');

async function readObject(request) {
  const chunks = [];
  let size = 0;
  // An oversized body is read to the end but not kept, so the client still gets the response.
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  if (size > MAX_BODY_BYTES) throw invalidBody();

  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw invalidBody();
  }
  if (body === null || typeof body !== 'object' || Array.isArray(body)) throw invalidBody();
  return body;
}

async function handle(routes, request) {
  const [path, ...rest] = request.url.split('?');
  const query = new URLSearchParams(rest.join('?'));
  for (const route of routes) {
    const match = request.method === route.method && path.match(route.path);
    if (!match) continue;
    const body = route.takesBody ? await readObject(request) : undefined;
    return route.handle({ params: match.slice(1), query, body });
  }
  throw new ApiError(404, 'Not found');
}

function send(response, status, payload) {
  if (payload === undefined) {
    response.writeHead(status).end();
    return;
  }
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(payload));
}

export function createApiServer(routes) {
  return createServer(async (request, response) => {
    try {
      const { status, payload } = await handle(routes, request);
      send(response, status, payload);
    } catch (error) {
      if (error instanceof ApiError) {
        send(response, error.status, { error: error.message });
        return;
      }
      console.error(error);
      send(response, 500, { error: 'Internal server error' });
    }
  });
}
