import {
  PageAuditResult,
  SiteAuditResult,
  SiteWideIssues,
  PriorityFixes,
  AuditIssue,
  GroupedIssue,
  Insight,
  QuickWin
} from './audit';

export function analyzeSite(
  rootUrl: string,
  pages: PageAuditResult[],
  robotsTxtFound: boolean,
  sitemapXmlFound: boolean
): SiteAuditResult {
  const siteWideIssues = buildSiteWideIssues(pages);

  // Collect all per-page issues
  const allPageIssues = pages.flatMap((p) => p.issues);
  
  // Create site-wide abstract issues for the summary count
  const siteWideFlat = [
    ...siteWideIssues.duplicateTitles.map(() => 'medium' as const),
    ...siteWideIssues.duplicateMetaDescriptions.map(() => 'medium' as const),
    ...siteWideIssues.duplicateContent.map(() => 'high' as const),
    ...siteWideIssues.pagesWithoutH1.map(() => 'high' as const),
    ...siteWideIssues.multipleH1s.map(() => 'medium' as const),
    ...siteWideIssues.thinContentPages.map(() => 'medium' as const),
    ...siteWideIssues.brokenLinks.map(() => 'high' as const),
  ];

  if (!robotsTxtFound) siteWideFlat.push('medium');
  if (!sitemapXmlFound) siteWideFlat.push('medium');

  const issuesSummary = {
    high: allPageIssues.filter((i) => i.severity === 'high').length + siteWideFlat.filter((s) => s === 'high').length,
    medium: allPageIssues.filter((i) => i.severity === 'medium').length + siteWideFlat.filter((s) => s === 'medium').length,
    low: allPageIssues.filter((i) => i.severity === 'low').length,
  };

  const priorityFixes = buildPriorityFixes(allPageIssues, siteWideIssues, robotsTxtFound, sitemapXmlFound, rootUrl);
  const insights = generateInsights(pages, siteWideIssues, robotsTxtFound, sitemapXmlFound);
  const quickWins = generateQuickWins(pages, siteWideIssues);

  const avgTech = pages.length > 0 ? pages.reduce((sum, p) => sum + p.techScore, 0) / pages.length : 0;
  const avgOnPage = pages.length > 0 ? pages.reduce((sum, p) => sum + p.onPageScore, 0) / pages.length : 0;
  const avgPerf = pages.length > 0 ? pages.reduce((sum, p) => sum + p.perfScore, 0) / pages.length : 0;

  // Site-wide penalties capped to avoid tanking scores unreasonably
  const swPenaltyTech = Math.min(30, (siteWideIssues.brokenLinks.length * 5) + (!robotsTxtFound ? 5 : 0) + (!sitemapXmlFound ? 5 : 0));
  const swPenaltyOnPage = Math.min(30, (siteWideIssues.duplicateTitles.length * 5) + (siteWideIssues.duplicateMetaDescriptions.length * 3) + (siteWideIssues.duplicateContent.length * 10));

  const finalTech = Math.max(0, Math.round(avgTech - swPenaltyTech));
  const finalOnPage = Math.max(0, Math.round(avgOnPage - swPenaltyOnPage));
  const finalPerf = Math.round(avgPerf);

  const overallScore = Math.round((finalTech * 0.4) + (finalOnPage * 0.4) + (finalPerf * 0.2));

  return {
    rootUrl,
    crawledAt: new Date().toISOString(),
    totalPages: pages.length,
    overallScore,
    techScore: finalTech,
    onPageScore: finalOnPage,
    perfScore: finalPerf,
    issuesSummary,
    pages,
    siteWideIssues,
    priorityFixes,
    insights,
    quickWins,
    robotsTxtFound,
    sitemapXmlFound,
  };
}

