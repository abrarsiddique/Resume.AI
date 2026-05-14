import { NextRequest } from 'next/server';
import { crawlSite } from '@/lib/crawler';
import { normalizeUrl } from '@/lib/audit';
import { analyzeSite } from '@/lib/siteAnalysis';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  let body;
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const searchParams = new URL(request.url).searchParams;
  const rawUrl = body.url || searchParams.get('url');
  
  // Backend validation: Guest users are capped at 50 pages.
  const isGuest = !body.userId;
  let maxPages = body.maxPages || parseInt(searchParams.get('maxPages') || '50', 10);
  
  if (isGuest && maxPages > 50) {
    maxPages = 50;
  }
  
  // Hard cap at 1000 for everyone
  maxPages = Math.min(1000, maxPages);

  if (!rawUrl) {
    return new Response(JSON.stringify({ error: 'URL parameter is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  let normalizedUrl: string;
  try {
    normalizedUrl = normalizeUrl(rawUrl);
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid URL provided' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { queue, visited, robotsTxtFound, sitemapXmlFound } = body;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch { /* stream closed */ }
      };

      try {
        const crawlResult = await crawlSite(
          normalizedUrl,
          maxPages,
          (progress) => {
            send({ type: 'progress', ...progress });
          },
          queue,
          visited,
          robotsTxtFound,
          sitemapXmlFound,
          request.signal // Pass the Next.js abort signal down to stop Playwright if client disconnects
        );

        if (!request.signal.aborted) {
          const siteResult = analyzeSite(normalizedUrl, crawlResult.pages, crawlResult.robotsTxtFound, crawlResult.sitemapXmlFound);
          send({ type: 'result', data: siteResult });
        }
      } catch (err: unknown) {
        if (!request.signal.aborted) {
          const msg = err instanceof Error ? err.message : 'Internal server error';
          send({ type: 'error', message: msg });
        }
      } finally {
        try {
          controller.close();
        } catch { /* might already be closed */ }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
      Connection: 'keep-alive',
    },
  });
}
