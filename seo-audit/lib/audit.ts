import * as cheerio from 'cheerio';
import { Browser } from 'playwright';
import { URL } from 'url';
import crypto from 'crypto';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AuditIssue {
  pageUrl: string;
  type: string;
  severity: 'high' | 'medium' | 'low';
  explanation: string;
  recommendation: string;
  category: 'technical' | 'on-page' | 'performance';
}

export interface PageAuditResult {
  url: string;
  statusCode: number;
  loadTime: number;
  title: string;
  titleLength: number;
  metaDescription: string;
  metaDescriptionLength: number;
  h1Tags: string[];
  h2Count: number;
  h3Count: number;
  wordCount: number;
  imageCount: number;
  imagesMissingAlt: number;
  largeImages: number;
  internalLinksCount: number;
  externalLinksCount: number;
  internalLinks: string[];
  emptyAnchorLinks: number;
  canonicalUrl: string | null;
  isIndexable: boolean;
  hasHTTPS: boolean;
  hasStructuredData: boolean;
  hasOpenGraph: boolean;
  redirectChain: string[];
  crawlDepth: number;
  contentHash: string;
  issues: AuditIssue[];
  passedChecks: string[];
  seoScore: number;
  techScore: number;
  onPageScore: number;
  perfScore: number;
  timedOut: boolean;
  error?: string;
  fcp: number;
}

export interface SiteWideIssues {
  duplicateTitles: { title: string; pages: string[] }[];
  duplicateMetaDescriptions: { desc: string; pages: string[] }[];
  duplicateContent: { hash: string; pages: string[] }[];
  pagesWithoutH1: string[];
  multipleH1s: string[];
  thinContentPages: { url: string; wordCount: number }[];
  orphanPages: string[];
  brokenLinks: { fromUrl: string; brokenUrl: string; statusCode: number }[];
}

export interface Insight {
  title: string;
  description: string;
  whyItMatters: string;
  affectedScope: string | number;
  priority: 'high' | 'medium' | 'low';
  action: string;
  score: number;
}

export interface QuickWin {
  title: string;
  description: string;
  whyItMatters: string;
  pagesAffected: number;
  effort: 'Low' | 'Medium';
  exampleUrls: string[];
  score: number;
}

export interface GroupedIssue {
  type: string;
  count: number;
  severity: 'high' | 'medium' | 'low';
  category: 'technical' | 'on-page' | 'performance';
  exampleUrls: string[];
  recommendation: string;
}

export interface PriorityFixes {
  critical: GroupedIssue[];
  quickWins: GroupedIssue[];
}

export interface SiteAuditResult {
  rootUrl: string;
  crawledAt: string;
  totalPages: number;
  overallScore: number;
  techScore: number;
  onPageScore: number;
  perfScore: number;
  issuesSummary: { high: number; medium: number; low: number };
  pages: PageAuditResult[];
  siteWideIssues: SiteWideIssues;
  priorityFixes: PriorityFixes;
  insights: Insight[];
  quickWins: QuickWin[];
  robotsTxtFound: boolean;
  sitemapXmlFound: boolean;
}

// ─── URL Helpers ──────────────────────────────────────────────────────────────

export function normalizeUrl(raw: string): string {
  const url = raw.startsWith('http') ? raw : 'https://' + raw;
  try {
    return new URL(url).toString();
  } catch {
    throw new Error('Invalid URL');
  }
}

export function normalizeForQueue(href: string): string {
  try {
    const u = new URL(href);
    u.hash = '';
    if (u.pathname !== '/') u.pathname = u.pathname.replace(/\/$/, '');
    return u.toString();
  } catch {
    return href;
  }
}

function generateHash(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex').substring(0, 16);
}

// ─── Single-Page Auditor ──────────────────────────────────────────────────────

