import { runQuickPublicCheck } from './crawler/httpScanner.js'
import { runDualPassDiff } from './crawler/renderDiff.js'
import { runDiagnostics } from './rules/diagnosticEngine.js'
import { auditSite } from './audit/siteAudit.js'

const args = process.argv.slice(2)
const target = args.find((a) => !a.startsWith('--')) || 'https://mavericinfotech.in/'
const withRender = args.includes('--render')

// --site audits every page in the sitemap and prints a readable report.
if (args.includes('--site')) {
  const report = await auditSite(target)
  console.log(`${target}\nScore ${report.score}/100 · ${report.pagesChecked} pages checked\n`)
  for (const i of report.issues) {
    console.log(`[${i.severity}] ${i.summary}`)
    for (const d of i.details.slice(0, args.includes('--all') ? 100 : 5)) console.log(`    ${d}`)
  }
  if (!report.issues.length) console.log('No issues found.')
} else {
  const quickCheck = await runQuickPublicCheck(target)
  const dualPass = withRender ? await runDualPassDiff(target) : null
  const diagnostics = runDiagnostics({ quickCheck, dualPass })
  console.log(JSON.stringify({ url: target, score: quickCheck.score, quickCheck, dualPass, diagnostics }, null, 2))
}
