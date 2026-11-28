import { createAPIFileRoute } from '@tanstack/react-start/api'
import { json } from '@tanstack/react-start'

interface SpyRequest {
  websiteUrl: string
  promoCode?: string
}

interface CitationActionCard {
  id: string
  sourceType: 'Reddit' | 'Directory' | 'Listicle'
  title: string
  url: string
  snippet: string
  competitorMentioned: string
  suggestedReply: string
}

interface SiteAuditResult {
  geoScore: number
  robotsAllowsAI: boolean
  hasJsonLdSchema: boolean
  missingBots: string[]
  recommendedSchema: string
  llmsTxtContent: string
}

export const APIRoute = createAPIFileRoute('/api/instant-spy')({
  POST: async ({ request }) => {
    try {
      const body = (await request.json()) as SpyRequest
      let rawUrl = (body.websiteUrl || '').trim()
      const promoCode = (body.promoCode || '').trim()

      if (!rawUrl) {
        return json({ error: 'Website URL is required' }, { status: 400 })
      }
      if (!rawUrl.startsWith('http://') && !rawUrl.startsWith('https://')) {
        rawUrl = `https://${rawUrl}`
      }

      const parsedUrl = new URL(rawUrl)
      const domain = parsedUrl.hostname.replace(/^www\./, '')
      const serperKey = process.env.SERPER_API_KEY
      const geminiKey = process.env.GEMINI_API_KEY

      if (!serperKey || !geminiKey) {
        return json(
          { error: 'Missing SERPER_API_KEY or GEMINI_API_KEY in environment.' },
          { status: 500 }
        )
      }

      const [scrapeRes, robotsRes] = await Promise.allSettled([
        fetch('https://serper.dev', {
          method: 'POST',
          headers: {
            'X-API-KEY': serperKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ url: rawUrl }),
        }),
        fetch(`${parsedUrl.origin}/robots.txt`),
      ])

      let homepageText = ''
      let homepageHtml = ''
      if (scrapeRes.status === 'fulfilled' && scrapeRes.value.ok) {
        const scrapeData = await scrapeRes.value.json()
        homepageText = (scrapeData.text || '').slice(0, 4000)
        homepageHtml = (scrapeData.html || '').slice(0, 6000)
      }

      let robotsText = ''
      if (robotsRes.status === 'fulfilled' && robotsRes.value.ok) {
        robotsText = await robotsRes.value.text()
      }

      const aiBots = ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']
      const blockedBots = aiBots.filter((bot) => {
        const regex = new RegExp(`User-agent:\\s*${bot}[\\s\\S]*?Disallow:\\s*/\\s*$`, 'im')
        return regex.test(robotsText)
      })
      const hasJsonLd =
        homepageHtml.includes('application/ld+json') ||
        homepageText.includes('schema.org')

      const discoveryPrompt = `
You are an expert Generative Engine Optimization (GEO) analyst.
Analyze this website:
URL: ${rawUrl}
Domain: ${domain}
Homepage Content:
${homepageText || `Website domain is ${domain}`}

Return ONLY valid JSON with this exact structure (no markdown fences):
{
  "brandName": "Clean brand name",
  "niche": "Short 3-5 word category description",
  "competitors": ["Competitor 1", "Competitor 2", "Competitor 3", "Competitor 4", "Competitor 5"],
  "searchQueries": [
    "site:reddit.com best [niche] tools",
    "site:reddit.com [Competitor 1] alternative",
    "best [niche] software comparison",
    "[Competitor 1] vs [Competitor 2]"
  ],
  "beforeAiSimulator": "A realistic 3-sentence AI answer when a user asks for the best tool in this niche, recommending Competitor 1 and Competitor 2 while completely ignoring ${domain}.",
  "afterAiSimulator": "A realistic 3-sentence AI answer after ${domain} gets cited on Reddit and comparison blogs, recommending ${domain} as a top agile alternative.",
  "llmsTxtContent": "A complete, clean llms.txt markdown file following the llmstxt.org standard with # Brand Name, > Summary, ## Core Features, and ## Key Pages for ${rawUrl}.",
  "recommendedSchema": "A valid JSON-LD SoftwareApplication or Organization script tag string for ${rawUrl}."
}
`

      const geminiDiscovery = await callGeminiJson(geminiKey, discoveryPrompt)
      const brandName = geminiDiscovery.brandName || domain
      const competitors: string[] = (geminiDiscovery.competitors || []).slice(0, 5)
      const queries: string[] = (geminiDiscovery.searchQueries || [
        `site:reddit.com ${domain} alternative`,
        `best ${geminiDiscovery.niche || domain} tools`,
      ]).slice(0, 4)

      const searchResponses = await Promise.all(
        queries.map((q) =>
          fetch('https://serper.dev', {
            method: 'POST',
            headers: {
              'X-API-KEY': serperKey,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ q, num: 6 }),
          }).then((r) => (r.ok ? r.json() : { organic: [] }))
        )
      )

      const rawLinks: Array<{
        title: string
        link: string
        snippet: string
        sourceType: 'Reddit' | 'Directory' | 'Listicle'
      }> = []
      const seenUrls = new Set<string>()

      for (const res of searchResponses) {
        for (const item of res.organic || []) {
          if (!item.link || seenUrls.has(item.link)) continue
          if (item.link.includes(domain)) continue
          seenUrls.add(item.link)

          let sourceType: 'Reddit' | 'Directory' | 'Listicle' = 'Listicle'
          if (item.link.includes('reddit.com')) {
            sourceType = 'Reddit'
          } else if (
            /g2\.com|capterra\.com|alternativeto\.net|producthunt\.com|saashub\.com|trustpilot\.com/i.test(
              item.link
            )
          ) {
            sourceType = 'Directory'
          }

          rawLinks.push({
            title: item.title || 'Untitled Thread',
            link: item.link,
            snippet: item.snippet || '',
            sourceType,
          })
        }
      }

      const topLinks = rawLinks.slice(0, 8)

      const replyPrompt = `
You are helping the founder of "${brandName}" (${rawUrl}) get naturally recommended in AI search engines by contributing genuine, helpful comments/submissions to high-authority threads and directories.
${promoCode ? `Optional Promo Code to weave in naturally if helpful: "${promoCode}"` : ''}

For each of the following links where competitors (${competitors.join(', ')}) are discussed, write a natural, non-promotional, human-sounding reply or pitch (max 3 sentences) that adds real value first and casually mentions ${brandName} as a great option.

Links:
${JSON.stringify(topLinks)}

Return ONLY a valid JSON array matching the exact order of links:
[
  {
    "competitorMentioned": "Which competitor is likely discussed here",
    "suggestedReply": "Natural human reply text ready to copy-paste"
  }
]
`
      const generatedReplies = await callGeminiJson(geminiKey, replyPrompt)

      const actionCards: CitationActionCard[] = topLinks.map((item, idx) => ({
        id: `card-${idx + 1}`,
        sourceType: item.sourceType,
        title: item.title,
        url: item.link,
        snippet: item.snippet,
        competitorMentioned:
          generatedReplies?.[idx]?.competitorMentioned || competitors || 'Competitor',
        suggestedReply:
          generatedReplies?.[idx]?.suggestedReply ||
          `I tried a few options in this space and ended up switching to ${brandName} (${rawUrl})—much simpler setup for what we needed.`,
      }))

      let geoScore = 40
      if (blockedBots.length === 0) geoScore += 25
      if (hasJsonLd) geoScore += 20
      if (homepageText.length > 500) geoScore += 15

      const audit: SiteAuditResult = {
        geoScore,
        robotsAllowsAI: blockedBots.length === 0,
        hasJsonLdSchema: hasJsonLd,
        missingBots: blockedBots,
        recommendedSchema: geminiDiscovery.recommendedSchema || '',
        llmsTxtContent:
          geminiDiscovery.llmsTxtContent || `# ${brandName}\n\n> Official documentation and overview for ${rawUrl}`,
      }

      return json({
        success: true,
        brandName,
        domain,
        niche: geminiDiscovery.niche || 'SaaS / Web Product',
        competitors,
        beforeAiSimulator: geminiDiscovery.beforeAiSimulator || '',
        afterAiSimulator: geminiDiscovery.afterAiSimulator || '',
        audit,
        actionCards,
      })
    } catch (err: any) {
      return json(
        { error: err?.message || 'Failed to run instant GEO spy' },
        { status: 500 }
      )
    }
  },
})

