import dns from 'dns/promises'

const DEFAULT_SUBDOMAINS = ['www', 'app', 'api', 'blog', 'crm', 'staging', 'dev', 'unity', 'nmon', 'mmc']

export async function scanSubdomains(apexDomain, candidates = DEFAULT_SUBDOMAINS) {
  const results = []
  for (const sub of candidates) {
    const fqdn = `${sub}.${apexDomain}`
    let dnsStatus = 'OK'
    let addresses = []
    try {
      addresses = await dns.resolve4(fqdn)
    } catch (err) {
      dnsStatus = err.code === 'ENOTFOUND' || err.code === 'ENODATA' ? 'NXDOMAIN' : err.code || 'ERROR'
    }

    let robotsStatus = null
    if (dnsStatus === 'OK') {
      try {
        const res = await fetch(`https://${fqdn}/robots.txt`, { signal: AbortSignal.timeout(4000) })
        robotsStatus = res.status
      } catch {
        robotsStatus = 0
      }
    }

    results.push({ host: fqdn, dnsStatus, addresses, robotsStatus })
  }
  return results
}
