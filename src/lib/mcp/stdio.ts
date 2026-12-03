#!/usr/bin/env node
// Bridges stdio clients to the HTTP endpoint at `MARFA_DOCS_URL` (default the hosted site), because the Fumadocs source layer needs the bundler's aliases and does not load under plain Node.
// Register with a stdio-only client: `command: node`, `args: ["--experimental-strip-types", "/absolute/path/to/docs/src/lib/mcp/stdio.ts"]`.

import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { McpServer, fromJsonSchema } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';

const DOCS_URL = (process.env.MARFA_DOCS_URL ?? 'https://docs.marfa.so').replace(/\/+$/, '');
const MCP_URL = `${DOCS_URL}/mcp`;

const BRIDGE_NAME = 'marfa-docs';
const BRIDGE_VERSION = '1.0.0';

async function main(): Promise<void> {
  const upstream = new Client({ name: `${BRIDGE_NAME}-bridge`, version: BRIDGE_VERSION });
  await upstream.connect(new StreamableHTTPClientTransport(new URL(MCP_URL)));

  const instructions = upstream.getInstructions();
  const server = new McpServer(
    { name: BRIDGE_NAME, version: BRIDGE_VERSION },
    instructions ? { instructions } : undefined,
  );

  // The tool list is discovered from the remote, so this file never restates it.
  const { tools } = await upstream.listTools();
  for (const tool of tools) {
    server.registerTool(
      tool.name,
      {
        ...(tool.title ? { title: tool.title } : {}),
        ...(tool.description ? { description: tool.description } : {}),
        ...(tool.annotations ? { annotations: tool.annotations } : {}),
        // `tools/list` returns loosely typed JSON Schema, which `fromJsonSchema` accepts.
        inputSchema: fromJsonSchema(tool.inputSchema as Parameters<typeof fromJsonSchema>[0]),
        ...(tool.outputSchema
          ? { outputSchema: fromJsonSchema(tool.outputSchema as Parameters<typeof fromJsonSchema>[0]) }
          : {}),
      },
      async (args) => upstream.callTool({ name: tool.name, arguments: args as Record<string, unknown> }),
    );
  }

  await server.connect(new StdioServerTransport());
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`marfa-docs stdio bridge failed against ${MCP_URL}: ${message}`);
  process.exit(1);
});