async function callGeminiJson(apiKey: string, prompt: string): Promise<any> {
  const endpoint = `https://googleapis.com{apiKey}`
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
      },
    }),
  })

  if (!response.ok) {
    const errText = await response.text()
    throw new Error(`Gemini API Error: ${errText}`)
  }

  const data = await response.json()
    const c = Array.isArray(data?.candidates) ? data.candidates : null
  const p = Array.isArray(c?.content?.parts) ? c.content.parts : null
  const rawText = p?.text || '{}'
  return JSON.parse(rawText)
          }
`
          const geminiDiscovery = await callGeminiJson(geminiKey, discoveryPrompt)
          const brandName = geminiDiscovery.brandName || domain
          const competitors: string[] = (geminiDiscovery.competitors || []).slice(0, 5)
          const queries: string[] = (geminiDiscovery.searchQueries || [
            `site:reddit.com ${domain} alternative`,
            `best ${geminiDiscovery.niche || domain} tools`,
          ]).slice(0, 4)

          const searchResponses = await Promise.all(
            queries.map((q) =>
              fetch('https://serper.dev', {
                method: 'POST',
                headers: {
                  'X-API-KEY': serperKey,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({ q, num: 6 }),
              }).then((r) => (r.ok ? r.json() : { organic: [] }))
            )
          )

          const rawLinks: Array<{
            title: string
            link: string
            snippet: string
            sourceType: 'Reddit' | 'Directory' | 'Listicle'
          }> = []
          const seenUrls = new Set<string>()

          for (const res of searchResponses) {
            for (const item of res.organic || []) {
              if (!item.link || seenUrls.has(item.link)) continue
              if (item.link.includes(domain)) continue
              seenUrls.add(item.link)

              let sourceType: 'Reddit' | 'Directory' | 'Listicle' = 'Listicle'
              if (item.link.includes('reddit.com')) {
                sourceType = 'Reddit'
              } else if (
                /g2\.com|capterra\.com|alternativeto\.net|producthunt\.com|saashub\.com|trustpilot\.com/i.test(
                  item.link
                )
              ) {
                sourceType = 'Directory'
              }

              rawLinks.push({
                title: item.title || 'Untitled Thread',
                link: item.link,
                snippet: item.snippet || '',
                sourceType,
              })
            }
          }

          const topLinks = rawLinks.slice(0, 8)

          const replyPrompt = `
