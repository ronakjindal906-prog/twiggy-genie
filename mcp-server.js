import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';
import { callTool, toolList } from './tools.js';

const requiredTools = new Set([
  'search_restaurants',
  'get_menu',
  'add_to_cart',
  'view_cart',
  'preview_order',
  'place_order',
  'track_order',
  'cancel_order'
]);

function toZod(schema) {
  if (Array.isArray(schema.type)) {
    return z.union(schema.type.map(type => toZod({ ...schema, type })));
  }
  if (schema.type === 'null') return z.null();
  if (schema.type === 'string') {
    return schema.enum ? z.enum(schema.enum) : z.string();
  }
  if (schema.type === 'integer') return z.number().int();
  if (schema.type === 'number') return z.number();
  if (schema.type === 'boolean') return z.boolean();
  if (schema.type === 'array') return z.array(toZod(schema.items));
  if (schema.type === 'object') return z.object(toShape(schema)).passthrough();
  throw new Error(`Unsupported MCP schema type: ${schema.type}`);
}

function toShape(schema) {
  const shape = {};
  for (const [key, value] of Object.entries(schema.properties ?? {})) {
    const field = toZod(value);
    shape[key] = (schema.required ?? []).includes(key) ? field : field.optional();
  }
  return shape;
}

export function createMcpServer(commerce, onToolChange = async () => {}) {
  const server = new McpServer(
    { name: 'twiggy-genie', version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  for (const tool of toolList.filter(item => requiredTools.has(item.name))) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: toShape(tool.inputSchema),
        outputSchema: toShape(tool.outputSchema)
      },
      async args => {
        try {
          const result = callTool(commerce, tool.name, args);
          if (['add_to_cart', 'preview_order', 'place_order', 'cancel_order'].includes(tool.name)) {
            await onToolChange(tool.name);
          }
          return {
            content: [{ type: 'text', text: JSON.stringify(result) }],
            structuredContent: { result }
          };
        } catch (error) {
          return {
            isError: true,
            content: [{ type: 'text', text: error.message }]
          };
        }
      }
    );
  }

  return server;
}

export async function handleMcp(req, res, commerce, onToolChange = async () => {}) {
  const server = createMcpServer(commerce, onToolChange);

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  });

  try {
    await server.connect(transport);
    await transport.handleRequest(req, res);
  } finally {
    await server.close().catch(() => {});
  }
}
