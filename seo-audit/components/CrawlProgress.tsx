'use client';

import { CrawlProgress as CrawlProgressType } from '@/lib/crawler';
import { Loader2 } from 'lucide-react';

interface CrawlProgressProps {
  progress: CrawlProgressType;
}

export default function CrawlProgress({ progress }: CrawlProgressProps) {
  const percentage = progress.total > 0 
    ? Math.round((progress.crawled / progress.total) * 100) 
    : 0;

  return (
    <div className="w-full max-w-2xl mx-auto p-6 rounded-2xl bg-white/[0.03] border border-white/10 animate-in fade-in zoom-in-95 duration-500">
      <div className="flex justify-between items-end mb-4">
        <div>
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
            {progress.phase === 'crawling' ? `Analyzing page ${progress.crawled} of ${progress.total}` : 'Finalizing Analysis...'}
          </h3>
          <p className="text-sm text-gray-400 mt-1 truncate max-w-sm" title={progress.currentUrl}>
            {progress.currentUrl || 'Compiling site-wide reports...'}
          </p>
        </div>
        <div className="text-right">
          <span className="text-2xl font-bold text-blue-400">{percentage}%</span>
          <p className="text-xs text-gray-500 uppercase tracking-wider font-bold">
            Deep Scan Active
          </p>
        </div>
      </div>

      <div className="relative h-3 w-full bg-gray-800 rounded-full overflow-hidden">
        <div 
          className="absolute top-0 left-0 h-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-300 ease-out"
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