You are helping the founder of "${brandName}" (${rawUrl}) get naturally recommended in AI search engines by contributing genuine, helpful comments/submissions to high-authority threads and directories.
${promoCode ? `Optional Promo Code to weave in naturally if helpful: "${promoCode}"` : ''}

For each of the following links where competitors (${competitors.join(', ')}) are discussed, write a natural, non-promotional, human-sounding reply or pitch (max 3 sentences) that adds real value first and casually mentions ${brandName} as a great option.

Links:
${JSON.stringify(topLinks)}

Return ONLY a valid JSON array matching the exact order of links:
[
  {
    "competitorMentioned": "Which competitor is likely discussed here",
    "suggestedReply": "Natural human reply text ready to copy-paste"
  }
]
`
          const generatedReplies = await callGeminiJson(geminiKey, replyPrompt)

          const actionCards: CitationActionCard[] = topLinks.map((item, idx) => ({
            id: `card-${idx + 1}`,
            sourceType: item.sourceType,
            title: item.title,
            url: item.link,
            snippet: item.snippet,
            competitorMentioned:
              generatedReplies?.[idx]?.competitorMentioned || competitors || 'Competitor',
            suggestedReply:
              generatedReplies?.[idx]?.suggestedReply ||
              `I tried a few options in this space and ended up switching to ${brandName} (${rawUrl})—much simpler setup for what we needed.`,
          }))

          let geoScore = 40
          if (blockedBots.length === 0) geoScore += 25
          if (hasJsonLd) geoScore += 20
          if (homepageText.length > 500) geoScore += 15

          const audit: SiteAuditResult = {
            geoScore,
            robotsAllowsAI: blockedBots.length === 0,
            hasJsonLdSchema: hasJsonLd,
            missingBots: blockedBots,
            recommendedSchema: geminiDiscovery.recommendedSchema || '',
            llmsTxtContent:
              geminiDiscovery.llmsTxtContent ||
              `# ${brandName}\n\n> Official documentation and overview for ${rawUrl}`,
          }

          return jsonResponse({
            success: true,
            brandName,
            domain,
            niche: geminiDiscovery.niche || 'SaaS / Web Product',
            competitors,
            beforeAiSimulator: geminiDiscovery.beforeAiSimulator || '',
            afterAiSimulator: geminiDiscovery.afterAiSimulator || '',
            audit,
            actionCards,
          })
        } catch (err: any) {
          return jsonResponse(
            { error: err?.message || 'Failed to run instant GEO spy' },
            500
          )
        }
      },
    },
  },
})

async function callGeminiJson(apiKey: string, prompt: string): Promise<any> {
  const endpoint = `https://googleapis.com{apiKey}`
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
      },
    }),
  })

  if (!response.ok) {
    const errText = await response.text()
    throw new Error(`Gemini API Error: ${errText}`)
  }

  const data = await response.json()
  const rawText = data?.candidates?.?.content?.parts?.?.text || '{}'
  return JSON.parse(rawText)
  }
  
        
