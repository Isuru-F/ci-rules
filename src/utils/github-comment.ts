export interface AnalysisResult {
  file: string
  violations: Violation[]
  metrics?: {
    cyclomaticComplexity?: number
    nestingDepth?: number
    linesOfCode?: number
    bigO?: string
  }
  suggestions: string[]
}

export interface Violation {
  ruleId: string
  ruleName: string
  severity: 'error' | 'warning' | 'info'
  message: string
  line?: number
  suggestion?: string
}

export interface CommentOptions {
  title?: string
  includeMetrics?: boolean
  collapsible?: boolean
}

export function formatAsMarkdown(
  results: AnalysisResult[],
  options: CommentOptions = {}
): string {
  const { title = '## Code Analysis Results', includeMetrics = true, collapsible = true } = options
  
  const lines: string[] = [title, '']
  
  const errorCount = results.reduce((acc, r) => 
    acc + r.violations.filter(v => v.severity === 'error').length, 0)
  const warningCount = results.reduce((acc, r) => 
    acc + r.violations.filter(v => v.severity === 'warning').length, 0)
  const infoCount = results.reduce((acc, r) => 
    acc + r.violations.filter(v => v.severity === 'info').length, 0)
  
  if (errorCount === 0 && warningCount === 0 && infoCount === 0) {
    lines.push('✅ No issues found!')
    return lines.join('\n')
  }
  
  lines.push(`| Severity | Count |`)
  lines.push(`|----------|-------|`)
  if (errorCount > 0) lines.push(`| 🔴 Error | ${errorCount} |`)
  if (warningCount > 0) lines.push(`| 🟡 Warning | ${warningCount} |`)
  if (infoCount > 0) lines.push(`| 🔵 Info | ${infoCount} |`)
  lines.push('')
  
  for (const result of results) {
    if (result.violations.length === 0 && !result.metrics) continue
    
    lines.push(`### 📄 ${result.file}`)
    lines.push('')
    
    if (includeMetrics && result.metrics) {
      if (collapsible) {
        lines.push('<details>')
        lines.push('<summary>Metrics</summary>')
        lines.push('')
      }
      
      lines.push('| Metric | Value |')
      lines.push('|--------|-------|')
      if (result.metrics.cyclomaticComplexity !== undefined) {
        lines.push(`| Cyclomatic Complexity | ${result.metrics.cyclomaticComplexity} |`)
      }
      if (result.metrics.nestingDepth !== undefined) {
        lines.push(`| Max Nesting Depth | ${result.metrics.nestingDepth} |`)
      }
      if (result.metrics.linesOfCode !== undefined) {
        lines.push(`| Lines of Code | ${result.metrics.linesOfCode} |`)
      }
      if (result.metrics.bigO) {
        lines.push(`| Estimated Complexity | ${result.metrics.bigO} |`)
      }
      lines.push('')
      
      if (collapsible) {
        lines.push('</details>')
        lines.push('')
      }
    }
    
    if (result.violations.length > 0) {
      lines.push('#### Issues')
      lines.push('')
      
      for (const violation of result.violations) {
        const icon = violation.severity === 'error' ? '🔴' : 
                     violation.severity === 'warning' ? '🟡' : '🔵'
        const lineInfo = violation.line ? ` (line ${violation.line})` : ''
        lines.push(`- ${icon} **${violation.ruleId}**: ${violation.message}${lineInfo}`)
        if (violation.suggestion) {
          lines.push(`  - 💡 ${violation.suggestion}`)
        }
      }
      lines.push('')
    }
    
    if (result.suggestions.length > 0) {
      lines.push('#### Suggestions')
      lines.push('')
      for (const suggestion of result.suggestions) {
        lines.push(`- 💡 ${suggestion}`)
      }
      lines.push('')
    }
  }
  
  return lines.join('\n')
}

export function formatAsJson(results: AnalysisResult[]): string {
  return JSON.stringify({
    summary: {
      files: results.length,
      errors: results.reduce((acc, r) => 
        acc + r.violations.filter(v => v.severity === 'error').length, 0),
      warnings: results.reduce((acc, r) => 
        acc + r.violations.filter(v => v.severity === 'warning').length, 0),
      info: results.reduce((acc, r) => 
        acc + r.violations.filter(v => v.severity === 'info').length, 0)
    },
    results
  }, null, 2)
}

export async function postGitHubComment(
  results: AnalysisResult[],
  options: {
    token: string
    owner: string
    repo: string
    prNumber: number
  }
): Promise<void> {
  const comment = formatAsMarkdown(results)
  
  const response = await fetch(
    `https://api.github.com/repos/${options.owner}/${options.repo}/issues/${options.prNumber}/comments`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${options.token}`,
        'Accept': 'application/vnd.github.v3+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ body: comment })
    }
  )
  
  if (!response.ok) {
    const error = await response.text()
    throw new Error(`Failed to post comment: ${response.status} ${error}`)
  }
}