export async function auditSinglePage(
  targetUrl: string,
  browser: Browser,
  crawlDepth: number,
  pageTimeout = 15000
): Promise<PageAuditResult> {
  const result: PageAuditResult = {
    url: targetUrl,
    statusCode: 0,
    loadTime: 0,
    title: '',
    titleLength: 0,
    metaDescription: '',
    metaDescriptionLength: 0,
    h1Tags: [],
    h2Count: 0,
    h3Count: 0,
    wordCount: 0,
    imageCount: 0,
    imagesMissingAlt: 0,
    largeImages: 0,
    internalLinksCount: 0,
    externalLinksCount: 0,
    internalLinks: [],
    emptyAnchorLinks: 0,
    canonicalUrl: null,
    isIndexable: true,
    hasHTTPS: targetUrl.startsWith('https'),
    hasStructuredData: false,
    hasOpenGraph: false,
    redirectChain: [],
    crawlDepth,
    contentHash: '',
    issues: [],
    passedChecks: [],
    seoScore: 100,
    techScore: 100,
    onPageScore: 100,
    perfScore: 100,
    timedOut: false,
    fcp: 0,
  };

  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    ignoreHTTPSErrors: true, // Also ignore HTTPS errors for poorly configured local/staging sites
  });
  const page = await context.newPage();

  try {
    const start = Date.now();
    const response = await page.goto(targetUrl, {
      waitUntil: 'domcontentloaded',
      timeout: pageTimeout,
    });
    result.loadTime = Date.now() - start;

    if (!response) {
      result.issues.push({
        pageUrl: targetUrl, type: 'No Response', severity: 'high',
        explanation: 'The server returned no response.',
        recommendation: 'Verify the URL is publicly accessible.',
        category: 'technical',
      });
      return finalizeScore(result);
    }

    // Redirect chain extraction
    let req = response.request();
    const chain: string[] = [];
    while (req.redirectedFrom()) {
      chain.push(req.redirectedFrom()!.url());
      req = req.redirectedFrom()!;
    }
    result.redirectChain = chain.reverse();

    result.statusCode = response.status();
    const html = await page.content();
    const $ = cheerio.load(html);

    // Performance metrics extraction
    try {
      const timings = await page.evaluate(() => {
        const paint = performance.getEntriesByType('paint').find(p => p.name === 'first-contentful-paint');
        return { fcp: paint ? paint.startTime : 0 };
      });
      result.fcp = timings.fcp;
    } catch { /* ignore if evaluate fails */ }

    runTechnicalChecks($, targetUrl, result);
    runOnPageChecks($, targetUrl, result);
    runPerformanceChecks(result);

    return finalizeScore(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const isTimeout = msg.includes('timeout') || msg.includes('Timeout');
    result.timedOut = isTimeout;
    result.error = msg;
    result.issues.push({
      pageUrl: targetUrl,
      type: isTimeout ? 'Page Timeout' : 'Crawl Error',
      severity: 'high',
      explanation: isTimeout ? `Page exceeded ${pageTimeout / 1000}s.` : `Error: ${msg}`,
      recommendation: isTimeout ? 'Improve response time.' : 'Ensure public access.',
      category: 'technical',
    });
    return finalizeScore(result);
  } finally {
    await context.close();
  }
}

// ─── Technical Checks ─────────────────────────────────────────────────────────

