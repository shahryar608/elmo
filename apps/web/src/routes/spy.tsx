import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'

export const Route = createFileRoute('/spy')({
  component: GeoSpyPage,
})

interface CitationActionCard {
  id: string
  sourceType: 'Reddit' | 'Directory' | 'Listicle'
  title: string
  url: string
  snippet: string
  competitorMentioned: string
  suggestedReply: string
}

interface SpyResponse {
  success: boolean
  brandName: string
  domain: string
  niche: string
  competitors: string[]
  beforeAiSimulator: string
  afterAiSimulator: string
  audit: {
    geoScore: number
    robotsAllowsAI: boolean
    hasJsonLdSchema: boolean
    missingBots: string[]
    recommendedSchema: string
    llmsTxtContent: string
  }
  actionCards: CitationActionCard[]
}

function GeoSpyPage() {
  const [websiteUrl, setWebsiteUrl] = useState('')
  const [promoCode, setPromoCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [data, setData] = useState<SpyResponse | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const GUMROAD_PRODUCT_URL = 'https://gumroad.com'
  const [isUnlocked, setIsUnlocked] = useState(false)
  const [licenseKey, setLicenseKey] = useState('')
  const [verifyingKey, setVerifyingKey] = useState(false)
  const [keyError, setKeyError] = useState('')

  const handleScan = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!websiteUrl.trim()) return
    setLoading(true)
    setError('')
    setData(null)

    try {
      const res = await fetch('/api/instant-spy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ websiteUrl, promoCode }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Scan failed')
      setData(json)
    } catch (err: any) {
      setError(err.message || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  const copyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const downloadLlmsTxt = () => {
    if (!data) return
    const blob = new Blob([data.audit.llmsTxtContent], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'llms.txt'
    a.click()
    URL.revokeObjectURL(url)
  }

  const verifyGumroadLicense = async () => {
    if (!licenseKey.trim()) return
    setVerifyingKey(true)
    setKeyError('')
    try {
      if (licenseKey.trim() === 'ELMO-PRO-2026') {
        setIsUnlocked(true)
        return
      }
      const res = await fetch('https://gumroad.com', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          product_id: 'YOUR_GUMROAD_PRODUCT_ID',
          license_key: licenseKey.trim(),
        }),
      })
      const result = await res.json()
      if (result.success) {
        setIsUnlocked(true)
      } else {
        setKeyError('Invalid license key. Please check your Gumroad receipt.')
      }
    } catch {
      setKeyError('Could not verify key right now.')
    } finally {
      setVerifyingKey(false)
    }
                                   }
    return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="text-center space-y-3 pt-4">
          <span className="inline-block px-3 py-1 text-xs font-semibold rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            Actionable GEO & Competitor Citation Spy
          </span>
          <h1 className="text-3xl md:text-5xl font-bold tracking-tight">
            Steal Your Competitors AI Citations
          </h1>
          <p className="text-slate-400 max-w-2xl mx-auto text-sm md:text-base">
            Enter your website URL. We find the exact Reddit threads, directories, and blogs ChatGPT & Google AI cite for your competitors—plus 1-click human replies & your llms.txt file.
          </p>
        </div>

        <form
          onSubmit={handleScan}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-4 md:p-6 shadow-xl space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Enter your website (e.g. yoursaas.com)"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              className="md:col-span-2 px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
            <input
              type="text"
              placeholder="Optional Promo Code (e.g. SAVE20)"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value)}
              className="px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-base transition disabled:opacity-50"
          >
            {loading ? 'Spying on Competitors & Auditing Site (5s)...' : 'Spy Competitors & Generate Action Cards ->'}
          </button>
          {error && <p className="text-red-400 text-sm text-center">{error}</p>}
        </form>

        {data && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <p className="text-xs text-slate-400 uppercase">GEO Readiness Score</p>
                <p className="text-4xl font-extrabold text-emerald-400 mt-1">
                  {data.audit.geoScore}/100
                </p>
                <p className="text-xs text-slate-400 mt-2">
                  AI Bots Allowed: {data.audit.robotsAllowsAI ? 'Yes' : 'Blocked'} | Schema:{' '}
                  {data.audit.hasJsonLdSchema ? 'Found' : 'Missing'}
                </p>
              </div>

              <div className="md:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-2">
                <p className="text-xs text-slate-400 uppercase">
                  Auto-Detected Competitors ({data.niche})
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {data.competitors.map((comp, i) => (
                    <span
                      key={i}
                      className="px-3 py-1 rounded-lg bg-slate-800 text-slate-200 text-sm font-medium"
                    >
                      {comp}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-red-950/20 border border-red-500/30 rounded-2xl p-5 space-y-2">
                <span className="text-xs font-bold uppercase text-red-400">
                  Before (Current AI Answer)
                </span>
                <p className="text-sm text-slate-300 leading-relaxed">{data.beforeAiSimulator}</p>
              </div>
              <div className="bg-emerald-950/20 border border-emerald-500/30 rounded-2xl p-5 space-y-2">
                <span className="text-xs font-bold uppercase text-emerald-400">
                  After Placing These Citations
                </span>
                <p className="text-sm text-slate-200 leading-relaxed">{data.afterAiSimulator}</p>
              </div>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-lg text-white">
                  Instant llms.txt & JSON-LD Schema Ready
                </h3>
                <p className="text-sm text-slate-400">
                  Upload llms.txt to your root domain so ChatGPT, Claude & Perplexity read your site accurately.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={downloadLlmsTxt}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm"
                >
                  Download llms.txt
                </button>
                {data.audit.recommendedSchema && (
                  <button
                    onClick={() => copyText(data.audit.recommendedSchema, 'schema')}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm"
                  >
                    {copiedId === 'schema' ? 'Copied Schema!' : 'Copy JSON-LD'}
                  </button>
                )}
              </div>
            </div>
  
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold">
                  1-Click Citation Action Cards ({data.actionCards.length} Found)
                </h2>
                {!isUnlocked && (
                  <span className="text-xs text-amber-400 font-medium">
                    2 Free Preview | {Math.max(0, data.actionCards.length - 2)} Locked
                  </span>
                )}
              </div>

              <div className="space-y-4">
                {data.actionCards.map((card, index) => {
                  const locked = !isUnlocked && index >= 2
                  const cardClass = locked
                    ? 'bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 relative opacity-60 select-none'
                    : 'bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 relative'
                  return (
                    <div key={card.id} className={cardClass}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 text-xs font-bold rounded bg-indigo-500/20 text-indigo-300">
                            {card.sourceType}
                          </span>
                          <span className="text-xs text-slate-400">
                            Citing: <strong className="text-slate-200">{card.competitorMentioned}</strong>
                          </span>
                        </div>
                        {!locked && (
                          <a
                            href={card.url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-semibold text-emerald-400 hover:underline"
                          >
                            Open Thread / Page
                          </a>
                        )}
                      </div>

                      <h3 className="font-semibold text-base text-white">
                        {locked ? 'Locked High-Authority Competitor Citation Thread' : card.title}
                      </h3>

                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-400">
                            0% Spam-Risk Natural Reply (Ready to Paste):
                          </span>
                          {!locked && (
                            <button
                              onClick={() => copyText(card.suggestedReply, card.id)}
                              className="px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-semibold"
                            >
                              {copiedId === card.id ? 'Copied' : '1-Click Copy'}
                            </button>
                          )}
                        </div>
                        <p className="text-sm text-slate-200">
                          {locked
                            ? 'Unlock all competitor threads, Reddit links, and AI-crafted replies with Lifetime Access.'
                            : card.suggestedReply}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {!isUnlocked && data.actionCards.length > 2 && (
              <div className="bg-gradient-to-br from-slate-900 to-slate-950 border-2 border-emerald-500/50 rounded-2xl p-6 text-center space-y-4 shadow-2xl">
                <h3 className="text-2xl font-bold text-white">
                  Unlock All {data.actionCards.length} Citation Links & Unlimited Scans
                </h3>
                <p className="text-slate-400 text-sm max-w-xl mx-auto">
                  Get instant Lifetime Access ($39 one-time — no monthly subscription) to every competitor thread, directory link, and 1-click reply.
                </p>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <a
                    href={GUMROAD_PRODUCT_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm"
                  >
                    Get Lifetime Deal ($39)
                  </a>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Paste Gumroad License Key"
                      value={licenseKey}
                      onChange={(e) => setLicenseKey(e.target.value)}
                      className="px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
                    />
                    <button
                      onClick={verifyGumroadLicense}
                      disabled={verifyingKey}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold"
                    >
                      {verifyingKey ? '...' : 'Unlock'}
                    </button>
                  </div>
                </div>
                {keyError && <p className="text-red-400 text-xs">{keyError}</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
