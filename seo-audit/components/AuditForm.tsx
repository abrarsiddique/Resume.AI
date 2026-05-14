'use client';

import { useState } from 'react';
import { Search, Globe, Loader2, ChevronDown, Info, Lock } from 'lucide-react';

const AUDIT_DEPTHS = [
  { label: 'Quick Scan', pages: 10, desc: '~1 min', locked: false },
  { label: 'Basic Audit', pages: 25, desc: '~2 min', locked: false },
  { label: 'Standard Audit', pages: 50, desc: '~5 min', locked: false },
  { label: 'Deep Audit', pages: 200, desc: '~15 min', locked: true },
  { label: 'Full Audit', pages: 500, desc: '~40 min', locked: true },
  { label: 'Enterprise Audit', pages: 1000, desc: '~1+ hr', locked: true },
];

interface AuditFormProps {
  onAudit: (url: string, maxPages: number) => void;
  isLoading: boolean;
  isLoggedIn: boolean;
  onShowAuth: () => void;
}

export default function AuditForm({ onAudit, isLoading, isLoggedIn, onShowAuth }: AuditFormProps) {
  const [url, setUrl] = useState('');
  const [maxPages, setMaxPages] = useState(50);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (url.trim()) {
      const depth = AUDIT_DEPTHS.find(d => d.pages === maxPages);
      if (depth?.locked && !isLoggedIn) {
        onShowAuth();
        return;
      }
      onAudit(url.trim(), maxPages);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="relative group">
      <div className="absolute inset-0 bg-blue-600/20 blur-3xl rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
      
      <div className="relative flex p-2 bg-white/5 backdrop-blur-xl border border-white/10 rounded-[2rem] shadow-2xl transition-all duration-300 focus-within:border-blue-500/50 focus-within:ring-4 focus-within:ring-blue-500/10">
        <div className="flex-shrink-0 flex items-center pl-4 pr-2 text-gray-400">
          <Globe className="w-5 h-5" />
        </div>
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Enter your website URL (e.g. example.com)"
          className="w-full bg-transparent border-none outline-none text-white px-2 py-4 text-lg placeholder:text-gray-500"
          required
          disabled={isLoading}
        />
        <button
          type="submit"
          disabled={isLoading || !url}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:hover:bg-blue-600 text-white font-bold px-8 py-4 rounded-3xl transition-all shadow-lg shadow-blue-600/20 active:scale-95"
        >
          {isLoading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Search className="w-5 h-5" />
          )}
          <span>{isLoading ? 'Analyzing...' : 'Audit Site'}</span>
        </button>
      </div>

      {/* Audit Depth Selector */}
      <div className="flex flex-col items-center gap-3 mt-5">
        <div className="relative">
          <select
            value={maxPages}
            onChange={(e) => setMaxPages(Number(e.target.value))}
            disabled={isLoading}
            className="appearance-none bg-white/5 border border-white/10 text-white text-sm font-medium px-4 py-2.5 pr-10 rounded-xl cursor-pointer hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50"
          >
            {AUDIT_DEPTHS.map((depth) => {
              const isLocked = depth.locked && !isLoggedIn;
              return (
                <option key={depth.pages} value={depth.pages} className="bg-[#141419] text-white">
                  {isLocked ? '🔒 ' : ''}{depth.label} — {depth.pages} pages ({depth.desc})
                </option>
              );
            })}
          </select>
          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
        </div>

        {!isLoggedIn && (
          <button 
            type="button"
            onClick={onShowAuth}
            className="text-[11px] text-blue-400 hover:text-blue-300 font-bold uppercase tracking-wider transition-colors"
          >
            Sign in to unlock Full Audit and save your reports
          </button>
        )}
      </div>

      {maxPages > 50 && isLoggedIn && (
        <div className="flex items-center justify-center gap-1.5 mt-3 text-yellow-500/80 text-xs font-medium">
          <Info className="w-3.5 h-3.5" />
          <span>Larger audits may take longer. You can pause anytime.</span>
        </div>
      )}
      
      <div className="flex justify-center gap-6 mt-4 text-[11px] text-gray-500 font-bold uppercase tracking-[0.2em]">
        <span>Unlimited Checks</span>
        <span className="w-1 h-1 bg-gray-600 rounded-full mt-1" />
        <span>No Credit Card Required</span>
        <span className="w-1 h-1 bg-gray-600 rounded-full mt-1" />
        <span>Actionable Insights</span>
      </div>
    </form>
  );
}
