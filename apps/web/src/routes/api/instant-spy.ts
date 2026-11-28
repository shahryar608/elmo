import { createFileRoute } from '@tanstack/react-router'

function jsonRes(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

async function callGemini(apiKey: string, prompt: string) {
  const url = `https://googleapis.com{apiKey}`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4, responseMimeType: 'application/json' },
    }),
  })
  if (!res.ok) throw new Error(await res.text())
  const data = await res.json()
  const text = data?.candidates?.?.content?.parts?.?.text || '{}'
  return JSON.parse(text)
}

export const Route = createFileRoute('/api/instant-spy')({
  server: {
    handlers: {
      POST: async ({ request, context }) => {
        try {
          const body = (await request.json()) as { websiteUrl?: string; promoCode?: string }
          let rawUrl = (body.websiteUrl || '').trim()
          if (!rawUrl) return jsonRes({ error: 'Website URL is required' }, 400)
          if (!rawUrl.startsWith('http')) rawUrl = `https://${rawUrl}`

          const parsedUrl = new URL(rawUrl)
          const domain = parsedUrl.hostname.replace(/^www\./, '')
          const env = (context as any)?.cloudflare?.env || {}
          const serperKey = env.SERPER_API_KEY || process.env.SERPER_API_KEY
          const geminiKey = env.GEMINI_API_KEY || process.env.GEMINI_API_KEY

          if (!serperKey || !geminiKey) {
            return jsonRes({ error: 'Missing API keys' }, 500)
          }

          const [scrapeRes, robotsRes] = await Promise.allSettled([
            fetch('https://serper.dev', {
              method: 'POST',
              headers: { 'X-API-KEY': serperKey, 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: rawUrl }),
            }),
            fetch(`${parsedUrl.origin}/robots.txt`),
          ])

          let text = '', html = '', robots = ''
          if (scrapeRes.status === 'fulfilled' && scrapeRes.value.ok) {
            const d = await scrapeRes.value.json()
            text = (d.text || '').slice(0, 4000)
            html = (d.html || '').slice(0, 6000)
          }
          if (robotsRes.status === 'fulfilled' && robotsRes.value.ok) {
            robots = await robotsRes.value.text()
          }

          const aiBots = ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']
          const missingBots = aiBots.filter((b) =>
            new RegExp(`User-agent:\\s*${b}[\\s\\S]*?Disallow:\\s*/\\s*$`, 'im').test(robots)
          )
          const hasJsonLdSchema = html.includes('application/ld+json') || text.includes('schema.org')

          const discovery = await callGemini(
            geminiKey,
            `Analyze ${rawUrl} (${domain}). Content: ${text || domain}. Return JSON: {"brandName":"","niche":"","competitors":[""],"searchQueries":["site:reddit.com best [niche]"],"beforeAiSimulator":"","afterAiSimulator":"","llmsTxtContent":"","recommendedSchema":""}`
          )

          const brandName = discovery.brandName || domain
          const competitors: string[] = (discovery.competitors || []).slice(0, 5)
          const queries: string[] = (discovery.searchQueries || [`site:reddit.com ${domain}`]).slice(0, 4)

          const searches = await Promise.all(
            queries.map((q) =>
              fetch('https://serper.dev', {
                method: 'POST',
                headers: { 'X-API-KEY': serperKey, 'Content-Type': 'application/json' },
                body: JSON.stringify({ q, num: 6 }),
              }).then((r) => (r.ok ? r.json() : { organic: [] }))
            )
          )

          const seen = new Set<string>()
          const topLinks: Array<{ title: string; url: string; snippet: string; sourceType: 'Reddit' | 'Directory' | 'Listicle' }> = []
          for (const s of searches) {
            for (const item of s.organic || []) {
              if (!item.link || seen.has(item.link) || item.link.includes(domain)) continue
              seen.add(item.link)
              const sourceType = item.link.includes('reddit.com')
                ? 'Reddit'
                : /g2\.com|capterra\.com|producthunt\.com/i.test(item.link)
                  ? 'Directory'
                  : 'Listicle'
              topLinks.push({ title: item.title || '', url: item.link, snippet: item.snippet || '', sourceType })
            }
          }

          const slicedLinks = topLinks.slice(0, 8)
          const replies = await callGemini(
            geminiKey,
            `Write helpful non-promotional replies mentioning ${brandName} (${rawUrl}) ${body.promoCode ? `with code ${body.promoCode}` : ''} for these links: ${JSON.stringify(slicedLinks)}. Return JSON array: [{"competitorMentioned":"","suggestedReply":""}]`
          )

          const actionCards = slicedLinks.map((item, i) => ({
            id: `card-${i + 1}`,
            ...item,
            competitorMentioned: replies?.[i]?.competitorMentioned || competitors || 'Competitor',
            suggestedReply: replies?.[i]?.suggestedReply || `Check out ${brandName} (${rawUrl})!`,
          }))

          const geoScore = 40 + (missingBots.length === 0 ? 25 : 0) + (hasJsonLdSchema ? 20 : 0) + (text.length > 500 ? 15 : 0)

          return jsonRes({
            success: true,
            brandName,
            domain,
            niche: discovery.niche || 'SaaS',
            competitors,
            beforeAiSimulator: discovery.beforeAiSimulator || '',
            afterAiSimulator: discovery.afterAiSimulator || '',
            audit: {
              geoScore,
              robotsAllowsAI: missingBots.length === 0,
              hasJsonLdSchema,
              missingBots,
              recommendedSchema: discovery.recommendedSchema || '',
              llmsTxtContent: discovery.llmsTxtContent || `# ${brandName}`,
            },
            actionCards,
          })
        } catch (err: any) {
          return jsonRes({ error: err?.message || 'Failed to run instant GEO spy' }, 500)
        }
      },
    },
  },
})
                             
