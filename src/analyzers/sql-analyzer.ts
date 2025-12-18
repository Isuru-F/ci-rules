import { execute } from '@sourcegraph/amp-sdk'
import { 
  SQL_ANTI_PATTERNS,
  findViolationLine,
  detectNPlusOnePattern,
  type SqlRule,
  type SqlViolation 
} from '../rules/sql-rules.js'
import type { AnalysisResult, Violation } from '../utils/github-comment.js'

export interface SqlAnalysisOptions {
  useAmpSdk?: boolean
  includeAiSuggestions?: boolean
  dialect?: 'standard' | 'mysql' | 'postgres' | 'spark-sql'
}

export interface SqlAnalysisResult extends AnalysisResult {
  queryCount: number
  hasNPlusOne: boolean
}

export async function analyzeSql(
  sql: string,
  filename: string,
  options: SqlAnalysisOptions = {}
): Promise<SqlAnalysisResult> {
  const { 
    useAmpSdk = false, 
    includeAiSuggestions = true 
  } = options
  
  const violations: Violation[] = []
  const suggestions: string[] = []
  
  const queries = splitQueries(sql)
  
  for (const rule of SQL_ANTI_PATTERNS) {
    const matches = detectSqlViolations(sql, rule)
    violations.push(...matches)
  }
  
  const hasNPlusOne = detectNPlusOnePattern(queries)
  if (hasNPlusOne) {
    violations.push({
      ruleId: 'SQL013',
      ruleName: 'n-plus-one',
      severity: 'error',
      message: 'N+1 query pattern detected. Consider using JOINs or batch queries.',
      suggestion: 'Combine multiple similar queries into a single query with IN clause or JOIN'
    })
  }
  
  if (useAmpSdk && includeAiSuggestions) {
    const aiSuggestions = await getAmpSqlSuggestions(sql, violations, options.dialect)
    suggestions.push(...aiSuggestions)
  }
  
  return {
    file: filename,
    violations,
    suggestions,
    metrics: {},
    queryCount: queries.length,
    hasNPlusOne
  }
}

function splitQueries(sql: string): string[] {
  return sql
    .split(/;\s*(?=\s*(?:SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|WITH)\b)/gi)
    .map(q => q.trim())
    .filter(q => q.length > 0)
}

function detectSqlViolations(sql: string, rule: SqlRule): Violation[] {
  const violations: Violation[] = []
  
  if (rule.pattern) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags)
    let match
    
    while ((match = regex.exec(sql)) !== null) {
      const line = findViolationLine(sql, new RegExp(escapeRegex(match[0]), 'i'))
      violations.push({
        ruleId: rule.id,
        ruleName: rule.name,
        severity: rule.severity,
        message: rule.description,
        line
      })
      
      if (!rule.pattern.flags.includes('g')) break
    }
  }
  
  if (rule.check) {
    const result = rule.check(sql)
    if (result) {
      violations.push({
        ruleId: rule.id,
        ruleName: rule.name,
        severity: rule.severity,
        message: rule.description,
        suggestion: result.suggestion
      })
    }
  }
  
  return violations
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function getAmpSqlSuggestions(
  sql: string, 
  violations: Violation[],
  dialect?: string
): Promise<string[]> {
  const suggestions: string[] = []
  
  const prompt = `Analyze this SQL query and provide optimization suggestions.
${dialect ? `SQL Dialect: ${dialect}` : ''}

Focus on:
1. Query performance optimization
2. Index usage hints
3. Query restructuring for better execution plans
4. Potential issues with large datasets

Current violations found:
${violations.map(v => `- ${v.ruleId}: ${v.message}`).join('\n')}

SQL:
\`\`\`sql
${sql}
\`\`\`

Respond with a JSON object containing a "suggestions" array of strings with specific, actionable recommendations.`

  try {
    for await (const message of execute({
      prompt,
      options: { dangerouslyAllowAll: true }
    })) {
      if (message.type === 'result' && message.subtype === 'success') {
        const jsonMatch = message.result.match(/\{[\s\S]*"suggestions"[\s\S]*\}/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0])
          if (Array.isArray(parsed.suggestions)) {
            suggestions.push(...parsed.suggestions)
          }
        }
      }
    }
  } catch {
    // Amp SDK not available or failed
  }
  
  return suggestions
}

export async function analyzeMultipleSql(
  files: Array<{ path: string; content: string }>,
  options: SqlAnalysisOptions = {}
): Promise<SqlAnalysisResult[]> {
  const results: SqlAnalysisResult[] = []
  
  for (const file of files) {
    const result = await analyzeSql(file.content, file.path, options)
    results.push(result)
  }
  
  return results
}

export function analyzeSqlSync(
  sql: string,
  filename: string
): Omit<SqlAnalysisResult, 'suggestions'> & { suggestions: string[] } {
  const violations: Violation[] = []
  const queries = splitQueries(sql)
  
  for (const rule of SQL_ANTI_PATTERNS) {
    const matches = detectSqlViolations(sql, rule)
    violations.push(...matches)
  }
  
  const hasNPlusOne = detectNPlusOnePattern(queries)
  if (hasNPlusOne) {
    violations.push({
      ruleId: 'SQL013',
      ruleName: 'n-plus-one',
      severity: 'error',
      message: 'N+1 query pattern detected',
      suggestion: 'Use JOINs or batch queries'
    })
  }
  
  return {
    file: filename,
    violations,
    suggestions: [],
    metrics: {},
    queryCount: queries.length,
    hasNPlusOne
  }
}
