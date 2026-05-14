import { chromium, Browser } from 'playwright';
import { auditSinglePage, normalizeForQueue, PageAuditResult } from './audit';
import { URL } from 'url';

export interface CrawlProgress {
  crawled: number;
  total: number;
  currentUrl: string;
  phase: 'crawling' | 'done';
  pageResult?: PageAuditResult;
  queue?: { url: string; depth: number }[];
  visited?: string[];
}

export interface CrawlEngineResult {
  pages: PageAuditResult[];
  robotsTxtFound: boolean;
  sitemapXmlFound: boolean;
  queue?: { url: string; depth: number }[];
  visited?: string[];
}

function isValidUrl(urlString: string): boolean {
  try {
    const u = new URL(urlString);
    // Ignore common auth/login paths
    const path = u.pathname.toLowerCase();
    if (path.includes('/login') || path.includes('/signin') || path.includes('/auth') || path.includes('/logout')) {
      return false;
    }
    // Ignore low-value tracking parameters
    const params = Array.from(u.searchParams.keys()).map(k => k.toLowerCase());
    if (params.some(p => p === 'share' || p === 'nb' || p === 'trk' || p.startsWith('utm_'))) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function crawlSite(
  startUrl: string,
  maxPages: number = 1000,
  onProgress: (progress: CrawlProgress) => void,
  initialQueue?: { url: string; depth: number }[],
  initialVisited?: string[],
  initialRobotsTxt?: boolean,
  initialSitemapXml?: boolean,
  abortSignal?: AbortSignal
): Promise<CrawlEngineResult> {
  const rawStart = startUrl.startsWith('http') ? startUrl : 'https://' + startUrl;
  let normalizedStart: string;
  try {
    const u = new URL(rawStart);
    u.hash = '';
    normalizedStart = u.toString().replace(/\/$/, '') || u.toString();
  } catch {
    throw new Error('Invalid URL provided');
  }

  const baseDomain = new URL(normalizedStart).hostname;
  const visited = new Set<string>(initialVisited || []);
  const queue: { url: string; depth: number }[] = initialQueue && initialQueue.length > 0 
    ? [...initialQueue] 
    : [{ url: normalizedStart, depth: 0 }];
  const results: PageAuditResult[] = [];

  const browser = await chromium.launch({ headless: true });
  
  let robotsTxtFound = initialRobotsTxt || false;
  let sitemapXmlFound = initialSitemapXml || false;

  try {
    // Quick check for robots.txt and sitemap.xml if not resuming
    if (!initialQueue) {
      try {
      const robotsUrl = new URL('/robots.txt', normalizedStart).toString();
      const sitemapUrl = new URL('/sitemap.xml', normalizedStart).toString();
      
      const context = await browser.newContext({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        ignoreHTTPSErrors: true,
      });
      const page = await context.newPage();
      
      const robRes = await page.goto(robotsUrl, { timeout: 5000 });
      if (robRes && robRes.status() >= 200 && robRes.status() < 300) robotsTxtFound = true;

      const mapRes = await page.goto(sitemapUrl, { timeout: 5000 });
      if (mapRes && mapRes.status() >= 200 && mapRes.status() < 300) sitemapXmlFound = true;
      
      await context.close();
    } catch { /* ignore if these fail */ }
    } // End of if (!initialQueue)

    // Start BFS Crawl
    while (queue.length > 0 && visited.size < maxPages) {
      if (abortSignal?.aborted) {
        break;
      }

      const { url, depth } = queue.shift()!;
      if (visited.has(url)) continue;
      visited.add(url);

      // Report start of page crawl
      onProgress({
        crawled: visited.size,
        total: Math.min(maxPages, visited.size + queue.length),
        currentUrl: url,
        phase: 'crawling',
      });

      const pageResult = await auditSinglePage(url, browser, depth, 15000);
      
      // Check if it's an external redirect
      if (pageResult.redirectChain.length > 0) {
        try {
          const finalUrl = new URL(pageResult.url);
          if (finalUrl.hostname.replace(/^www\./, '') !== baseDomain.replace(/^www\./, '')) {
             // It redirected to an external domain, skip adding to results and don't queue its links
             continue;
          }
        } catch { /* ignore */ }
      }

      results.push(pageResult);

      for (const link of pageResult.internalLinks) {
        if (!isValidUrl(link)) continue;
        try {
          const linkUrl = new URL(link);
          const linkHost = linkUrl.hostname.replace(/^www\./, '');
          const baseHost = baseDomain.replace(/^www\./, '');
          if (linkHost === baseHost) {
            const normalized = normalizeForQueue(link);
            if (!visited.has(normalized) && !queue.find(q => q.url === normalized)) {
              queue.push({ url: normalized, depth: depth + 1 });
            }
          }
        } catch { /* ignore */ }
      }

      // Stream the page result and updated queue/visited state to the frontend
      // so it can save progress locally
      onProgress({
        crawled: visited.size,
        total: Math.min(maxPages, visited.size + queue.length),
        currentUrl: url,
        phase: 'crawling',
        pageResult,
        queue: [...queue],
        visited: Array.from(visited)
      });
    }
  } finally {
    await browser.close();
  }

  // Only fire the final 'done' event if we didn't abort midway
  if (!abortSignal?.aborted) {
    onProgress({
      crawled: results.length,
      total: results.length,
      currentUrl: '',
      phase: 'done',
    });
  }

  return { 
    pages: results, 
    robotsTxtFound, 
    sitemapXmlFound,
    queue: [...queue],
    visited: Array.from(visited)
  } as CrawlEngineResult;
}
