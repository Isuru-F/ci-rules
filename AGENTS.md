# CI Rules - Agent Instructions

## Commands

```bash
# Install dependencies
npm install

# Build
npm run build

# Run all tests
npm test

# Run unit tests only
npm run test:unit

# Type check
npm run typecheck

# Analyze PySpark file
npm run analyze:pyspark -- ./path/to/file.py

# Analyze SQL file
npm run analyze:sql -- ./path/to/query.sql
```

## Project Overview

This repository contains TypeScript-based code analyzers for PySpark and SQL:

- **PySpark Analyzer**: Detects complexity issues, anti-patterns, and estimates Big O complexity
- **SQL Analyzer**: Detects anti-patterns and performance issues in SQL queries
- **Amp SDK Integration**: Optional AI-powered suggestions via `@sourcegraph/amp-sdk`

## Key Files

- `src/analyzers/pyspark-analyzer.ts` - Main PySpark analysis logic
- `src/analyzers/sql-analyzer.ts` - Main SQL analysis logic
- `src/rules/pyspark-rules.ts` - PySpark anti-patterns and complexity thresholds
- `src/rules/sql-rules.ts` - SQL anti-patterns
- `src/utils/complexity.ts` - Cyclomatic complexity and Big O analysis
- `src/utils/github-comment.ts` - PR comment formatting

## Testing

- Unit tests mock the Amp SDK and test rule detection logic
- Integration tests require `AMP_API_KEY` environment variable
- Use `vitest` for running tests

## Code Style

- Use ESM imports with `.js` extensions
- Export interfaces alongside functions
- Keep analyzers async to support Amp SDK integration
- Return structured results that can be formatted as Markdown or JSON
