import { createServer } from '../server.js';

// Reuse the local HTTP application without binding a listening port.
const application = createServer();

export default function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/mcp') req.url = '/mcp' + url.search;
  application.emit('request', req, res);
}
