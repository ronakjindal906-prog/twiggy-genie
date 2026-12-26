import test from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Commerce } from './commerce.js';
import { createMcpServer } from './mcp-server.js';
import { toolList } from './tools.js';

test('SDK client sees the eight commerce input and output schemas', async () => {
  const names = ['search_restaurants','get_menu','add_to_cart','view_cart',
    'preview_order','place_order','track_order','cancel_order'];
  const server = createMcpServer(new Commerce());
  const client = new Client({ name:'twiggy-schema-check', version:'1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(t => t.name).sort(), [...names].sort());
    for (const tool of tools) {
      const expected = toolList.find(t => t.name === tool.name);
      assert.equal(tool.inputSchema.type, 'object');
      assert.deepEqual([...(tool.inputSchema.required ?? [])].sort(), [...expected.inputSchema.required].sort());
      assert.deepEqual(Object.keys(tool.inputSchema.properties ?? {}).sort(), Object.keys(expected.inputSchema.properties).sort());
      for (const [key, schema] of Object.entries(expected.inputSchema.properties)) {
        assert.equal(tool.inputSchema.properties[key].type, schema.type, `${tool.name}.${key}`);
        if (schema.enum) assert.deepEqual(tool.inputSchema.properties[key].enum, schema.enum);
      }
      assert.equal(tool.outputSchema?.type, 'object', `${tool.name} output`);
      assert.ok(tool.outputSchema.properties?.result, `${tool.name} result schema`);
    }
    const cart = await client.callTool({ name:'view_cart', arguments:{} });
    assert.equal(cart.isError, undefined);
    assert.equal(cart.structuredContent.result.total, 0);
    const search = await client.callTool({ name:'search_restaurants', arguments:{ cuisine:'South Indian' } });
    assert.equal(search.isError, undefined);
    assert.ok(search.structuredContent.result.length > 0);
  } finally {
    await client.close();
    await server.close();
  }
});
