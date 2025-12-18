import { describe, it, expect } from 'vitest'
import {
  calculateCyclomaticComplexity,
  calculateNestingDepth,
  extractFunctions,
  analyzeComplexity,
  analyzeBigO
} from '../../src/utils/complexity.js'

describe('Complexity Utils', () => {
  describe('calculateCyclomaticComplexity', () => {
    it('should return 1 for empty function', () => {
      const code = `
def simple():
    pass
`
      expect(calculateCyclomaticComplexity(code)).toBe(1)
    })

    it('should count if statements', () => {
      const code = `
def check(x):
    if x > 0:
        return True
    return False
`
      expect(calculateCyclomaticComplexity(code)).toBe(2)
    })

    it('should count elif and else', () => {
      const code = `
def check(x):
    if x > 0:
        return "positive"
    elif x < 0:
        return "negative"
    else:
        return "zero"
`
      expect(calculateCyclomaticComplexity(code)).toBe(4)
    })

    it('should count for loops', () => {
      const code = `
def process(items):
    for item in items:
        print(item)
`
      expect(calculateCyclomaticComplexity(code)).toBe(2)
    })

    it('should count while loops', () => {
      const code = `
def wait():
    while not ready:
        sleep(1)
`
      expect(calculateCyclomaticComplexity(code)).toBe(2)
    })

    it('should count logical operators', () => {
      const code = `
def check(a, b, c):
    if a and b or c:
        return True
`
      expect(calculateCyclomaticComplexity(code)).toBeGreaterThanOrEqual(3)
    })

    it('should count try/except', () => {
      const code = `
def safe_divide(a, b):
    try:
        return a / b
    except ZeroDivisionError:
        return None
`
      expect(calculateCyclomaticComplexity(code)).toBe(3)
    })

    it('should handle complex functions', () => {
      const code = `
def complex(data):
    if not data:
        return None
    
    for item in data:
        if item.valid:
            try:
                if item.value > 0 and item.active:
                    while item.processing:
                        pass
            except Exception:
                if item.retryable:
                    continue
        elif item.optional:
            pass
`
      expect(calculateCyclomaticComplexity(code)).toBeGreaterThan(10)
    })
  })

  describe('calculateNestingDepth', () => {
    it('should return 0 for flat code', () => {
      const code = `
x = 1
y = 2
print(x + y)
`
      expect(calculateNestingDepth(code)).toBe(0)
    })

    it('should count single level', () => {
      const code = `
def func():
    pass
`
      expect(calculateNestingDepth(code)).toBe(1)
    })

    it('should count nested ifs', () => {
      const code = `
def func():
    if a:
        if b:
            if c:
                pass
`
      expect(calculateNestingDepth(code)).toBeGreaterThanOrEqual(3)
    })

    it('should count mixed nesting', () => {
      const code = `
def func():
    for item in items:
        if item:
            while processing:
                try:
                    pass
                except:
                    pass
`
      expect(calculateNestingDepth(code)).toBeGreaterThanOrEqual(4)
    })

    it('should handle siblings correctly', () => {
      const code = `
def func():
    if a:
        pass
    if b:
        pass
    if c:
        pass
`
      expect(calculateNestingDepth(code)).toBeLessThanOrEqual(2)
    })
  })

  describe('extractFunctions', () => {
    it('should extract function names', () => {
      const code = `
def func1():
    pass

def func2(a, b):
    return a + b
`
      const functions = extractFunctions(code)
      expect(functions.length).toBe(2)
      expect(functions[0].name).toBe('func1')
      expect(functions[1].name).toBe('func2')
    })

    it('should count parameters', () => {
      const code = `
def no_params():
    pass

def with_params(a, b, c):
    pass
`
      const functions = extractFunctions(code)
      expect(functions[0].parameters).toBe(0)
      expect(functions[1].parameters).toBe(3)
    })

    it('should calculate line ranges', () => {
      const code = `def short():
    pass

def longer():
    x = 1
    y = 2
    z = 3
    return x + y + z
`
      const functions = extractFunctions(code)
      expect(functions[0].startLine).toBe(1)
      expect(functions[1].startLine).toBe(4)
    })
  })

  describe('analyzeComplexity', () => {
    it('should return all metrics', () => {
      const code = `
def func():
    if condition:
        for item in items:
            process(item)
`
      const result = analyzeComplexity(code)
      
      expect(result).toHaveProperty('cyclomaticComplexity')
      expect(result).toHaveProperty('nestingDepth')
      expect(result).toHaveProperty('linesOfCode')
      expect(result).toHaveProperty('functions')
    })

    it('should count non-empty, non-comment lines', () => {
      const code = `
# Comment
def func():
    # Another comment
    x = 1
    
    y = 2
`
      const result = analyzeComplexity(code)
      expect(result.linesOfCode).toBe(3)
    })
  })

  describe('analyzeBigO', () => {
    it('should return O(n) for linear operations', () => {
      const code = `
df.filter(condition).select("col1", "col2")
`
      const result = analyzeBigO(code)
      expect(result.estimated).toBe('O(n)')
    })

    it('should detect O(n²) from nested loops', () => {
      const code = `
for i in range(n):
    for j in range(n):
        matrix[i][j] = 0
`
      const result = analyzeBigO(code)
      expect(result.estimated).toBe('O(n²)')
      expect(result.confidence).toBe('high')
    })

    it('should detect cross join', () => {
      const code = `
df1.crossJoin(df2).filter(condition)
`
      const result = analyzeBigO(code)
      expect(result.estimated).toBe('O(n × m)')
    })

    it('should detect self-join', () => {
      const code = `
df.join(df, df.parent_id == df.id)
`
      const result = analyzeBigO(code)
      expect(result.estimated).toBe('O(n²)')
    })

    it('should count shuffle operations', () => {
      const code = `
df.groupBy("col1").agg(sum("val"))
  .orderBy("col1")
  .distinct()
`
      const result = analyzeBigO(code)
      expect(result.factors.length).toBeGreaterThan(0)
    })

    it('should provide recommendations for complex operations', () => {
      const code = `
for i in items:
    for j in items:
        process(i, j)
`
      const result = analyzeBigO(code)
      expect(result.recommendation).toBeDefined()
    })
  })
})
