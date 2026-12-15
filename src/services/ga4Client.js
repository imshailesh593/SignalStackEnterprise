/**
 * Google Analytics 4 Data API v1beta REST client.
 * Joins sessions and Key Events (generate_lead, contact_click, purchase) per landingPage.
 */
export async function fetchGa4LandingPageMetrics(accessToken, propertyId, { startDate = '28daysAgo', endDate = 'today' } = {}) {
  const res = await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      dateRanges: [{ startDate, endDate }],
      dimensions: [{ name: 'landingPage' }],
      metrics: [{ name: 'sessions' }, { name: 'keyEvents' }],
      limit: 500,
    }),
  })
  if (!res.ok) throw new Error(`GA4 Data API ${res.status}: ${await res.text()}`)
  const data = await res.json()
  return (data.rows || []).map((r) => ({
    landingPage: r.dimensionValues?.[0]?.value || '/',
    sessions: Number(r.metricValues?.[0]?.value || 0),
    keyEvents: Number(r.metricValues?.[1]?.value || 0),
  }))
}
