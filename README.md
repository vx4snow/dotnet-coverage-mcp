# dotnet-coverage-mcp

An MCP server that helps AI agents (Claude Code, etc.) identify untested lines of code in C# .NET projects.

## What it does

Exposes two tools via the Model Context Protocol over Streamable HTTP:

| Tool | Description |
|------|-------------|
| `dotnet_run_coverage` | Runs `dotnet test --collect:"XPlat Code Coverage"` and returns the path to the generated Cobertura XML |
| `dotnet_get_untested_lines` | Parses the coverage XML and returns every uncovered line number for a given `.cs` file |

**Typical workflow with Claude Code:**
1. "Run coverage on `MyProject.sln`" → calls `dotnet_run_coverage`
2. "Which lines of `NotificationService.cs` are untested?" → calls `dotnet_get_untested_lines`
3. "Write unit tests for the untested lines in `NotificationService.cs`" → Claude writes tests targeting those exact lines

## Prerequisites

- **Node.js** >= 18
- **dotnet CLI** in your PATH
- Your test project must have [`coverlet.collector`](https://github.com/coverlet-coverage/coverlet) installed:
  ```xml
  <PackageReference Include="coverlet.collector" Version="*" />
  <PackageReference Include="Microsoft.NET.Test.Sdk" Version="*" />
  ```

## Setup

```bash
git clone https://github.com/vx4snow/dotnet-coverage-mcp.git
cd dotnet-coverage-mcp
npm install
npm run build
```

## Running the server

```bash
npm start
# Server listens on http://localhost:3000/mcp
```

To use a different port:
```bash
PORT=4000 npm start
```

## Adding to Claude Code

```bash
claude mcp add --transport http --scope user dotnet-coverage http://localhost:3000/mcp
```

Or add manually to `~/.claude.json`:
```json
{
  "mcpServers": {
    "dotnet-coverage": {
      "type": "http",
      "url": "http://localhost:3000/mcp"
    }
  }
}
```

## Health check

```
GET http://localhost:3000/health
```

## Development

```bash
npm run dev   # tsx watch mode, auto-restarts on file changes
npm run build # compile TypeScript
```
