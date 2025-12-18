import { describe, it, expect, vi } from 'vitest'
import { analyzePySpark } from '../../src/analyzers/pyspark-analyzer.js'
import { 
  PYSPARK_ANTI_PATTERNS, 
  COMPLEXITY_THRESHOLDS,
  detectChainedTransformations,
  estimateBigO 
} from '../../src/rules/pyspark-rules.js'

vi.mock('@sourcegraph/amp-sdk', () => ({
  execute: vi.fn().mockImplementation(async function* () {
    yield { type: 'result', text: '{"suggestions": ["Use native functions"]}' }
  })
}))

describe('PySpark Analyzer', () => {
  describe('Anti-pattern Detection', () => {
    it('should detect collect() usage', async () => {
      const code = `
df = spark.read.parquet("data.parquet")
results = df.collect()
`
      const result = await analyzePySpark(code, 'test.py')
      
      const collectViolation = result.violations.find(v => v.ruleId === 'PS001')
      expect(collectViolation).toBeDefined()
      expect(collectViolation?.severity).toBe('error')
    })

    it('should detect UDF usage', async () => {
      const code = `
from pyspark.sql.functions import udf
@udf
def my_func(x):
    return x * 2
`
      const result = await analyzePySpark(code, 'test.py')
      
      const udfViolation = result.violations.find(v => v.ruleId === 'PS002')
      expect(udfViolation).toBeDefined()
      expect(udfViolation?.severity).toBe('warning')
    })

    it('should detect crossJoin usage', async () => {
      const code = `
df1 = spark.read.parquet("data1.parquet")
df2 = spark.read.parquet("data2.parquet")
result = df1.crossJoin(df2)
`
      const result = await analyzePySpark(code, 'test.py')
      
      const crossJoinViolation = result.violations.find(v => v.ruleId === 'PS009')
      expect(crossJoinViolation).toBeDefined()
      expect(crossJoinViolation?.severity).toBe('error')
    })

    it('should detect toPandas usage', async () => {
      const code = `
df = spark.read.parquet("data.parquet")
pdf = df.toPandas()
`
      const result = await analyzePySpark(code, 'test.py')
      
      const toPandasViolation = result.violations.find(v => v.ruleId === 'PS008')
      expect(toPandasViolation).toBeDefined()
    })

    it('should not flag clean code', async () => {
      const code = `
df = spark.read.parquet("data.parquet")
result = df.filter(df.age > 18).select("name", "age")
result.write.parquet("output.parquet")
`
      const result = await analyzePySpark(code, 'test.py')
      
      const antiPatternViolations = result.violations.filter(v => 
        v.ruleId.startsWith('PS')
      )
      expect(antiPatternViolations.length).toBe(0)
    })
  })

  describe('Complexity Analysis', () => {
    it('should detect high cyclomatic complexity', async () => {
      const code = `
def complex_function(df):
    if condition1:
        if condition2:
            if condition3:
                for item in items:
                    if item > 0:
                        if item < 100:
                            while processing:
                                if check1 and check2:
                                    if check3 or check4:
                                        if final:
                                            pass
`
      const result = await analyzePySpark(code, 'test.py')
      
      const complexityViolation = result.violations.find(v => 
        v.ruleId === 'COMPLEXITY001'
      )
      expect(complexityViolation).toBeDefined()
    })

    it('should detect deep nesting', async () => {
      const code = `
def deep_function():
    if a:
        if b:
            if c:
                if d:
                    if e:
                        print("too deep")
`
      const result = await analyzePySpark(code, 'test.py')
      
      const nestingViolation = result.violations.find(v => 
        v.ruleId === 'COMPLEXITY002'
      )
      expect(nestingViolation).toBeDefined()
    })

    it('should detect long functions', async () => {
      const lines = Array(60).fill('    x = 1').join('\n')
      const code = `
def long_function():
${lines}
`
      const result = await analyzePySpark(code, 'test.py', {
        thresholds: { ...COMPLEXITY_THRESHOLDS, functionLength: { warn: 50, error: 55 } }
      })
      
      const lengthViolation = result.violations.find(v => 
        v.ruleId === 'COMPLEXITY003'
      )
      expect(lengthViolation).toBeDefined()
    })
  })

  describe('Big O Analysis', () => {
    it('should detect quadratic complexity from cross join', async () => {
      const code = `
df1.crossJoin(df2).filter(condition)
`
      const result = await analyzePySpark(code, 'test.py')
      
      expect(result.bigO.estimated).toContain('n')
    })

    it('should detect nested loops', async () => {
      const code = `
for item1 in collection1:
    for item2 in collection2:
        process(item1, item2)
`
      const result = await analyzePySpark(code, 'test.py')
      
      expect(result.bigO.estimated).toBe('O(n²)')
    })

    it('should count shuffle operations', async () => {
      const code = `
df.groupBy("col1").agg(sum("val"))
  .orderBy("col1")
  .distinct()
  .repartition(10)
`
      const result = await analyzePySpark(code, 'test.py')
      
      expect(result.bigO.factors.length).toBeGreaterThan(0)
    })
  })

  describe('Chained Transformations', () => {
    it('should detect excessive chaining', () => {
      const code = `
df.filter(condition) \\
  .select("a", "b") \\
  .withColumn("c", expr) \\
  .groupBy("a") \\
  .agg(sum("b")) \\
  .orderBy("a") \\
  .limit(100)
`
      const chainCount = detectChainedTransformations(code)
      expect(chainCount).toBeGreaterThan(5)
    })
  })

  describe('Integration with thresholds', () => {
    it('should use custom thresholds', async () => {
      const code = `
def simple_function():
    if a:
        if b:
            pass
`
      const customThresholds = {
        cyclomaticComplexity: { warn: 1, error: 2 },
        nestingDepth: { warn: 1, error: 2 },
        functionLength: { warn: 5, error: 10 },
        chainedTransformations: { warn: 2, error: 3 }
      }

      const result = await analyzePySpark(code, 'test.py', { 
        thresholds: customThresholds 
      })
      
      expect(result.violations.length).toBeGreaterThan(0)
    })
  })
})

describe('PySpark Rules', () => {
  describe('PYSPARK_ANTI_PATTERNS', () => {
    it('should have unique rule IDs', () => {
      const ids = PYSPARK_ANTI_PATTERNS.map(r => r.id)
      const uniqueIds = [...new Set(ids)]
      expect(ids.length).toBe(uniqueIds.length)
    })

    it('should have valid severity levels', () => {
      for (const rule of PYSPARK_ANTI_PATTERNS) {
        expect(['error', 'warning', 'info']).toContain(rule.severity)
      }
    })
  })

  describe('estimateBigO', () => {
    it('should return O(n) for simple operations', () => {
      const result = estimateBigO('df.filter(condition).select("col")')
      expect(result.complexity).toBe('O(n)')
    })

    it('should detect quadratic patterns', () => {
      const result = estimateBigO('df1.crossJoin(df2)')
      expect(result.complexity).toBe('O(n²)')
    })
  })
})