function buildSiteWideIssues(pages: PageAuditResult[]): SiteWideIssues {
  const titleMap = new Map<string, string[]>();
  const descMap = new Map<string, string[]>();
  const contentMap = new Map<string, string[]>();

  for (const page of pages) {
    if (page.statusCode !== 200) continue;

    if (page.title) {
      const existing = titleMap.get(page.title) || [];
      existing.push(page.url);
      titleMap.set(page.title, existing);
    }
    if (page.metaDescription) {
      const existing = descMap.get(page.metaDescription) || [];
      existing.push(page.url);
      descMap.set(page.metaDescription, existing);
    }
    if (page.contentHash && page.wordCount > 50) {
      const existing = contentMap.get(page.contentHash) || [];
      existing.push(page.url);
      contentMap.set(page.contentHash, existing);
    }
  }

  const duplicateTitles = Array.from(titleMap.entries()).filter(([, urls]) => urls.length > 1).map(([title, pages]) => ({ title, pages }));
  const duplicateMetaDescriptions = Array.from(descMap.entries()).filter(([, urls]) => urls.length > 1).map(([desc, pages]) => ({ desc, pages }));
  const duplicateContent = Array.from(contentMap.entries()).filter(([, urls]) => urls.length > 1).map(([hash, pages]) => ({ hash, pages }));

  const pagesWithoutH1 = pages.filter((p) => p.h1Tags.length === 0 && p.statusCode === 200).map((p) => p.url);
  const multipleH1s = pages.filter((p) => p.h1Tags.length > 1 && p.statusCode === 200).map((p) => p.url);
  const thinContentPages = pages.filter((p) => p.wordCount > 0 && p.wordCount < 300 && p.statusCode === 200).map((p) => ({ url: p.url, wordCount: p.wordCount }));

  const brokenLinks: { fromUrl: string; brokenUrl: string; statusCode: number }[] = [];
  const brokenUrlSet = new Set(pages.filter((p) => p.statusCode >= 400).map((p) => p.url));
  
  for (const page of pages) {
    for (const link of page.internalLinks) {
      if (brokenUrlSet.has(link)) {
        brokenLinks.push({
          fromUrl: page.url,
          brokenUrl: link,
          statusCode: pages.find((p) => p.url === link)?.statusCode || 404,
        });
      }
    }
  }

  const linkedUrls = new Set(pages.flatMap((p) => p.internalLinks));
  const rootPage = pages[0];
  const orphanPages = pages.filter((p) => !linkedUrls.has(p.url) && p.url !== rootPage?.url).map((p) => p.url);

  return {
    duplicateTitles,
    duplicateMetaDescriptions,
    duplicateContent,
    pagesWithoutH1,
    multipleH1s,
    thinContentPages,
    orphanPages,
    brokenLinks,
  };
}

