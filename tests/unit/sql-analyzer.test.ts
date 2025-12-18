import { describe, it, expect, vi } from 'vitest'
import { analyzeSql, analyzeSqlSync } from '../../src/analyzers/sql-analyzer.js'
import { 
  SQL_ANTI_PATTERNS,
  findViolationLine,
  detectNPlusOnePattern 
} from '../../src/rules/sql-rules.js'

vi.mock('@sourcegraph/amp-sdk', () => ({
  execute: vi.fn().mockImplementation(async function* () {
    yield { type: 'result', text: '{"suggestions": ["Add index on column"]}' }
  })
}))

describe('SQL Analyzer', () => {
  describe('Anti-pattern Detection', () => {
    it('should detect SELECT *', async () => {
      const sql = `SELECT * FROM users WHERE active = 1`
      
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL001')
      expect(violation).toBeDefined()
      expect(violation?.severity).toBe('warning')
    })

    it('should detect missing WHERE clause', async () => {
      const sql = `SELECT id, name FROM users`
      
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL002')
      expect(violation).toBeDefined()
    })

    it('should not flag missing WHERE when JOIN is present', async () => {
      const sql = `
SELECT u.id, o.total 
FROM users u 
JOIN orders o ON u.id = o.user_id
`
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL002')
      expect(violation).toBeUndefined()
    })

    it('should detect CROSS JOIN', async () => {
      const sql = `
SELECT a.id, b.name 
FROM table_a a 
CROSS JOIN table_b b
`
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL003')
      expect(violation).toBeDefined()
      expect(violation?.severity).toBe('error')
    })

    it('should detect nested subqueries', async () => {
      const sql = `
SELECT * FROM (
  SELECT * FROM (
    SELECT id FROM users
  ) inner_q
) outer_q
`
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL004')
      expect(violation).toBeDefined()
      expect(violation?.suggestion).toContain('Common Table Expression')
    })

    it('should detect OR in JOIN conditions', async () => {
      const sql = `
SELECT * FROM users u
JOIN orders o ON u.id = o.user_id OR u.email = o.email
`
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL005')
      expect(violation).toBeDefined()
    })

    it('should detect functions on indexed columns', async () => {
      const sql = `SELECT * FROM users WHERE UPPER(email) = 'TEST@EXAMPLE.COM'`
      
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL006')
      expect(violation).toBeDefined()
    })

    it('should detect NOT IN', async () => {
      const sql = `SELECT * FROM users WHERE id NOT IN (SELECT user_id FROM banned)`
      
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL007')
      expect(violation).toBeDefined()
    })

    it('should detect ORDER BY without LIMIT', async () => {
      const sql = `SELECT * FROM users ORDER BY created_at DESC`
      
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL009')
      expect(violation).toBeDefined()
    })

    it('should not flag ORDER BY with LIMIT', async () => {
      const sql = `SELECT * FROM users ORDER BY created_at DESC LIMIT 10`
      
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL009')
      expect(violation).toBeUndefined()
    })

    it('should detect LIKE with leading wildcard', async () => {
      const sql = `SELECT * FROM users WHERE name LIKE '%smith'`
      
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL010')
      expect(violation).toBeDefined()
    })

    it('should detect DISTINCT usage', async () => {
      const sql = `SELECT DISTINCT user_id FROM orders`
      
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL011')
      expect(violation).toBeDefined()
      expect(violation?.severity).toBe('info')
    })

    it('should detect UNION without ALL', async () => {
      const sql = `
SELECT id FROM active_users
UNION
SELECT id FROM premium_users
`
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL012')
      expect(violation).toBeDefined()
    })

    it('should not flag UNION ALL', async () => {
      const sql = `
SELECT id FROM active_users
UNION ALL
SELECT id FROM premium_users
`
      const result = await analyzeSql(sql, 'query.sql')
      
      const violation = result.violations.find(v => v.ruleId === 'SQL012')
      expect(violation).toBeUndefined()
    })
  })

  describe('Clean SQL', () => {
    it('should pass clean SQL with no violations', async () => {
      const sql = `
SELECT u.id, u.name, COUNT(o.id) as order_count
FROM users u
LEFT JOIN orders o ON u.id = o.user_id
WHERE u.active = 1
GROUP BY u.id, u.name
ORDER BY order_count DESC
LIMIT 100
`
      const result = await analyzeSql(sql, 'query.sql')
      
      const criticalViolations = result.violations.filter(v => 
        v.severity === 'error'
      )
      expect(criticalViolations.length).toBe(0)
    })
  })

  describe('Query counting', () => {
    it('should count multiple queries', async () => {
      const sql = `
SELECT * FROM users;
SELECT * FROM orders;
SELECT * FROM products;
`
      const result = await analyzeSql(sql, 'query.sql')
      expect(result.queryCount).toBe(3)
    })
  })

  describe('Synchronous Analysis', () => {
    it('should work without async', () => {
      const sql = `SELECT * FROM users`
      
      const result = analyzeSqlSync(sql, 'query.sql')
      
      expect(result.violations.length).toBeGreaterThan(0)
    })
  })
})

describe('SQL Rules', () => {
  describe('SQL_ANTI_PATTERNS', () => {
    it('should have unique rule IDs', () => {
      const ids = SQL_ANTI_PATTERNS.map(r => r.id)
      const uniqueIds = [...new Set(ids)]
      expect(ids.length).toBe(uniqueIds.length)
    })

    it('should have descriptions for all rules', () => {
      for (const rule of SQL_ANTI_PATTERNS) {
        expect(rule.description).toBeTruthy()
        expect(rule.description.length).toBeGreaterThan(10)
      }
    })
  })

  describe('findViolationLine', () => {
    it('should find correct line number', () => {
      const sql = `SELECT id
FROM users
WHERE name = 'test'`
      
      const line = findViolationLine(sql, /FROM/i)
      expect(line).toBe(2)
    })
  })

  describe('detectNPlusOnePattern', () => {
    it('should detect N+1 pattern', () => {
      const queries = [
        'SELECT * FROM users WHERE id = 1',
        'SELECT * FROM users WHERE id = 2',
        'SELECT * FROM users WHERE id = 3',
        'SELECT * FROM users WHERE id = 4',
        'SELECT * FROM users WHERE id = 5',
        'SELECT * FROM users WHERE id = 6'
      ]
      
      expect(detectNPlusOnePattern(queries)).toBe(true)
    })

    it('should not flag unique queries', () => {
      const queries = [
        'SELECT * FROM users',
        'SELECT * FROM orders',
        'SELECT * FROM products'
      ]
      
      expect(detectNPlusOnePattern(queries)).toBe(false)
    })
  })
})
