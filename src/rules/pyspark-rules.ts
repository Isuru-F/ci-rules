export interface PySparkRule {
  id: string
  name: string
  description: string
  severity: 'error' | 'warning' | 'info'
  pattern?: RegExp
  check?: (code: string) => boolean
}

export interface ComplexityThresholds {
  cyclomaticComplexity: { warn: number; error: number }
  nestingDepth: { warn: number; error: number }
  functionLength: { warn: number; error: number }
  chainedTransformations: { warn: number; error: number }
}

export const COMPLEXITY_THRESHOLDS: ComplexityThresholds = {
  cyclomaticComplexity: { warn: 10, error: 20 },
  nestingDepth: { warn: 4, error: 6 },
  functionLength: { warn: 50, error: 100 },
  chainedTransformations: { warn: 5, error: 8 }
}

export const PYSPARK_ANTI_PATTERNS: PySparkRule[] = [
  {
    id: 'PS001',
    name: 'collect-on-large-dataset',
    description: 'Using collect() can cause OOM on large datasets. Consider using take() or toLocalIterator().',
    severity: 'error',
    pattern: /\.collect\s*\(\s*\)/g
  },
  {
    id: 'PS002',
    name: 'udf-instead-of-native',
    description: 'UDFs are slower than native Spark functions. Consider using built-in functions.',
    severity: 'warning',
    pattern: /@udf|udf\s*\(|from\s+pyspark\.sql\.functions\s+import.*\budf\b/g
  },
  {
    id: 'PS003',
    name: 'repartition-without-reason',
    description: 'Unnecessary repartition() calls can cause expensive shuffles.',
    severity: 'warning',
    pattern: /\.repartition\s*\(\s*\d+\s*\)/g
  },
  {
    id: 'PS004',
    name: 'broadcast-large-dataset',
    description: 'Broadcasting large datasets can cause driver OOM.',
    severity: 'warning',
    pattern: /broadcast\s*\([^)]+\)/g
  },
  {
    id: 'PS005',
    name: 'persist-without-unpersist',
    description: 'Persisted DataFrames should be unpersisted when no longer needed.',
    severity: 'info',
    pattern: /\.persist\s*\(|\.cache\s*\(/g
  },
  {
    id: 'PS006',
    name: 'groupby-without-agg',
    description: 'GroupBy should be followed by aggregation to avoid shuffle overhead.',
    severity: 'warning',
    pattern: /\.groupBy\s*\([^)]*\)\s*(?!\.agg|\.count|\.sum|\.avg|\.max|\.min)/g
  },
  {
    id: 'PS007',
    name: 'coalesce-increase',
    description: 'Using coalesce() to increase partitions does not work. Use repartition() instead.',
    severity: 'error',
    pattern: /\.coalesce\s*\(\s*(\d+)\s*\)/g
  },
  {
    id: 'PS008',
    name: 'toPandas-large-dataset',
    description: 'toPandas() loads all data to driver memory. Use only on small datasets.',
    severity: 'error',
    pattern: /\.toPandas\s*\(\s*\)/g
  },
  {
    id: 'PS009',
    name: 'crossJoin-usage',
    description: 'Cross joins produce cartesian products and can be extremely expensive.',
    severity: 'error',
    pattern: /\.crossJoin\s*\(/g
  },
  {
    id: 'PS010',
    name: 'python-loop-over-dataframe',
    description: 'Python loops over DataFrames are anti-patterns. Use DataFrame transformations.',
    severity: 'error',
    check: (code: string) => {
      const hasLoop = /for\s+\w+\s+in\s+/.test(code)
      const hasDataFrame = /DataFrame|\.collect\(\)|\.toLocalIterator\(\)/.test(code)
      return hasLoop && hasDataFrame
    }
  }
]

export const BIG_O_PATTERNS = {
  linear: [
    /\.map\s*\(/g,
    /\.filter\s*\(/g,
    /\.flatMap\s*\(/g,
    /\.select\s*\(/g,
    /\.withColumn\s*\(/g
  ],
  quadratic: [
    /\.crossJoin\s*\(/g,
    /for\s+.*\s+in\s+.*:\s*\n\s*for\s+.*\s+in/g,
    /\.join\s*\([^)]*\)\s*\.join\s*\(/g
  ],
  shuffle: [
    /\.groupBy\s*\(/g,
    /\.repartition\s*\(/g,
    /\.sort\s*\(/g,
    /\.orderBy\s*\(/g,
    /\.distinct\s*\(/g
  ]
}

export function detectChainedTransformations(code: string): number {
  const chainPattern = /\.\w+\s*\([^)]*\)\s*\\/g
  const matches = code.match(chainPattern)
  
  let maxChain = 0
  const lines = code.split('\n')
  let currentChain = 0
  
  for (const line of lines) {
    if (line.trim().endsWith('\\') || line.includes(').')) {
      currentChain++
    } else if (currentChain > 0) {
      maxChain = Math.max(maxChain, currentChain)
      currentChain = 0
    }
  }
  
  return Math.max(maxChain, matches?.length || 0)
}

export function estimateBigO(code: string): { complexity: string; factors: string[] } {
  const factors: string[] = []
  let complexity = 'O(n)'
  
  for (const pattern of BIG_O_PATTERNS.quadratic) {
    if (pattern.test(code)) {
      complexity = 'O(n²)'
      factors.push('Quadratic operation detected')
      break
    }
  }
  
  let shuffleCount = 0
  for (const pattern of BIG_O_PATTERNS.shuffle) {
    const matches = code.match(pattern)
    if (matches) {
      shuffleCount += matches.length
    }
  }
  
  if (shuffleCount > 0) {
    factors.push(`${shuffleCount} shuffle operation(s) detected`)
  }
  
  if (shuffleCount > 3) {
    complexity = 'O(n log n) with multiple shuffles'
  }
  
  return { complexity, factors }
}