function runTechnicalChecks(
  $: cheerio.CheerioAPI,
  url: string,
  result: PageAuditResult
) {
  const { statusCode } = result;

  // Status code
  if (statusCode >= 200 && statusCode < 300) {
    result.passedChecks.push(`Returned ${statusCode} OK.`);
  } else if (statusCode >= 300 && statusCode < 400) {
    result.issues.push({
      pageUrl: url, type: 'Redirect Detected', severity: 'low',
      explanation: `Returned ${statusCode} redirect.`,
      recommendation: 'Ensure redirects are permanent (301) and point directly to the final destination.',
      category: 'technical',
    });
  } else if (statusCode >= 400) {
    result.issues.push({
      pageUrl: url, type: `HTTP ${statusCode} Error`, severity: 'high',
      explanation: `Returned ${statusCode} error status.`,
      recommendation: 'Fix the error or redirect the page.',
      category: 'technical',
    });
  }

  // Redirect chain
  if (result.redirectChain.length > 1) {
    result.issues.push({
      pageUrl: url, type: 'Redirect Chain', severity: 'medium',
      explanation: `URL passes through ${result.redirectChain.length} redirects before loading.`,
      recommendation: 'Update internal links to point directly to the final destination URL.',
      category: 'technical',
    });
  }

  // HTTPS
  if (!result.hasHTTPS) {
    result.issues.push({
      pageUrl: url, type: 'Missing HTTPS', severity: 'high',
      explanation: 'Served insecurely.',
      recommendation: 'Install an SSL certificate.',
      category: 'technical',
    });
  }

  // Canonical
  const canonical = $('link[rel="canonical"]').attr('href') || null;
  result.canonicalUrl = canonical;
  if (canonical) {
    result.passedChecks.push('Canonical tag is present.');
    try {
      const canUrl = new URL(canonical, url);
      const baseHost = new URL(url).hostname.replace(/^www\./, '');
      const canHost = canUrl.hostname.replace(/^www\./, '');
      if (canHost !== baseHost) {
        result.issues.push({
          pageUrl: url, type: 'External Canonical', severity: 'medium',
          explanation: `Canonical points to a different domain: ${canonical}`,
          recommendation: 'Ensure external canonicalization is intentional.',
          category: 'technical',
        });
      }
    } catch { /* ignore */ }
  } else {
    result.issues.push({
      pageUrl: url, type: 'Missing Canonical Tag', severity: 'medium',
      explanation: 'No canonical URL defined.',
      recommendation: 'Add <link rel="canonical" href="..."> to prevent duplication.',
      category: 'technical',
    });
  }

  // Indexability
  const robotsMeta = $('meta[name="robots"]').attr('content') || '';
  result.isIndexable = !robotsMeta.toLowerCase().includes('noindex');
  if (!result.isIndexable) {
    result.issues.push({
      pageUrl: url, type: 'Page Set to Noindex', severity: 'high',
      explanation: 'Search engines are blocked from indexing this page.',
      recommendation: 'Remove the noindex directive if intentional.',
      category: 'technical',
    });
  } else {
    result.passedChecks.push('Page is indexable.');
  }

  if (result.isIndexable && canonical) {
     try {
       const normCan = normalizeForQueue(new URL(canonical, url).toString());
       const normUrl = normalizeForQueue(url);
       if (normCan !== normUrl) {
         result.issues.push({
            pageUrl: url, type: 'Indexable Non-Canonical', severity: 'medium',
            explanation: 'Page is indexable but canonical points elsewhere.',
            recommendation: 'Ensure this is correct, otherwise search engines might ignore the canonical.',
            category: 'technical',
         });
       }
     } catch {}
  }

  // Structured data
  result.hasStructuredData = $('script[type="application/ld+json"]').length > 0;

  // URL length and parameters
  const parsedUrl = new URL(url);
  if (parsedUrl.pathname.length > 75) {
    result.issues.push({
      pageUrl: url, type: 'URL Too Long', severity: 'low',
      explanation: `URL path is ${parsedUrl.pathname.length} characters.`,
      recommendation: 'Keep URLs under 75 characters.',
      category: 'technical',
    });
  }
  if (Array.from(parsedUrl.searchParams.keys()).length > 2) {
    result.issues.push({
      pageUrl: url, type: 'Parameterized URL', severity: 'low',
      explanation: `URL contains excessive query parameters.`,
      recommendation: 'Use clean, descriptive URL paths where possible.',
      category: 'technical',
    });
  }
}

// ─── On-Page Checks ───────────────────────────────────────────────────────────

