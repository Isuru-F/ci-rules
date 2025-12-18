import { execute } from '@sourcegraph/amp-sdk'
import { 
  PYSPARK_ANTI_PATTERNS, 
  COMPLEXITY_THRESHOLDS,
  estimateBigO,
  detectChainedTransformations,
  type PySparkRule 
} from '../rules/pyspark-rules.js'
import { 
  analyzeComplexity, 
  analyzeBigO,
  type ComplexityMetrics,
  type BigOAnalysis 
} from '../utils/complexity.js'
import type { AnalysisResult, Violation } from '../utils/github-comment.js'

export interface PySparkAnalysisOptions {
  useAmpSdk?: boolean
  includeAiSuggestions?: boolean
  thresholds?: typeof COMPLEXITY_THRESHOLDS
}

export interface PySparkAnalysisResult extends AnalysisResult {
  complexity: ComplexityMetrics
  bigO: BigOAnalysis
  chainedTransformations: number
}

export async function analyzePySpark(
  code: string,
  filename: string,
  options: PySparkAnalysisOptions = {}
): Promise<PySparkAnalysisResult> {
  const { 
    useAmpSdk = false, 
    includeAiSuggestions = true,
    thresholds = COMPLEXITY_THRESHOLDS 
  } = options
  
  const violations: Violation[] = []
  const suggestions: string[] = []
  
  for (const rule of PYSPARK_ANTI_PATTERNS) {
    const matches = detectPatternViolations(code, rule)
    violations.push(...matches)
  }
  
  const complexity = analyzeComplexity(code)
  const bigO = analyzeBigO(code)
  const chainedTransformations = detectChainedTransformations(code)
  
  if (complexity.cyclomaticComplexity > thresholds.cyclomaticComplexity.error) {
    violations.push({
      ruleId: 'COMPLEXITY001',
      ruleName: 'high-cyclomatic-complexity',
      severity: 'error',
      message: `Cyclomatic complexity is ${complexity.cyclomaticComplexity} (threshold: ${thresholds.cyclomaticComplexity.error})`,
      suggestion: 'Break down complex logic into smaller functions'
    })
  } else if (complexity.cyclomaticComplexity > thresholds.cyclomaticComplexity.warn) {
    violations.push({
      ruleId: 'COMPLEXITY001',
      ruleName: 'high-cyclomatic-complexity',
      severity: 'warning',
      message: `Cyclomatic complexity is ${complexity.cyclomaticComplexity} (threshold: ${thresholds.cyclomaticComplexity.warn})`,
      suggestion: 'Consider simplifying complex conditionals'
    })
  }
  
  if (complexity.nestingDepth > thresholds.nestingDepth.error) {
    violations.push({
      ruleId: 'COMPLEXITY002',
      ruleName: 'deep-nesting',
      severity: 'error',
      message: `Nesting depth is ${complexity.nestingDepth} (threshold: ${thresholds.nestingDepth.error})`,
      suggestion: 'Use early returns or extract nested logic into functions'
    })
  } else if (complexity.nestingDepth > thresholds.nestingDepth.warn) {
    violations.push({
      ruleId: 'COMPLEXITY002',
      ruleName: 'deep-nesting',
      severity: 'warning',
      message: `Nesting depth is ${complexity.nestingDepth} (threshold: ${thresholds.nestingDepth.warn})`
    })
  }
  
  for (const func of complexity.functions) {
    const funcLines = func.endLine - func.startLine + 1
    if (funcLines > thresholds.functionLength.error) {
      violations.push({
        ruleId: 'COMPLEXITY003',
        ruleName: 'long-function',
        severity: 'error',
        message: `Function '${func.name}' has ${funcLines} lines (threshold: ${thresholds.functionLength.error})`,
        line: func.startLine,
        suggestion: 'Break down into smaller, focused functions'
      })
    } else if (funcLines > thresholds.functionLength.warn) {
      violations.push({
        ruleId: 'COMPLEXITY003',
        ruleName: 'long-function',
        severity: 'warning',
        message: `Function '${func.name}' has ${funcLines} lines (threshold: ${thresholds.functionLength.warn})`,
        line: func.startLine
      })
    }
  }
  
  if (chainedTransformations > thresholds.chainedTransformations.error) {
    violations.push({
      ruleId: 'COMPLEXITY004',
      ruleName: 'excessive-chaining',
      severity: 'error',
      message: `${chainedTransformations} chained transformations detected (threshold: ${thresholds.chainedTransformations.error})`,
      suggestion: 'Break chain into intermediate variables for readability and debugging'
    })
  } else if (chainedTransformations > thresholds.chainedTransformations.warn) {
    violations.push({
      ruleId: 'COMPLEXITY004',
      ruleName: 'excessive-chaining',
      severity: 'warning',
      message: `${chainedTransformations} chained transformations detected (threshold: ${thresholds.chainedTransformations.warn})`
    })
  }
  
  if (bigO.estimated !== 'O(n)') {
    violations.push({
      ruleId: 'PERF001',
      ruleName: 'high-complexity-algorithm',
      severity: 'warning',
      message: `Estimated time complexity: ${bigO.estimated}`,
      suggestion: bigO.recommendation
    })
  }
  
  if (useAmpSdk && includeAiSuggestions) {
    const aiSuggestions = await getAmpSuggestions(code, violations)
    suggestions.push(...aiSuggestions)
  }
  
  return {
    file: filename,
    violations,
    suggestions,
    metrics: {
      cyclomaticComplexity: complexity.cyclomaticComplexity,
      nestingDepth: complexity.nestingDepth,
      linesOfCode: complexity.linesOfCode,
      bigO: bigO.estimated
    },
    complexity,
    bigO,
    chainedTransformations
  }
}

function detectPatternViolations(code: string, rule: PySparkRule): Violation[] {
  const violations: Violation[] = []
  
  if (rule.pattern) {
    const regex = new RegExp(rule.pattern.source, rule.pattern.flags)
    const lines = code.split('\n')
    
    for (let i = 0; i < lines.length; i++) {
      if (regex.test(lines[i])) {
        violations.push({
          ruleId: rule.id,
          ruleName: rule.name,
          severity: rule.severity,
          message: rule.description,
          line: i + 1
        })
      }
      regex.lastIndex = 0
    }
  }
  
  if (rule.check && rule.check(code)) {
    violations.push({
      ruleId: rule.id,
      ruleName: rule.name,
      severity: rule.severity,
      message: rule.description
    })
  }
  
  return violations
}

async function getAmpSuggestions(code: string, violations: Violation[]): Promise<string[]> {
  const suggestions: string[] = []
  
  const prompt = `Analyze this PySpark code and provide optimization suggestions.
Focus on:
1. Performance improvements
2. Memory efficiency
3. Best practices

Current violations found:
${violations.map(v => `- ${v.ruleId}: ${v.message}`).join('\n')}

Code:
\`\`\`python
${code}
\`\`\`

Respond with a JSON object containing a "suggestions" array of strings.`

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
    // Amp SDK not available or failed, continue without AI suggestions
  }
  
  return suggestions
}

export async function analyzeFiles(
  files: Array<{ path: string; content: string }>,
  options: PySparkAnalysisOptions = {}
): Promise<PySparkAnalysisResult[]> {
  const results: PySparkAnalysisResult[] = []
  
  for (const file of files) {
    const result = await analyzePySpark(file.content, file.path, options)
    results.push(result)
  }
  
  return results
}
