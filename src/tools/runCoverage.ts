import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { runDotnetCoverage } from "../services/dotnetRunner.js";

const RunCoverageInputSchema = z.object({
  project_or_solution_path: z
    .string()
    .min(1)
    .describe(
      "Absolute or relative path to a .sln solution file or .csproj test project file to run coverage on"
    ),
  output_directory: z
    .string()
    .optional()
    .describe(
      "Optional directory where TestResults will be written. Defaults to a TestResults folder next to the project file."
    ),
});

export function registerRunCoverageTool(server: McpServer): void {
  server.registerTool(
    "dotnet_run_coverage",
    {
      title: "Run .NET Code Coverage",
      description: `Run \`dotnet test --collect:"XPlat Code Coverage"\` on a C# .NET solution or test project to generate a Cobertura XML coverage report.

Use this tool first before calling dotnet_get_untested_lines. Running tests can take time — run once and then query multiple source files against the same coverage report.

Args:
  - project_or_solution_path (string): Path to a .sln or .csproj file
  - output_directory (string, optional): Where to write TestResults (default: TestResults/ next to the project)

Returns:
  {
    "coverage_file": string,    // Absolute path to the generated coverage.cobertura.xml
    "tests_passed": number,     // Number of passing tests
    "tests_failed": number,     // Number of failing tests (coverage XML still generated)
    "tests_total": number,      // Total test count
    "warnings": string[]        // Any non-fatal warnings (e.g. test failures)
  }

Requirements:
  - Project must have coverlet.collector NuGet package (or Microsoft.NET.Test.Sdk >= 16.5)
  - dotnet CLI must be available in PATH

Error Handling:
  - Returns error if dotnet test cannot be executed
  - Returns error if no coverage XML was generated (likely missing coverlet.collector)
  - Test failures are reported as warnings, not errors (coverage is still collected)`,
      inputSchema: RunCoverageInputSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ project_or_solution_path, output_directory }) => {
      try {
        const result = await runDotnetCoverage(project_or_solution_path, output_directory);
        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      } catch (error) {
        return {
          content: [
            {
              type: "text",
              text: `Error: ${error instanceof Error ? error.message : String(error)}`,
            },
          ],
        };
      }
    }
  );
}