function runOnPageChecks(
  $: cheerio.CheerioAPI,
  url: string,
  result: PageAuditResult
) {
  const base = new URL(url);

  // Title
  const title = $('title').text().trim();
  result.title = title;
  result.titleLength = title.length;
  if (!title) {
    result.issues.push({
      pageUrl: url, type: 'Missing Title Tag', severity: 'high',
      explanation: 'The page has no <title> element.',
      recommendation: 'Add a descriptive title tag between 50–60 characters.',
      category: 'on-page',
    });
  } else if (title.length < 30) {
    result.issues.push({
      pageUrl: url, type: 'Title Tag Too Short', severity: 'medium',
      explanation: `Title is ${title.length} chars.`,
      recommendation: 'Expand to 50–60 characters.',
      category: 'on-page',
    });
  } else if (title.length > 70) {
    result.issues.push({
      pageUrl: url, type: 'Title Tag Too Long', severity: 'medium',
      explanation: `Title is ${title.length} chars.`,
      recommendation: 'Shorten to under 60 characters.',
      category: 'on-page',
    });
  } else {
    result.passedChecks.push('Optimal title tag length.');
  }

  // Meta description
  const metaDesc = $('meta[name="description"]').attr('content') || '';
  result.metaDescription = metaDesc;
  result.metaDescriptionLength = metaDesc.length;
  if (!metaDesc) {
    result.issues.push({
      pageUrl: url, type: 'Missing Meta Description', severity: 'high',
      explanation: 'No meta description found.',
      recommendation: 'Add a meta description of 120–160 characters.',
      category: 'on-page',
    });
  } else if (metaDesc.length < 100) {
    result.issues.push({
      pageUrl: url, type: 'Meta Description Too Short', severity: 'low',
      explanation: `Meta description is ${metaDesc.length} characters.`,
      recommendation: 'Expand to 120–160 characters.',
      category: 'on-page',
    });
  } else if (metaDesc.length > 170) {
    result.issues.push({
      pageUrl: url, type: 'Meta Description Too Long', severity: 'low',
      explanation: `Meta description is ${metaDesc.length} chars.`,
      recommendation: 'Keep under 160 characters.',
      category: 'on-page',
    });
  } else {
    result.passedChecks.push('Optimal meta description length.');
  }

  // Heading Hierarchy
  const h1s = $('h1').map((_, el) => $(el).text().trim()).get();
  result.h1Tags = h1s;
  if (h1s.length === 0) {
    result.issues.push({
      pageUrl: url, type: 'Missing H1 Tag', severity: 'high',
      explanation: 'No H1 heading found.',
      recommendation: 'Add exactly one H1 tag.',
      category: 'on-page',
    });
  } else if (h1s.length > 1) {
    result.issues.push({
      pageUrl: url, type: 'Multiple H1 Tags', severity: 'medium',
      explanation: `Found ${h1s.length} H1 tags.`,
      recommendation: 'Consolidate to one H1 per page.',
      category: 'on-page',
    });
  }

  result.h2Count = $('h2').length;
  result.h3Count = $('h3').length;

  if (result.h3Count > 0 && result.h2Count === 0) {
    result.issues.push({
      pageUrl: url, type: 'Invalid Heading Hierarchy', severity: 'medium',
      explanation: 'H3 tags are used but no H2 tags exist.',
      recommendation: 'Ensure headings follow a logical H1 -> H2 -> H3 structure.',
      category: 'on-page',
    });
  }

  // Word count & Content hash
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
  result.wordCount = bodyText.split(' ').filter((w) => w.length > 0).length;
  result.contentHash = generateHash(bodyText);

  if (result.wordCount < 300 && result.statusCode === 200) {
    result.issues.push({
      pageUrl: url, type: 'Thin Content', severity: 'medium',
      explanation: `Only ~${result.wordCount} words detected.`,
      recommendation: 'Aim for at least 600–1000 words.',
      category: 'on-page',
    });
  }

  // Images alt and dimensions
  const images = $('img');
  result.imageCount = images.length;
  let missingAlt = 0;
  let missingDimensions = 0;
  images.each((_, img) => {
    if (!$(img).attr('alt') && $(img).attr('alt') !== '') missingAlt++;
    if (!$(img).attr('width') || !$(img).attr('height')) missingDimensions++;
  });
  result.imagesMissingAlt = missingAlt;
  result.largeImages = missingDimensions; // proxy for unoptimized/layout-shifting images

  if (missingAlt > 0) {
    result.issues.push({
      pageUrl: url, type: 'Images Missing Alt Text', severity: 'medium',
      explanation: `${missingAlt} images have no alt attribute.`,
      recommendation: 'Add descriptive alt text.',
      category: 'on-page',
    });
  }
  if (missingDimensions > 0) {
    result.issues.push({
      pageUrl: url, type: 'Images Missing Dimensions', severity: 'low',
      explanation: `${missingDimensions} images are missing width/height attributes.`,
      recommendation: 'Specify dimensions to prevent Cumulative Layout Shift (CLS).',
      category: 'on-page',
    });
  }

  // Links & Anchor Text
  const internalSet = new Set<string>();
  let extCount = 0;
  let emptyAnchors = 0;

  $('a[href]').each((_, el) => {
    const $el = $(el);
    const href = $el.attr('href') || '';
    
    // Check anchor text
    const text = $el.text().trim();
    const hasImage = $el.find('img').length > 0;
    const hasAria = $el.attr('aria-label') || $el.attr('title');
    if (!text && !hasImage && !hasAria) {
      emptyAnchors++;
    }

    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
    try {
      const linkUrl = new URL(href, url);
      const linkHost = linkUrl.hostname.replace(/^www\./, '');
      const baseHost = base.hostname.replace(/^www\./, '');
      if (linkHost === baseHost) {
        linkUrl.hash = '';
        const norm = normalizeForQueue(linkUrl.toString());
        if (norm !== normalizeForQueue(url)) internalSet.add(norm);
      } else {
        extCount++;
      }
    } catch { /* ignore */ }
  });

  result.internalLinks = Array.from(internalSet);
  result.internalLinksCount = result.internalLinks.length;
  result.externalLinksCount = extCount;
  result.emptyAnchorLinks = emptyAnchors;

  if (emptyAnchors > 0) {
    result.issues.push({
      pageUrl: url, type: 'Empty Anchor Text', severity: 'medium',
      explanation: `${emptyAnchors} links have no descriptive text.`,
      recommendation: 'Ensure all links have descriptive anchor text or aria-labels.',
      category: 'on-page',
    });
  }

  if (result.internalLinksCount === 0 && result.statusCode === 200) {
    result.issues.push({
      pageUrl: url, type: 'No Internal Links', severity: 'medium',
      explanation: `Page has no links to other pages.`,
      recommendation: 'Add internal links to improve crawlability.',
      category: 'on-page',
    });
  }
}

