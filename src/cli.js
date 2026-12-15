import { runQuickPublicCheck } from './crawler/httpScanner.js'
import { runDualPassDiff } from './crawler/renderDiff.js'
import { runDiagnostics } from './rules/diagnosticEngine.js'

const target = process.argv[2] || 'https://mavericinfotech.in/'
const withRender = process.argv.includes('--render')

const quickCheck = await runQuickPublicCheck(target)
const dualPass = withRender ? await runDualPassDiff(target) : null
const diagnostics = runDiagnostics({ quickCheck, dualPass })

console.log(JSON.stringify({ url: target, score: quickCheck.score, quickCheck, dualPass, diagnostics }, null, 2))
