const routeParameter = '__tg_route';

function jsonError(res, status, message) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: message }));
}

// The rewrite supplies a path in a reserved query parameter. Forward the same
// Node request and response objects so request bodies and streams stay intact.
export function createRouteAdapter(application) {
  return function routeAdapter(req, res) {
    const url = new URL(req.url, 'http://localhost');
    if (url.searchParams.has('__tg_reject')) return jsonError(res, 400, 'Invalid routing parameters');
    const routes = url.searchParams.getAll(routeParameter);
    if (routes.length !== 1) return jsonError(res, 400, 'Invalid routing parameters');
    const route = routes[0];
    if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(route) || route === 'dispatch') {
      return jsonError(res, 404, 'Not found');
    }
    url.searchParams.delete(routeParameter);
    const query = url.searchParams.toString();
    const path = route === 'mcp' ? '/mcp' : '/api/' + route;
    req.url = path + (query ? '?' + query : '');
    application.emit('request', req, res);
  };
}
