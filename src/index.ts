#!/usr/bin/env node
/**
 * dotnet-coverage-mcp
 *
 * MCP server that helps AI agents identify untested lines of code in C# .NET projects.
 * Exposes two tools:
 *   - dotnet_run_coverage: run dotnet test and collect Cobertura XML coverage data
 *   - dotnet_get_untested_lines: parse the XML and return uncovered line numbers for a source file
 *
 * Transport: Streamable HTTP (stateless, port 3000 by default)
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { Request, Response } from "express";
import { PORT } from "./constants.js";
import { registerRunCoverageTool } from "./tools/runCoverage.js";
import { registerGetUntestedLinesTool } from "./tools/getUntestedLines.js";

const server = new McpServer({
  name: "dotnet-coverage-mcp",
  version: "1.0.0",
});

registerRunCoverageTool(server);
registerGetUntestedLinesTool(server);

const app = express();
app.use(express.json());

app.post("/mcp", async (req: Request, res: Response) => {
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined, // stateless — no session management
    enableJsonResponse: true,
  });

  res.on("close", () => {
    transport.close().catch(() => {
      // ignore cleanup errors
    });
  });

  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", server: "dotnet-coverage-mcp", version: "1.0.0" });
});

app.listen(PORT, () => {
  console.error(`dotnet-coverage-mcp running on http://localhost:${PORT}/mcp`);
});
