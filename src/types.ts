export interface CoverageRunResult {
  coverage_file: string;
  tests_passed: number;
  tests_failed: number;
  tests_total: number;
  warnings: string[];
}

export interface UncoveredRange {
  start: number;
  end: number;
  count: number;
}

export interface UntestedLinesResult {
  source_file: string;
  total_lines: number;
  covered_lines: number;
  uncovered_lines: number;
  coverage_percent: number;
  uncovered_ranges: UncoveredRange[];
  uncovered_line_numbers: number[];
}

export interface CoberturaLine {
  "@_number": string;
  "@_hits": string;
  "@_branch"?: string;
  "@_condition-coverage"?: string;
}

export interface CoberturaMethod {
  "@_name": string;
  "@_signature": string;
  lines?: { line: CoberturaLine | CoberturaLine[] };
}

export interface CoberturaClass {
  "@_name": string;
  "@_filename": string;
  "@_line-rate": string;
  "@_branch-rate": string;
  methods?: { method: CoberturaMethod | CoberturaMethod[] };
  lines?: { line: CoberturaLine | CoberturaLine[] };
}

export interface CoberturaCoverage {
  "@_lines-covered": string;
  "@_lines-valid": string;
  sources?: { source: string | string[] };
  packages?: {
    package: CoberturaPackage | CoberturaPackage[];
  };
}

export interface CoberturaPackage {
  "@_name": string;
  classes?: { class: CoberturaClass | CoberturaClass[] };
}
