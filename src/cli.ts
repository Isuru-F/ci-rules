import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { analyzePySpark } from './analyzers/pyspark-analyzer.js'
import { analyzeSql } from './analyzers/sql-analyzer.js'
import { formatAsMarkdown, formatAsJson } from './utils/github-comment.js'

const args = process.argv.slice(2)
const command = args[0]
const filePath = args[1]
const outputFormat = args.includes('--json') ? 'json' : 'markdown'
const useAmpSdk = args.includes('--amp')

async function main() {
  if (!command || !filePath) {
    console.log(`
Usage: tsx src/cli.ts <command> <file> [options]

Commands:
  pyspark  Analyze PySpark code
  sql      Analyze SQL queries

Options:
  --json   Output as JSON (default: markdown)
  --amp    Use Amp SDK for AI suggestions

Examples:
  tsx src/cli.ts pyspark ./mycode.py
  tsx src/cli.ts sql ./query.sql --json
  tsx src/cli.ts pyspark ./mycode.py --amp
`)
    process.exit(1)
  }

  const absolutePath = resolve(filePath)
  
  if (!existsSync(absolutePath)) {
    console.error(`File not found: ${absolutePath}`)
    process.exit(1)
  }

  const content = readFileSync(absolutePath, 'utf-8')

  let result

  switch (command) {
    case 'pyspark':
      result = await analyzePySpark(content, filePath, { useAmpSdk })
      break
    case 'sql':
      result = await analyzeSql(content, filePath, { useAmpSdk })
      break
    default:
      console.error(`Unknown command: ${command}`)
      process.exit(1)
  }

  if (outputFormat === 'json') {
    console.log(formatAsJson([result]))
  } else {
    console.log(formatAsMarkdown([result]))
  }

  const errorCount = result.violations.filter(v => v.severity === 'error').length
  process.exit(errorCount > 0 ? 1 : 0)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