// ─── Performance Checks ───────────────────────────────────────────────────────

function runPerformanceChecks(result: PageAuditResult) {
  if (result.loadTime > 3000) {
    result.issues.push({
      pageUrl: result.url, type: 'Slow Load Time', severity: 'high',
      explanation: `Page took ${(result.loadTime / 1000).toFixed(2)}s to load completely.`,
      recommendation: 'Optimize images, minimize scripts, and leverage caching.',
      category: 'performance',
    });
  } else if (result.loadTime > 1500) {
    result.issues.push({
      pageUrl: result.url, type: 'Moderate Load Time', severity: 'medium',
      explanation: `Page took ${(result.loadTime / 1000).toFixed(2)}s to load.`,
      recommendation: 'Review performance bottlenecks.',
      category: 'performance',
    });
  }

  if (result.fcp > 2000) {
    result.issues.push({
      pageUrl: result.url, type: 'Slow First Contentful Paint', severity: 'medium',
      explanation: `FCP took ${(result.fcp / 1000).toFixed(2)}s.`,
      recommendation: 'Reduce server response times and render-blocking resources.',
      category: 'performance',
    });
  }
}

// ─── Score Calculation ────────────────────────────────────────────────────────

function finalizeScore(result: PageAuditResult): PageAuditResult {
  let techPenalty = 0;
  let onPagePenalty = 0;
  let perfPenalty = 0;

  for (const issue of result.issues) {
    const penalty = issue.severity === 'high' ? 20 : issue.severity === 'medium' ? 10 : 5;
    if (issue.category === 'technical') techPenalty += penalty;
    else if (issue.category === 'on-page') onPagePenalty += penalty;
    else if (issue.category === 'performance') perfPenalty += penalty;
  }

  // Cap penalties to maintain realistic scores
  techPenalty = Math.min(60, techPenalty);    // Tech score never drops below 40
  onPagePenalty = Math.min(60, onPagePenalty); // On-page never drops below 40
  perfPenalty = Math.min(80, perfPenalty);     // Perf score never drops below 20

  result.techScore = Math.max(0, 100 - techPenalty);
  result.onPageScore = Math.max(0, 100 - onPagePenalty);
  result.perfScore = Math.max(0, 100 - perfPenalty);

  // Weighted overall score: 40% tech, 40% on-page, 20% perf
  result.seoScore = Math.round(
    (result.techScore * 0.4) + (result.onPageScore * 0.4) + (result.perfScore * 0.2)
  );

  return result;
}