function groupIssues(issues: AuditIssue[]): GroupedIssue[] {
  const map = new Map<string, GroupedIssue>();
  for (const issue of issues) {
    if (!map.has(issue.type)) {
      map.set(issue.type, {
        type: issue.type,
        count: 0,
        severity: issue.severity,
        category: issue.category,
        exampleUrls: [],
        recommendation: issue.recommendation
      });
    }
    const group = map.get(issue.type)!;
    group.count++;
    if (group.exampleUrls.length < 5 && !group.exampleUrls.includes(issue.pageUrl)) {
      group.exampleUrls.push(issue.pageUrl);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

function buildPriorityFixes(
  issues: AuditIssue[],
  sw: SiteWideIssues,
  robotsTxtFound: boolean,
  sitemapXmlFound: boolean,
  rootUrl: string
): PriorityFixes {
  
  const allGrouped = groupIssues(issues);
  const critical: GroupedIssue[] = [];
  const quickWins: GroupedIssue[] = [];
  
  // Critical Issues filtering
  const criticalTypes = ['HTTP 404 Error', 'HTTP 500 Error', 'Page Set to Noindex', 'Missing HTTPS', 'Page Timeout', 'Crawl Error'];
  for (const group of allGrouped) {
    if (criticalTypes.some(t => group.type.includes(t))) {
      critical.push(group);
    }
  }
  
  if (sw.brokenLinks.length > 0) {
    critical.push({
      type: 'Broken Internal Links', count: sw.brokenLinks.length, severity: 'high', category: 'technical',
      exampleUrls: sw.brokenLinks.slice(0, 5).map(b => b.brokenUrl),
      recommendation: 'Update or remove broken links across your site.'
    });
  }

  if (sw.duplicateContent.length > 0) {
    critical.push({
      type: 'Duplicate Content Clusters', count: sw.duplicateContent.length, severity: 'high', category: 'on-page',
      exampleUrls: sw.duplicateContent.slice(0, 5).map(c => c.pages[0]),
      recommendation: 'Use canonical tags or consolidate identical pages to prevent cannibalization.'
    });
  }

  // Quick Wins filtering
  const quickWinTypes = ['Missing Title Tag', 'Missing Meta Description', 'Missing H1 Tag', 'Images Missing Alt Text', 'Empty Anchor Text'];
  for (const group of allGrouped) {
    if (quickWinTypes.includes(group.type)) {
      quickWins.push(group);
    }
  }

  if (!robotsTxtFound) {
    quickWins.push({
      type: 'Missing robots.txt', count: 1, severity: 'medium', category: 'technical',
      exampleUrls: [rootUrl],
      recommendation: 'Create a robots.txt to control crawler behavior.'
    });
  }

  if (!sitemapXmlFound) {
    quickWins.push({
      type: 'Missing sitemap.xml', count: 1, severity: 'medium', category: 'technical',
      exampleUrls: [rootUrl],
      recommendation: 'Generate an XML sitemap and submit it to Google Search Console.'
    });
  }

  return {
    critical: critical.sort((a,b) => b.count - a.count),
    quickWins: quickWins.sort((a,b) => b.count - a.count)
  };
}

function generateInsights(
  pages: PageAuditResult[],
  sw: SiteWideIssues,
  robotsTxtFound: boolean,
  sitemapXmlFound: boolean
): Insight[] {
  const insights: Insight[] = [];
  const total = pages.length;
  if (total === 0) return insights;

  // ── A. STRUCTURAL INSIGHTS ──────────────────────────────────────────────────

  const missingH1 = sw.pagesWithoutH1.length;
  if (missingH1 / total > 0.25) {
    insights.push({
      title: 'Widespread Missing H1 Tags',
      description: `${missingH1} out of ${total} pages (${Math.round((missingH1/total)*100)}%) are missing their primary H1 heading. Search engines use H1 tags as the strongest on-page signal for understanding what a page is about.`,
      whyItMatters: 'Without a clear H1, Google struggles to determine the primary topic of each page. This weakens your topical relevance and can cause your pages to rank for the wrong queries — or not rank at all.',
      affectedScope: missingH1,
      priority: 'high',
      action: 'Add a unique, descriptive H1 tag to every page that clearly communicates the page\'s main topic. Avoid generic headings like "Welcome" or "Home".',
      score: 95 + (missingH1 / total) * 10,
    });
  }

  const deepPages = pages.filter(p => p.crawlDepth > 3).length;
  if (deepPages / total > 0.15) {
    insights.push({
      title: 'Site Architecture Is Too Deep',
      description: `${deepPages} pages sit more than 3 clicks from the homepage. Google\'s crawl budget is limited — deeply buried content is crawled less frequently and may not be indexed at all.`,
      whyItMatters: 'Pages buried deep in your site hierarchy receive less PageRank (link equity) and are discovered less often by search engine crawlers. Users also struggle to find them, leading to lower engagement.',
      affectedScope: deepPages,
      priority: deepPages / total > 0.3 ? 'high' : 'medium',
      action: 'Flatten your site architecture by adding internal links from high-authority pages (like the homepage or category pages) directly to deep content. Consider adding breadcrumb navigation.',
      score: 75 + (deepPages / total) * 30,
    });
  }

  const weakLinks = pages.filter(p => p.internalLinksCount > 0 && p.internalLinksCount < 3).length;
  if (weakLinks / total > 0.25) {
    insights.push({
      title: 'Internal Linking Strategy Is Weak',
      description: `${weakLinks} pages (${Math.round((weakLinks/total)*100)}%) have fewer than 3 outbound internal links. A strong internal link network is one of the most powerful — and free — SEO tools available.`,
      whyItMatters: 'Internal links distribute PageRank across your site. Pages with few internal links are isolated from your domain\'s authority, making them harder to rank. They also create dead-ends for users browsing your site.',
      affectedScope: weakLinks,
      priority: 'medium',
      action: 'Audit pages with low internal link counts and add contextual links to related content. Aim for at least 3-5 relevant internal links per page.',
      score: 70 + (weakLinks / total) * 20,
    });
  }

  if (sw.orphanPages.length > 0) {
    insights.push({
      title: 'Orphan Pages Detected — Invisible to Search Engines',
      description: `${sw.orphanPages.length} page(s) have zero inbound internal links pointing to them. These "orphan pages" are effectively invisible to both search engine crawlers and your users.`,
      whyItMatters: 'If no other page on your site links to a page, search engines have no way to discover it through crawling. Even if it appears in your sitemap, orphan pages receive no link equity and almost never rank.',
      affectedScope: sw.orphanPages.length,
      priority: 'high',
      action: 'Link to these orphan pages from relevant content on your site, or consider removing them if they no longer serve a purpose.',
      score: 90,
    });
  }

  // ── B. CONTENT INSIGHTS ─────────────────────────────────────────────────────

  const missingMeta = pages.filter(p => p.metaDescription.length === 0).length;
  if (missingMeta / total > 0.3) {
    insights.push({
      title: 'Meta Descriptions Missing Across the Site',
      description: `${missingMeta} out of ${total} pages (${Math.round((missingMeta/total)*100)}%) are missing meta descriptions. While Google sometimes rewrites meta descriptions, having a well-crafted one gives you control over how your page appears in search results.`,
      whyItMatters: 'Meta descriptions directly influence click-through rate (CTR) from search engine results pages. Pages without them display auto-generated snippets that are often irrelevant or unappealing to users.',
      affectedScope: missingMeta,
      priority: missingMeta / total > 0.6 ? 'high' : 'medium',
      action: 'Write unique, compelling meta descriptions (120-155 characters) for each page. Include your primary keyword and a clear call to action.',
      score: 80 + (missingMeta / total) * 15,
    });
  }

  if (sw.duplicateTitles.length > 0) {
    const affectedPages = sw.duplicateTitles.reduce((sum, d) => sum + d.pages.length, 0);
    insights.push({
      title: 'Duplicate Title Tags Are Causing Keyword Cannibalization',
      description: `${sw.duplicateTitles.length} group(s) of pages share identical title tags, affecting ${affectedPages} total pages. When multiple pages target the same keyword through identical titles, they compete against each other instead of consolidating ranking power.`,
      whyItMatters: 'Keyword cannibalization splits your ranking signals across multiple pages. Instead of one strong page ranking well, you end up with several weak pages that all underperform.',
      affectedScope: affectedPages,
      priority: 'medium',
      action: 'Ensure every page has a unique title tag that targets a distinct primary keyword. Consolidate pages that cover the same topic.',
      score: 75,
    });
  }

  if (sw.duplicateContent.length > 0) {
    const affectedPages = sw.duplicateContent.reduce((sum, d) => sum + d.pages.length, 0);
    insights.push({
      title: 'Exact Duplicate Content Found Across Pages',
      description: `${sw.duplicateContent.length} cluster(s) of pages contain identical body content, affecting ${affectedPages} URLs. Search engines actively penalize sites with large amounts of duplicate content.`,
      whyItMatters: 'Google will typically pick one "canonical" version of duplicated content and suppress the others from search results entirely. This wastes your crawl budget and dilutes your site\'s overall authority.',
      affectedScope: affectedPages,
      priority: 'high',
      action: 'Use canonical tags to point duplicate pages to the preferred version. If pages genuinely serve different purposes, rewrite the content to be unique.',
      score: 92,
    });
  }

  const thinPages = sw.thinContentPages.length;
  if (thinPages / total > 0.2) {
    insights.push({
      title: 'Too Many Thin Content Pages',
      description: `${thinPages} pages (${Math.round((thinPages/total)*100)}%) contain very little text content. Google\'s Helpful Content system specifically targets sites with a high ratio of low-value pages.`,
      whyItMatters: 'Thin content pages provide little value to users and can drag down your entire site\'s quality signals. Google may reduce crawl frequency for sites with many thin pages.',
      affectedScope: thinPages,
      priority: 'medium',
      action: 'Either expand thin pages with valuable, unique content or consolidate them into stronger, comprehensive pages. Consider noindexing pages that cannot be improved.',
      score: 72 + (thinPages / total) * 15,
    });
  }

  const multiH1 = sw.multipleH1s.length;
  if (multiH1 / total > 0.2) {
    insights.push({
      title: 'Multiple H1 Tags on Many Pages',
      description: `${multiH1} pages use more than one H1 tag. While HTML5 technically allows multiple H1s, using a single H1 per page gives search engines a clearer topic signal.`,
      whyItMatters: 'Multiple H1s dilute the topical focus of a page. Search engines may struggle to determine which heading represents the primary topic, weakening your relevance for any single keyword.',
      affectedScope: multiH1,
      priority: 'low',
      action: 'Restructure pages to use a single H1 for the main topic, and use H2-H6 for subtopics and sections.',
      score: 45,
    });
  }

  // ── C. TECHNICAL INSIGHTS ───────────────────────────────────────────────────

  if (!robotsTxtFound || !sitemapXmlFound) {
    const missing = [];
    if (!robotsTxtFound) missing.push('robots.txt');
    if (!sitemapXmlFound) missing.push('sitemap.xml');
    insights.push({
      title: `Critical Technical Files Missing: ${missing.join(' & ')}`,
      description: `Your site is missing ${missing.join(' and ')}. These files are the foundation of technical SEO — they tell search engines what to crawl, what to ignore, and where all your content lives.`,
      whyItMatters: 'Without a robots.txt, search engines may waste crawl budget on irrelevant pages. Without a sitemap.xml, new and updated pages may take weeks or months to be discovered and indexed.',
      affectedScope: 'Site-wide',
      priority: 'high',
      action: `Create the missing file(s): ${!robotsTxtFound ? 'Add a robots.txt at your domain root to control crawler access.' : ''} ${!sitemapXmlFound ? 'Generate an XML sitemap listing all indexable URLs and submit it to Google Search Console.' : ''}`.trim(),
      score: 98,
    });
  }

  if (sw.brokenLinks.length > 0) {
    insights.push({
      title: 'Broken Internal Links Are Damaging User Trust',
      description: `${sw.brokenLinks.length} broken internal link(s) were found across the site. Each broken link is a dead-end that frustrates users and wastes the link equity that was flowing through that connection.`,
      whyItMatters: 'Broken links cause 404 errors which signal poor site maintenance to search engines. They also break the flow of PageRank through your site, weakening the authority of downstream pages.',
      affectedScope: sw.brokenLinks.length,
      priority: sw.brokenLinks.length > 5 ? 'high' : 'medium',
      action: 'Fix or redirect all broken internal links. Implement a regular link audit schedule to catch new breaks early.',
      score: 88 + Math.min(sw.brokenLinks.length * 2, 10),
    });
  }

  const missingCanonical = pages.filter(p => !p.canonicalUrl).length;
  if (missingCanonical / total > 0.3) {
    insights.push({
      title: 'Canonical Tags Missing on Many Pages',
      description: `${missingCanonical} pages (${Math.round((missingCanonical/total)*100)}%) lack canonical tags. Without canonicals, search engines must guess which version of a URL is the "primary" one.`,
      whyItMatters: 'Missing canonical tags increase the risk of duplicate content issues, especially if your pages are accessible via multiple URLs (with/without www, trailing slashes, query parameters, etc.).',
      affectedScope: missingCanonical,
      priority: 'medium',
      action: 'Add self-referencing canonical tags to every indexable page. For duplicate pages, point the canonical to the preferred version.',
      score: 68,
    });
  }

  // ── D. PERFORMANCE INSIGHTS ─────────────────────────────────────────────────

  const slowPages = pages.filter(p => p.loadTime > 3000).length;
  if (slowPages / total > 0.2) {
    insights.push({
      title: 'Page Speed Is a Major Bottleneck',
      description: `${slowPages} pages (${Math.round((slowPages/total)*100)}%) take longer than 3 seconds to load. Google has confirmed that page speed is a direct ranking factor, especially for mobile searches.`,
      whyItMatters: 'Slow pages have higher bounce rates — 53% of mobile users abandon sites that take over 3 seconds to load. This directly reduces conversions and sends negative engagement signals to Google.',
      affectedScope: slowPages,
      priority: slowPages / total > 0.4 ? 'high' : 'medium',
      action: 'Optimize images (use WebP format), enable compression, minimize render-blocking JavaScript, and implement lazy loading for below-the-fold content.',
      score: 82 + (slowPages / total) * 20,
    });
  }

  const avgFcp = pages.reduce((sum, p) => sum + (p.fcp || 0), 0) / total;
  if (avgFcp > 2500) {
    insights.push({
      title: 'First Contentful Paint Is Critically Slow',
      description: `The average First Contentful Paint across your site is ${(avgFcp / 1000).toFixed(1)}s. Google considers anything above 1.8s as "needs improvement" and above 3s as "poor".`,
      whyItMatters: 'FCP measures how quickly users see the first piece of meaningful content. Slow FCP creates a perception of a broken or unresponsive site, driving users to competitors before your content even loads.',
      affectedScope: 'Site-wide',
      priority: avgFcp > 4000 ? 'high' : 'medium',
      action: 'Reduce server response time, eliminate render-blocking resources, use font-display: swap for web fonts, and preload critical assets.',
      score: 78 + Math.min((avgFcp - 2500) / 100, 15),
    });
  }

  // ── E. PRIORITY RANKING ─────────────────────────────────────────────────────
  // Sort by score descending so the most impactful insights appear first
  insights.sort((a, b) => b.score - a.score);

  return insights;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// QUICK WINS ENGINE
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function calcQuickWinScore(
  pagesAffected: number,
  totalPages: number,
  severity: 'high' | 'medium' | 'low',
  ease: 'easy' | 'medium' | 'hard'
): number {
  const ratio = pagesAffected / totalPages;
  const pagesWeight = ratio > 0.7 ? 1.0 : ratio > 0.3 ? 0.7 : 0.5;
  const sevWeight = severity === 'high' ? 1.0 : severity === 'medium' ? 0.7 : 0.4;
  const easeWeight = ease === 'easy' ? 1.0 : ease === 'medium' ? 0.6 : 0.3;
  return (pagesWeight * 0.5) + (sevWeight * 0.3) + (easeWeight * 0.2);
}

function generateQuickWins(
  pages: PageAuditResult[],
  sw: SiteWideIssues
): QuickWin[] {
  const wins: QuickWin[] = [];
  const total = pages.length;
  if (total === 0) return wins;

  // 1. Missing Meta Descriptions
  const noMeta = pages.filter(p => p.metaDescription.length === 0);
  if (noMeta.length / total >= 0.1) {
    wins.push({
      title: 'Add Meta Descriptions to Your Pages',
      description: `${noMeta.length} out of ${total} pages (${Math.round((noMeta.length/total)*100)}%) are missing meta descriptions. Adding compelling meta descriptions is one of the easiest ways to improve your click-through rate from Google search results.`,
      whyItMatters: 'Pages without meta descriptions display auto-generated snippets in search results. These snippets are often irrelevant, reducing the likelihood that users click on your listing.',
      pagesAffected: noMeta.length,
      effort: 'Low',
      exampleUrls: noMeta.slice(0, 5).map(p => p.url),
      score: calcQuickWinScore(noMeta.length, total, 'medium', 'easy'),
    });
  }

  // 2. Missing or Multiple H1 Tags
  const noH1 = sw.pagesWithoutH1;
  if (noH1.length / total >= 0.1) {
    wins.push({
      title: 'Add Missing H1 Tags',
      description: `${noH1.length} pages are missing their primary H1 heading. The H1 is the strongest on-page signal for search engines to understand your page's main topic. Adding one to each page is a quick structural fix.`,
      whyItMatters: 'Without an H1, search engines lack a clear signal for what the page is about, causing it to rank for irrelevant queries or not rank at all.',
      pagesAffected: noH1.length,
      effort: 'Low',
      exampleUrls: noH1.slice(0, 5),
      score: calcQuickWinScore(noH1.length, total, 'high', 'easy'),
    });
  }

  // 3. Missing Title Tags
  const noTitle = pages.filter(p => !p.title || p.title.length === 0);
  if (noTitle.length >= 1) {
    wins.push({
      title: 'Fix Missing Title Tags',
      description: `${noTitle.length} page(s) have no title tag at all. The title tag is the single most important on-page SEO element — it's the clickable headline in search results.`,
      whyItMatters: 'Google uses the title tag as the primary label for your page in search results. Without one, your listing appears with a generic or auto-generated title that drastically reduces clicks.',
      pagesAffected: noTitle.length,
      effort: 'Low',
      exampleUrls: noTitle.slice(0, 5).map(p => p.url),
      score: calcQuickWinScore(noTitle.length, total, 'high', 'easy'),
    });
  }

  // 4. Short or Long Title Tags
  const badTitleLen = pages.filter(p => p.title && (p.titleLength < 30 || p.titleLength > 65));
  if (badTitleLen.length / total >= 0.15) {
    wins.push({
      title: 'Optimize Title Tag Lengths',
      description: `${badTitleLen.length} pages have title tags that are either too short (<30 chars) or too long (>65 chars). Google typically displays 50-60 characters — titles outside this range get truncated or underperform.`,
      whyItMatters: 'Truncated titles look unprofessional in search results and lose important keywords. Overly short titles miss opportunities to include relevant terms.',
      pagesAffected: badTitleLen.length,
      effort: 'Low',
      exampleUrls: badTitleLen.slice(0, 5).map(p => p.url),
      score: calcQuickWinScore(badTitleLen.length, total, 'low', 'easy'),
    });
  }

  // 5. Broken Internal Links
  if (sw.brokenLinks.length > 0) {
    wins.push({
      title: 'Fix Broken Internal Links',
      description: `${sw.brokenLinks.length} broken internal link(s) were found. Each broken link is a dead-end for both users and search engine crawlers, wasting valuable link equity.`,
      whyItMatters: 'Broken links create 404 errors that damage user trust and waste the PageRank that was flowing through those connections. Fixing them restores link equity flow instantly.',
      pagesAffected: sw.brokenLinks.length,
      effort: 'Low',
      exampleUrls: sw.brokenLinks.slice(0, 5).map(b => `${b.fromUrl} → ${b.brokenUrl}`),
      score: calcQuickWinScore(sw.brokenLinks.length, total, 'high', 'easy'),
    });
  }

  // 6. Empty Anchor Text
  const emptyAnchors = pages.filter(p => p.emptyAnchorLinks > 0);
  if (emptyAnchors.length / total >= 0.1) {
    wins.push({
      title: 'Add Descriptive Anchor Text to Links',
      description: `${emptyAnchors.length} pages contain links with empty or non-descriptive anchor text (e.g., "click here" or blank). Descriptive anchors help search engines understand the context of linked pages.`,
      whyItMatters: 'Anchor text is a strong ranking signal. Links with empty text pass zero topical context to the destination page, reducing its ability to rank for relevant keywords.',
      pagesAffected: emptyAnchors.length,
      effort: 'Low',
      exampleUrls: emptyAnchors.slice(0, 5).map(p => p.url),
      score: calcQuickWinScore(emptyAnchors.length, total, 'medium', 'easy'),
    });
  }

  // 7. Missing Canonical Tags
  const noCanonical = pages.filter(p => !p.canonicalUrl);
  if (noCanonical.length / total >= 0.15) {
    wins.push({
      title: 'Add Canonical Tags to Your Pages',
      description: `${noCanonical.length} pages (${Math.round((noCanonical.length/total)*100)}%) are missing canonical tags. Adding self-referencing canonicals is a simple HTML change that prevents duplicate content issues.`,
      whyItMatters: 'Without canonical tags, search engines must guess which version of a URL is the "real" one. This can cause duplicate content problems, especially with query parameters or trailing slashes.',
      pagesAffected: noCanonical.length,
      effort: 'Medium',
      exampleUrls: noCanonical.slice(0, 5).map(p => p.url),
      score: calcQuickWinScore(noCanonical.length, total, 'medium', 'medium'),
    });
  }

  // 8. Missing Open Graph Tags
  const noOG = pages.filter(p => !p.hasOpenGraph);
  if (noOG.length / total >= 0.2) {
    wins.push({
      title: 'Add Open Graph Tags for Social Sharing',
      description: `${noOG.length} pages (${Math.round((noOG.length/total)*100)}%) are missing Open Graph (OG) tags. When shared on social media, these pages display generic previews instead of rich, branded cards.`,
      whyItMatters: 'Rich social previews with proper titles, descriptions, and images significantly increase engagement and click-through rates from platforms like Facebook, LinkedIn, and Twitter.',
      pagesAffected: noOG.length,
      effort: 'Medium',
      exampleUrls: noOG.slice(0, 5).map(p => p.url),
      score: calcQuickWinScore(noOG.length, total, 'low', 'medium'),
    });
  }

  // Sort by score descending
  wins.sort((a, b) => b.score - a.score);

  return wins.slice(0, 5);
}
