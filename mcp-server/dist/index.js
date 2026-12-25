#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerWorkTools } from './tools/work.js';
// Closer's tools for your editor's AI: read a brief, start a branch, check the work, close it.
// They call the Closer app with your personal token (COMMANDO_URL + COMMANDO_TOKEN).
const server = new McpServer({
    name: 'closer',
    version: '1.0.0',
});
registerWorkTools(server);
async function main() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error('Closer MCP server running on stdio');
}
main().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
});
