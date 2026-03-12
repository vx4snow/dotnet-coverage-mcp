import { readFile } from "fs/promises";
import { XMLParser } from "fast-xml-parser";
import path from "path";
import type {
  CoberturaCoverage,
  CoberturaPackage,
  CoberturaClass,
  CoberturaLine,
  UncoveredRange,
  UntestedLinesResult,
} from "../types.js";

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  isArray: (name) => ["package", "class", "method", "line", "source"].includes(name),
});

/** Normalize a file path: use forward slashes and lowercase for comparison. */
function normalizePath(p: string): string {
  return p.replace(/\\/g, "/").toLowerCase();
}

/**
 * Check whether the coverage class filename matches the requested source file.
 * Tries full-path suffix match first, then basename match.
 */
function classMatchesSourceFile(
  classFilename: string,
  sourceRoot: string,
  requestedFile: string
): boolean {
  const normalizedRequested = normalizePath(requestedFile);
  const normalizedClass = normalizePath(classFilename);
  const normalizedFull = normalizePath(path.join(sourceRoot, classFilename));

  // Full path suffix match
  if (normalizedFull.endsWith(normalizedRequested)) return true;
  if (normalizedClass.endsWith(normalizedRequested)) return true;

  // Basename match (last resort)
  const requestedBase = path.basename(normalizedRequested);
  const classBase = path.basename(normalizedClass);
  return classBase === requestedBase;
}

/** Ensure a value is always an array (Cobertura XML can have single items or arrays). */
function toArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

/** Collect all line elements from a class (from methods + class-level lines). */
function collectLines(cls: CoberturaClass): CoberturaLine[] {
  const lines: CoberturaLine[] = [];

  // Class-level lines
  lines.push(...toArray(cls.lines?.line));

  // Method-level lines
  for (const method of toArray(cls.methods?.method)) {
    lines.push(...toArray(method.lines?.line));
  }

  return lines;
}

/** Group sorted line numbers into contiguous ranges. */
function groupIntoRanges(lineNumbers: number[]): UncoveredRange[] {
  if (lineNumbers.length === 0) return [];
  const ranges: UncoveredRange[] = [];
  let start = lineNumbers[0];
  let end = lineNumbers[0];

  for (let i = 1; i < lineNumbers.length; i++) {
    if (lineNumbers[i] === end + 1) {
      end = lineNumbers[i];
    } else {
      ranges.push({ start, end, count: end - start + 1 });
      start = lineNumbers[i];
      end = lineNumbers[i];
    }
  }
  ranges.push({ start, end, count: end - start + 1 });
  return ranges;
}

/**
 * Parse a coverage.cobertura.xml file and extract uncovered lines for a given source file.
 */
export async function parseUncoveredLines(
  coverageFilePath: string,
  sourceFilePath: string
): Promise<UntestedLinesResult> {
  const xml = await readFile(coverageFilePath, "utf-8");
  const parsed = parser.parse(xml) as { coverage: CoberturaCoverage };
  const coverage = parsed.coverage;

  if (!coverage) {
    throw new Error("Invalid Cobertura XML: missing <coverage> root element.");
  }

  // Extract source root (first source element)
  const sources = toArray(coverage.sources?.source);
  const sourceRoot = sources[0] ?? "";

  // Collect all classes across all packages
  const allClasses: CoberturaClass[] = [];
  for (const pkg of toArray(coverage.packages?.package as CoberturaPackage | CoberturaPackage[])) {
    allClasses.push(...toArray(pkg.classes?.class));
  }

  // Find the matching class
  const matchingClasses = allClasses.filter((cls) =>
    classMatchesSourceFile(cls["@_filename"], sourceRoot, sourceFilePath)
  );

  if (matchingClasses.length === 0) {
    const available = allClasses.map((c) => c["@_filename"]).join("\n  ");
    throw new Error(
      `Source file "${sourceFilePath}" not found in coverage report.\n` +
        `Available files:\n  ${available}`
    );
  }

  // Aggregate lines from all matching classes (handles partial classes / nested types)
  const allLines: CoberturaLine[] = [];
  for (const cls of matchingClasses) {
    allLines.push(...collectLines(cls));
  }

  // Deduplicate by line number (take worst-case: if any hit is 0, mark as uncovered)
  const lineMap = new Map<number, number>();
  for (const line of allLines) {
    const num = parseInt(line["@_number"], 10);
    const hits = parseInt(line["@_hits"], 10);
    if (isNaN(num)) continue;
    const existing = lineMap.get(num);
    // If any class says hits=0, consider uncovered
    lineMap.set(num, existing === undefined ? hits : Math.min(existing, hits));
  }

  const totalLines = lineMap.size;
  const uncoveredLineNumbers = Array.from(lineMap.entries())
    .filter(([, hits]) => hits === 0)
    .map(([num]) => num)
    .sort((a, b) => a - b);

  const coveredLines = totalLines - uncoveredLineNumbers.length;
  const coveragePercent =
    totalLines > 0 ? Math.round((coveredLines / totalLines) * 1000) / 10 : 100;

  return {
    source_file: path.basename(sourceFilePath),
    total_lines: totalLines,
    covered_lines: coveredLines,
    uncovered_lines: uncoveredLineNumbers.length,
    coverage_percent: coveragePercent,
    uncovered_ranges: groupIntoRanges(uncoveredLineNumbers),
    uncovered_line_numbers: uncoveredLineNumbers,
  };
}
