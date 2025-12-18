import { describe, it, expect, beforeAll } from 'vitest'
import { analyzePySpark } from '../../src/analyzers/pyspark-analyzer.js'
import { analyzeSql } from '../../src/analyzers/sql-analyzer.js'

const hasAmpApiKey = !!process.env.AMP_API_KEY

describe.skipIf(!hasAmpApiKey)('Amp SDK Integration', () => {
  beforeAll(() => {
    if (!hasAmpApiKey) {
      console.log('Skipping integration tests: AMP_API_KEY not set')
    }
  })

  describe('PySpark Analysis with Amp SDK', () => {
    it('should get AI suggestions for PySpark code', async () => {
      const code = `
from pyspark.sql import SparkSession

spark = SparkSession.builder.appName("test").getOrCreate()

def process_data(input_path):
    df = spark.read.parquet(input_path)
    
    # Anti-pattern: collect on potentially large dataset
    all_data = df.collect()
    
    for row in all_data:
        # Anti-pattern: processing in Python loop
        if row.value > 0:
            process_row(row)
    
    return len(all_data)
`
      const result = await analyzePySpark(code, 'test.py', {
        useAmpSdk: true,
        includeAiSuggestions: true
      })

      expect(result.violations.length).toBeGreaterThan(0)
      expect(result.suggestions.length).toBeGreaterThan(0)
    }, { timeout: 60000 })

    it('should analyze complex PySpark transformations', async () => {
      const code = `
def complex_etl(spark, input_path):
    df = spark.read.parquet(input_path)
    
    # Multiple shuffle operations
    result = df \\
        .groupBy("category") \\
        .agg({"value": "sum", "count": "count"}) \\
        .orderBy("category") \\
        .repartition(100) \\
        .distinct()
    
    # Cross join - expensive
    lookup = spark.read.parquet("lookup.parquet")
    final = result.crossJoin(lookup)
    
    return final
`
      const result = await analyzePySpark(code, 'etl.py', {
        useAmpSdk: true
      })

      expect(result.bigO.estimated).not.toBe('O(n)')
      expect(result.violations.some(v => v.ruleId === 'PS009')).toBe(true)
    }, { timeout: 60000 })
  })

  describe('SQL Analysis with Amp SDK', () => {
    it('should get AI suggestions for SQL queries', async () => {
      const sql = `
-- Problematic query with multiple anti-patterns
SELECT *
FROM orders o
CROSS JOIN customers c
WHERE UPPER(c.email) LIKE '%@example.com'
ORDER BY o.created_at
`
      const result = await analyzeSql(sql, 'query.sql', {
        useAmpSdk: true,
        includeAiSuggestions: true,
        dialect: 'postgres'
      })

      expect(result.violations.length).toBeGreaterThan(0)
      expect(result.suggestions.length).toBeGreaterThan(0)
    }, { timeout: 60000 })

    it('should provide optimization suggestions for complex queries', async () => {
      const sql = `
SELECT 
    u.id,
    u.name,
    (SELECT COUNT(*) FROM orders WHERE user_id = u.id) as order_count,
    (SELECT SUM(amount) FROM orders WHERE user_id = u.id) as total_spent,
    (SELECT MAX(created_at) FROM orders WHERE user_id = u.id) as last_order
FROM users u
WHERE u.active = 1
  AND u.id NOT IN (SELECT user_id FROM blocked_users)
ORDER BY total_spent DESC
`
      const result = await analyzeSql(sql, 'report.sql', {
        useAmpSdk: true,
        dialect: 'postgres'
      })

      const cteViolation = result.violations.find(v => v.ruleId === 'SQL004')
      expect(cteViolation).toBeDefined()
    }, { timeout: 60000 })
  })
})

describe('Without Amp SDK (fallback behavior)', () => {
  it('should still detect violations without AI', async () => {
    const code = `
df = spark.read.parquet("data.parquet")
result = df.collect()
`
    const result = await analyzePySpark(code, 'test.py', {
      useAmpSdk: false
    })

    expect(result.violations.length).toBeGreaterThan(0)
    expect(result.suggestions.length).toBe(0)
  })

  it('should detect SQL issues without AI', async () => {
    const sql = `SELECT * FROM users`
    
    const result = await analyzeSql(sql, 'query.sql', {
      useAmpSdk: false
    })

    expect(result.violations.length).toBeGreaterThan(0)
    expect(result.suggestions.length).toBe(0)
  })
})
