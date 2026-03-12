import { exec } from "child_process";
import { promisify } from "util";
import { readdir, stat } from "fs/promises";
import path from "path";
import type { CoverageRunResult } from "../types.js";

const execAsync = promisify(exec);

/**
 * Recursively find all files matching a filename in a directory.
 */
async function findFiles(dir: string, filename: string): Promise<string[]> {
  const results: string[] = [];
  let entries: string[];
  try {
    entries = await readdir(dir);
  } catch {
    return results;
  }
  for (const name of entries) {
    const fullPath = path.join(dir, name);
    try {
      const s = await stat(fullPath);
      if (s.isDirectory()) {
        results.push(...(await findFiles(fullPath, filename)));
      } else if (name === filename) {
        results.push(fullPath);
      }
    } catch {
      // skip entries we can't stat
    }
  }
  return results;
}

/**
 * Parse dotnet test stdout to extract passed/failed/total counts.
 */
function parseTestCounts(output: string): { passed: number; failed: number; total: number } {
  // Example: "Passed!  - Failed: 0, Passed: 12, Skipped: 0, Total: 12"
  const passedMatch = output.match(/Passed:\s*(\d+)/i);
  const failedMatch = output.match(/Failed:\s*(\d+)/i);
  const totalMatch = output.match(/Total:\s*(\d+)/i);
  const passed = passedMatch ? parseInt(passedMatch[1], 10) : 0;
  const failed = failedMatch ? parseInt(failedMatch[1], 10) : 0;
  const total = totalMatch ? parseInt(totalMatch[1], 10) : passed + failed;
  return { passed, failed, total };
}

/**
 * Run `dotnet test` with XPlat Code Coverage on the given project/solution.
 * Returns the path to the generated coverage.cobertura.xml and test counts.
 */
export async function runDotnetCoverage(
  projectOrSolutionPath: string,
  outputDirectory?: string
): Promise<CoverageRunResult> {
  const resolvedProject = path.resolve(projectOrSolutionPath);
  const resolvedOutput = outputDirectory
    ? path.resolve(outputDirectory)
    : path.join(path.dirname(resolvedProject), "TestResults");

  const command = [
    "dotnet test",
    `"${resolvedProject}"`,
    `--collect:"XPlat Code Coverage"`,
    `--results-directory "${resolvedOutput}"`,
  ].join(" ");

  const warnings: string[] = [];
  let stdout = "";
  let stderr = "";

  try {
    const result = await execAsync(command, { timeout: 300_000 });
    stdout = result.stdout;
    stderr = result.stderr;
  } catch (err: unknown) {
    // dotnet test exits non-zero when tests fail — coverage XML is still generated
    if (err && typeof err === "object" && "stdout" in err) {
      const execErr = err as { stdout: string; stderr: string; code: number };
      stdout = execErr.stdout ?? "";
      stderr = execErr.stderr ?? "";
      warnings.push(`dotnet test exited with non-zero code — some tests may have failed.`);
    } else {
      throw new Error(
        `Failed to run dotnet test: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  // Find the generated coverage file
  const coverageFiles = await findFiles(resolvedOutput, "coverage.cobertura.xml");
  if (coverageFiles.length === 0) {
    const details = stderr.trim() || stdout.trim();
    throw new Error(
      `No coverage.cobertura.xml found in ${resolvedOutput}. ` +
        `Make sure the project has Coverlet installed (Microsoft.NET.Test.Sdk + coverlet.collector). ` +
        `dotnet test output:\n${details}`
    );
  }

  // Use the most recently modified coverage file (in case of multiple test projects)
  coverageFiles.sort();
  const coverageFile = coverageFiles[coverageFiles.length - 1];

  const { passed, failed, total } = parseTestCounts(stdout + stderr);

  return {
    coverage_file: coverageFile,
    tests_passed: passed,
    tests_failed: failed,
    tests_total: total,
    warnings,
  };
}
