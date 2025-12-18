# CI Rules

TypeScript-based code analyzers for PySpark and SQL using the Amp SDK. Provides complexity analysis, anti-pattern detection, and AI-powered optimization suggestions.

## Features

### PySpark Analyzer
- **Complexity Analysis**: Cyclomatic complexity, nesting depth, function length
- **Big O Estimation**: Detects O(n²) patterns, shuffle operations, cross joins
- **Anti-pattern Detection**:
  - `collect()` on large datasets
  - UDFs instead of native functions
  - `toPandas()` on large datasets
  - Cross joins
  - Python loops over DataFrames
  - Excessive transformation chaining

### SQL Analyzer
- **Anti-pattern Detection**:
  - `SELECT *` usage
  - Missing WHERE clauses
  - Cartesian joins (CROSS JOIN)
  - Nested subqueries (suggest CTEs)
  - Functions on indexed columns
  - NOT IN with NULL values
  - ORDER BY without LIMIT
  - LIKE with leading wildcards
  - N+1 query patterns

## Installation

```bash
npm install
npm run build
```

## Usage

### CLI

```bash
# Analyze PySpark code
npm run analyze:pyspark -- ./path/to/file.py

# Analyze SQL
npm run analyze:sql -- ./path/to/query.sql

# Output as JSON
npm run analyze:pyspark -- ./path/to/file.py --json

# Use Amp SDK for AI suggestions (requires AMP_API_KEY)
npm run analyze:pyspark -- ./path/to/file.py --amp
```

### Programmatic

```typescript
import { analyzePySpark, analyzeSql } from 'ci-rules'

// PySpark analysis
const pysparkResult = await analyzePySpark(code, 'file.py', {
  useAmpSdk: true,
  thresholds: {
    cyclomaticComplexity: { warn: 10, error: 20 },
    nestingDepth: { warn: 4, error: 6 },
    functionLength: { warn: 50, error: 100 },
    chainedTransformations: { warn: 5, error: 8 }
  }
})

// SQL analysis
const sqlResult = await analyzeSql(query, 'query.sql', {
  useAmpSdk: true,
  dialect: 'postgres'
})
```

## GitHub Actions

### PySpark Check

```yaml
- uses: ./actions/pyspark-check
  with:
    working-directory: './src'
    fail-on-error: 'false'
    use-amp-sdk: 'true'
    post-comment: 'true'
  env:
    AMP_API_KEY: ${{ secrets.AMP_API_KEY }}
```

### SQL Check

```yaml
- uses: ./actions/sql-check
  with:
    working-directory: './sql'
    dialect: 'postgres'
    fail-on-error: 'false'
    post-comment: 'true'
  env:
    AMP_API_KEY: ${{ secrets.AMP_API_KEY }}
```

## Testing

```bash
# Run all tests
npm test

# Run unit tests only
npm run test:unit

# Run integration tests (requires AMP_API_KEY)
AMP_API_KEY=your-key npm run test:integration

# Run tests in watch mode
npm run test:watch

# Run with coverage
npm run test:coverage
```

## Project Structure

```
ci-rules/
├── src/
│   ├── analyzers/          # PySpark and SQL analyzers
│   ├── rules/              # Rule definitions
│   ├── utils/              # Helpers (complexity, GitHub comments)
│   ├── cli.ts              # CLI entry point
│   └── index.ts            # Library exports
├── tests/
│   ├── unit/               # Unit tests (mocked Amp SDK)
│   └── integration/        # Integration tests (real Amp SDK)
├── fixtures/               # Sample files for testing
├── actions/                # GitHub composite actions
│   ├── pyspark-check/
│   └── sql-check/
└── .github/workflows/      # CI workflow
```

## Configuration

### Complexity Thresholds

Default thresholds can be customized:

| Metric | Warning | Error |
|--------|---------|-------|
| Cyclomatic Complexity | 10 | 20 |
| Nesting Depth | 4 | 6 |
| Function Length (lines) | 50 | 100 |
| Chained Transformations | 5 | 8 |

### SQL Dialects

Supported dialects:
- `standard` (ANSI SQL)
- `mysql`
- `postgres`
- `spark-sql`

## License

MIT
