#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerWorkTools } from './tools/work.js';
const server = new McpServer({
    name: 'commando-ai',
    version: '1.0.0',
});
// Always register the token-authenticated Request -> Done work tools.
registerWorkTools(server);
async function registerLegacyTools() {
    const [{ registerProjectTools }, { registerTaskTools }, { registerSprintTools }, { registerWorkflowTools }, { registerAITools }, { registerProductivityTools },] = await Promise.all([
        import('./tools/project.js'),
        import('./tools/tasks.js'),
        import('./tools/sprints.js'),
        import('./tools/workflow.js'),
        import('./tools/ai.js'),
        import('./tools/productivity.js'),
    ]);
    registerProjectTools(server);
    registerTaskTools(server);
    registerSprintTools(server);
    registerWorkflowTools(server);
    registerAITools(server);
    registerProductivityTools(server);
}
async function main() {
    if (process.env.COMMANDO_LEGACY_DB === '1') {
        await registerLegacyTools();
    }
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error('Commando-AI MCP server running on stdio');
}
main().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
});
