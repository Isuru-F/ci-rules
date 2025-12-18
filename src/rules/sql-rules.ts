export interface SqlRule {
  id: string
  name: string
  description: string
  severity: 'error' | 'warning' | 'info'
  pattern?: RegExp
  check?: (sql: string) => SqlViolation | null
}

export interface SqlViolation {
  rule: SqlRule
  line?: number
  column?: number
  context?: string
  suggestion?: string
}

export const SQL_ANTI_PATTERNS: SqlRule[] = [
  {
    id: 'SQL001',
    name: 'select-star',
    description: 'SELECT * retrieves all columns which can impact performance. Specify needed columns.',
    severity: 'warning',
    pattern: /SELECT\s+\*/gi
  },
  {
    id: 'SQL002',
    name: 'missing-where-clause',
    description: 'Query without WHERE clause may scan entire table.',
    severity: 'warning',
    check: (sql: string) => {
      const normalized = sql.toUpperCase()
      const hasFrom = /\bFROM\b/.test(normalized)
      const hasWhere = /\bWHERE\b/.test(normalized)
      const isSelect = /^\s*SELECT\b/.test(normalized)
      const hasJoin = /\bJOIN\b/.test(normalized)
      const hasGroupBy = /\bGROUP\s+BY\b/.test(normalized)
      
      if (isSelect && hasFrom && !hasWhere && !hasJoin && !hasGroupBy) {
        return {
          rule: SQL_ANTI_PATTERNS[1],
          suggestion: 'Add a WHERE clause to filter results'
        }
      }
      return null
    }
  },
  {
    id: 'SQL003',
    name: 'cartesian-join',
    description: 'CROSS JOIN without filters produces cartesian product.',
    severity: 'error',
    pattern: /CROSS\s+JOIN/gi
  },
  {
    id: 'SQL004',
    name: 'subquery-to-cte',
    description: 'Nested subqueries can be refactored to CTEs for better readability.',
    severity: 'info',
    check: (sql: string) => {
      const subqueryCount = (sql.match(/\(\s*SELECT/gi) || []).length
      if (subqueryCount >= 2) {
        return {
          rule: SQL_ANTI_PATTERNS[3],
          suggestion: 'Consider using Common Table Expressions (WITH clause) instead of nested subqueries'
        }
      }
      return null
    }
  },
  {
    id: 'SQL005',
    name: 'or-in-join-condition',
    description: 'OR in JOIN conditions can prevent index usage.',
    severity: 'warning',
    pattern: /JOIN\s+\w+(?:\s+\w+)?\s+ON\s+[^;]*\bOR\b/gi
  },
  {
    id: 'SQL006',
    name: 'function-on-indexed-column',
    description: 'Functions on columns in WHERE clause prevent index usage.',
    severity: 'warning',
    pattern: /WHERE\s+[^;]*(?:UPPER|LOWER|TRIM|SUBSTRING|DATE|YEAR|MONTH)\s*\(/gi
  },
  {
    id: 'SQL007',
    name: 'not-in-with-null',
    description: 'NOT IN with nullable columns may produce unexpected results.',
    severity: 'warning',
    pattern: /NOT\s+IN\s*\(/gi
  },
  {
    id: 'SQL008',
    name: 'implicit-type-conversion',
    description: 'Comparing different types causes implicit conversion and prevents index usage.',
    severity: 'info',
    pattern: /WHERE\s+\w+\s*=\s*'?\d+'?/gi
  },
  {
    id: 'SQL009',
    name: 'order-by-without-limit',
    description: 'ORDER BY without LIMIT on large tables is expensive.',
    severity: 'warning',
    check: (sql: string) => {
      const normalized = sql.toUpperCase()
      const hasOrderBy = /\bORDER\s+BY\b/.test(normalized)
      const hasLimit = /\bLIMIT\b/.test(normalized)
      const hasTop = /\bTOP\b/.test(normalized)
      
      if (hasOrderBy && !hasLimit && !hasTop) {
        return {
          rule: SQL_ANTI_PATTERNS[8],
          suggestion: 'Add LIMIT clause to restrict sorted results'
        }
      }
      return null
    }
  },
  {
    id: 'SQL010',
    name: 'like-leading-wildcard',
    description: 'LIKE with leading wildcard prevents index usage.',
    severity: 'warning',
    pattern: /LIKE\s+['"]%/gi
  },
  {
    id: 'SQL011',
    name: 'distinct-on-large-result',
    description: 'DISTINCT requires sorting/hashing all results. Consider if really needed.',
    severity: 'info',
    pattern: /SELECT\s+DISTINCT/gi
  },
  {
    id: 'SQL012',
    name: 'union-instead-of-union-all',
    description: 'UNION removes duplicates which is expensive. Use UNION ALL if duplicates are acceptable.',
    severity: 'info',
    pattern: /\bUNION\b(?!\s+ALL)/gi
  }
]

export function findViolationLine(sql: string, pattern: RegExp): number | undefined {
  const lines = sql.split('\n')
  for (let i = 0; i < lines.length; i++) {
    if (pattern.test(lines[i])) {
      return i + 1
    }
  }
  return undefined
}

export function extractQueryContext(sql: string, line: number, contextLines = 2): string {
  const lines = sql.split('\n')
  const start = Math.max(0, line - contextLines - 1)
  const end = Math.min(lines.length, line + contextLines)
  return lines.slice(start, end).join('\n')
}

export function detectNPlusOnePattern(queries: string[]): boolean {
  if (queries.length < 2) return false
  
  const templates = queries.map(q => 
    q.replace(/=\s*['"]?\w+['"]?/g, '= ?')
     .replace(/IN\s*\([^)]+\)/gi, 'IN (?)')
  )
  
  const frequency = new Map<string, number>()
  for (const template of templates) {
    frequency.set(template, (frequency.get(template) || 0) + 1)
  }
  
  for (const count of frequency.values()) {
    if (count > 5) return true
  }
  
  return false
}
