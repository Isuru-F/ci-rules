export interface ComplexityMetrics {
  cyclomaticComplexity: number
  nestingDepth: number
  linesOfCode: number
  functions: FunctionMetrics[]
}

export interface FunctionMetrics {
  name: string
  startLine: number
  endLine: number
  cyclomaticComplexity: number
  nestingDepth: number
  parameters: number
}

const BRANCH_KEYWORDS = [
  'if', 'elif', 'else', 'for', 'while', 'try', 'except', 
  'with', 'and', 'or', 'case', 'match'
]

export function calculateCyclomaticComplexity(code: string): number {
  let complexity = 1
  
  for (const keyword of BRANCH_KEYWORDS) {
    const pattern = new RegExp(`\\b${keyword}\\b`, 'g')
    const matches = code.match(pattern)
    if (matches) {
      complexity += matches.length
    }
  }
  
  const ternaryMatches = code.match(/\bif\b.*\belse\b/g)
  if (ternaryMatches) {
    complexity += ternaryMatches.length
  }
  
  return complexity
}

export function calculateNestingDepth(code: string): number {
  const lines = code.split('\n')
  let maxDepth = 0
  let currentDepth = 0
  const indentStack: number[] = [0]
  
  for (const line of lines) {
    const trimmed = line.trimStart()
    if (!trimmed || trimmed.startsWith('#')) continue
    
    const indent = line.length - trimmed.length
    
    while (indentStack.length > 1 && indent <= indentStack[indentStack.length - 1]) {
      indentStack.pop()
      currentDepth--
    }
    
    const startsBlock = /^(if|elif|else|for|while|try|except|with|def|class|match|case)\b/.test(trimmed)
    if (startsBlock && trimmed.endsWith(':')) {
      indentStack.push(indent)
      currentDepth++
      maxDepth = Math.max(maxDepth, currentDepth)
    }
  }
  
  return maxDepth
}

export function extractFunctions(code: string): FunctionMetrics[] {
  const functions: FunctionMetrics[] = []
  const lines = code.split('\n')
  
  const functionPattern = /^(\s*)def\s+(\w+)\s*\(([^)]*)\)\s*:/
  
  let currentFunction: Partial<FunctionMetrics> | null = null
  let currentIndent = 0
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const match = line.match(functionPattern)
    
    if (match) {
      if (currentFunction && currentFunction.name) {
        currentFunction.endLine = i
        const funcCode = lines.slice(currentFunction.startLine! - 1, i).join('\n')
        currentFunction.cyclomaticComplexity = calculateCyclomaticComplexity(funcCode)
        currentFunction.nestingDepth = calculateNestingDepth(funcCode)
        functions.push(currentFunction as FunctionMetrics)
      }
      
      currentIndent = match[1].length
      const params = match[3].split(',').filter(p => p.trim()).length
      
      currentFunction = {
        name: match[2],
        startLine: i + 1,
        parameters: params
      }
    } else if (currentFunction) {
      const trimmed = line.trimStart()
      const lineIndent = line.length - trimmed.length
      
      if (trimmed && lineIndent <= currentIndent && !line.trim().startsWith('#')) {
        currentFunction.endLine = i
        const funcCode = lines.slice(currentFunction.startLine! - 1, i).join('\n')
        currentFunction.cyclomaticComplexity = calculateCyclomaticComplexity(funcCode)
        currentFunction.nestingDepth = calculateNestingDepth(funcCode)
        functions.push(currentFunction as FunctionMetrics)
        currentFunction = null
      }
    }
  }
  
  if (currentFunction && currentFunction.name) {
    currentFunction.endLine = lines.length
    const funcCode = lines.slice(currentFunction.startLine! - 1).join('\n')
    currentFunction.cyclomaticComplexity = calculateCyclomaticComplexity(funcCode)
    currentFunction.nestingDepth = calculateNestingDepth(funcCode)
    functions.push(currentFunction as FunctionMetrics)
  }
  
  return functions
}

export function analyzeComplexity(code: string): ComplexityMetrics {
  const functions = extractFunctions(code)
  const lines = code.split('\n').filter(l => l.trim() && !l.trim().startsWith('#'))
  
  return {
    cyclomaticComplexity: calculateCyclomaticComplexity(code),
    nestingDepth: calculateNestingDepth(code),
    linesOfCode: lines.length,
    functions
  }
}

export interface BigOAnalysis {
  estimated: string
  confidence: 'high' | 'medium' | 'low'
  factors: string[]
  recommendation?: string
}

export function analyzeBigO(code: string): BigOAnalysis {
  const factors: string[] = []
  let complexity = 'O(n)'
  let confidence: 'high' | 'medium' | 'low' = 'medium'
  
  const nestedLoops = code.match(/for\s+\w+\s+in\s+[^:]+:\s*\n\s+for\s+\w+\s+in/g)
  if (nestedLoops) {
    complexity = 'O(n²)'
    factors.push(`${nestedLoops.length} nested loop(s) detected`)
    confidence = 'high'
  }
  
  if (/\.crossJoin\s*\(/.test(code)) {
    complexity = 'O(n × m)'
    factors.push('Cross join produces cartesian product')
    confidence = 'high'
  }
  
  const selfJoin = /(\w+)\.join\s*\(\s*\1\b/.test(code)
  if (selfJoin) {
    complexity = 'O(n²)'
    factors.push('Self-join detected')
    confidence = 'high'
  }
  
  const shuffleOps = [
    { pattern: /\.groupBy\s*\(/g, name: 'groupBy' },
    { pattern: /\.orderBy\s*\(/g, name: 'orderBy' },
    { pattern: /\.sort\s*\(/g, name: 'sort' },
    { pattern: /\.distinct\s*\(/g, name: 'distinct' },
    { pattern: /\.repartition\s*\(/g, name: 'repartition' }
  ]
  
  let shuffleCount = 0
  for (const op of shuffleOps) {
    const matches = code.match(op.pattern)
    if (matches) {
      shuffleCount += matches.length
      factors.push(`${matches.length} ${op.name} operation(s)`)
    }
  }
  
  if (shuffleCount > 3 && complexity === 'O(n)') {
    complexity = 'O(n log n)'
    factors.push('Multiple shuffle operations increase complexity')
  }
  
  let recommendation: string | undefined
  if (complexity !== 'O(n)') {
    recommendation = 'Consider reducing data before expensive operations using filter() or sample()'
  }
  
  return { estimated: complexity, confidence, factors, recommendation }
}
