'use client';

import { SiteAuditResult } from '@/lib/audit';
import ScoreRing from './ScoreRing';
import IssueCard from './IssueCard';
import { Download, AlertCircle, AlertTriangle, Info, CheckCircle2, FileText, Database, Zap, ArrowRight, ShieldCheck, HeartPulse, Rocket, ExternalLink } from 'lucide-react';
import { useState } from 'react';

export default function AuditReport({ report, isPartial = false }: { report: SiteAuditResult, isPartial?: boolean }) {
  const [exporting, setExporting] = useState(false);
  const [expandedPage, setExpandedPage] = useState<string | null>(null);
  const [showAllInsights, setShowAllInsights] = useState(false);
  const [expandedInsight, setExpandedInsight] = useState<number | null>(null);
  const [expandedQuickWin, setExpandedQuickWin] = useState<number | null>(null);

  const exportToPdf = async () => {
    setExporting(true);
    try {
      const res = await fetch('/api/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(report),
      });

      if (!res.ok) throw new Error('Failed to generate PDF');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SEO-Report-${new URL(report.rootUrl).hostname}.pdf`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }, 1000);
    } catch (err) {
      console.error('PDF Export failed:', err);
      alert('Failed to export PDF.');
    } finally {
      setExporting(false);
    }
  };

  const { siteWideIssues, issuesSummary, pages, priorityFixes } = report;

  return (
    <div className="space-y-12">
      {/* Header Actions */}
      <div className="flex flex-col md:flex-row justify-between items-center bg-white/[0.02] border border-white/5 p-6 rounded-3xl gap-4">
        <div className="text-sm text-gray-400 flex flex-col md:flex-row gap-4 items-center">
          <span>Crawled <strong className="text-white text-lg">{report.totalPages}</strong> pages</span>
          <span className="hidden md:inline text-gray-600">•</span>
          <span><strong className="text-white">{new Date(report.crawledAt).toLocaleDateString()}</strong></span>
        </div>
        <button
          onClick={exportToPdf}
          disabled={exporting}
          className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50 text-white px-8 py-4 rounded-full text-sm font-bold transition-all shadow-xl shadow-blue-500/20 active:scale-95"
        >
          {exporting ? (
            <span className="flex items-center gap-2">
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Generating PDF...
            </span>
          ) : (
            <>
              <Download className="w-5 h-5" />
              Download Professional Report
            </>
          )}
        </button>
      </div>

      {/* Dashboard Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="p-8 rounded-[2.5rem] bg-gradient-to-br from-white/[0.05] to-white/[0.01] border border-white/10 flex flex-col items-center justify-center relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/10 rounded-full blur-3xl" />
          <ScoreRing score={report.overallScore} />
          <h3 className="text-2xl font-bold mt-6 mb-2 text-center">Overall Health</h3>
          <p className="text-gray-400 text-sm text-center max-w-[200px]">Aggregate score across all audited URLs.</p>
        </div>

        <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-[2rem] bg-white/[0.02] border border-white/5 flex flex-col justify-between">
            <div className="flex items-center gap-3 mb-6">
              <ShieldCheck className="w-6 h-6 text-blue-400" />
              <h4 className="font-bold text-gray-300">Technical</h4>
            </div>
            <div>
              <span className="text-5xl font-black text-white">{report.techScore}</span>
              <span className="text-gray-500 font-bold">/100</span>
            </div>
          </div>
          <div className="p-6 rounded-[2rem] bg-white/[0.02] border border-white/5 flex flex-col justify-between">
            <div className="flex items-center gap-3 mb-6">
              <FileText className="w-6 h-6 text-emerald-400" />
              <h4 className="font-bold text-gray-300">On-Page</h4>
            </div>
            <div>
              <span className="text-5xl font-black text-white">{report.onPageScore}</span>
              <span className="text-gray-500 font-bold">/100</span>
            </div>
          </div>
          <div className="p-6 rounded-[2rem] bg-white/[0.02] border border-white/5 flex flex-col justify-between">
            <div className="flex items-center gap-3 mb-6">
              <Zap className="w-6 h-6 text-yellow-400" />
              <h4 className="font-bold text-gray-300">Performance</h4>
            </div>
            <div>
              <span className="text-5xl font-black text-white">{report.perfScore}</span>
              <span className="text-gray-500 font-bold">/100</span>
            </div>
          </div>

          <div className="md:col-span-3 grid grid-cols-3 gap-4">
             <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-center">
                <span className="block text-2xl font-black text-red-500">{issuesSummary.high}</span>
                <span className="text-[10px] uppercase font-bold text-red-400 tracking-wider">High Issues</span>
             </div>
             <div className="p-4 rounded-2xl bg-yellow-500/10 border border-yellow-500/20 text-center">
                <span className="block text-2xl font-black text-yellow-500">{issuesSummary.medium}</span>
                <span className="text-[10px] uppercase font-bold text-yellow-400 tracking-wider">Med Issues</span>
             </div>
             <div className="p-4 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-center">
                <span className="block text-2xl font-black text-blue-500">{issuesSummary.low}</span>
                <span className="text-[10px] uppercase font-bold text-blue-400 tracking-wider">Low Issues</span>
             </div>
          </div>
        </div>
      </div>

      {/* Key SEO Insights */}
      {report.insights.length > 0 && (
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-2xl font-bold flex items-center gap-3">
              <Zap className="w-6 h-6 text-yellow-400" />
              Key SEO Insights
            </h3>
            {report.insights.length > 3 && (
              <button
                onClick={() => setShowAllInsights(!showAllInsights)}
                className="text-sm text-blue-400 hover:text-blue-300 font-medium transition-colors"
              >
                {showAllInsights ? 'Show Top 3' : `View All ${report.insights.length} Insights`}
              </button>
            )}
          </div>

          <div className="space-y-4">
            {(showAllInsights ? report.insights : report.insights.slice(0, 3)).map((insight, idx) => {
              const priorityConfig = {
                high: { border: 'border-red-500/40', bg: 'bg-red-500/10', badge: 'bg-red-500/20 text-red-400', glow: 'shadow-red-500/5' },
                medium: { border: 'border-yellow-500/40', bg: 'bg-yellow-500/10', badge: 'bg-yellow-500/20 text-yellow-400', glow: 'shadow-yellow-500/5' },
                low: { border: 'border-blue-500/40', bg: 'bg-blue-500/10', badge: 'bg-blue-500/20 text-blue-400', glow: 'shadow-blue-500/5' },
              }[insight.priority];

              const isExpanded = expandedInsight === idx;

              return (
                <div
                  key={idx}
                  className={`rounded-2xl border ${priorityConfig.border} ${priorityConfig.bg} shadow-lg ${priorityConfig.glow} overflow-hidden transition-all duration-300`}
                >
                  <button
                    onClick={() => setExpandedInsight(isExpanded ? null : idx)}
                    className="w-full text-left p-5 flex items-start gap-4"
                  >
                    <div className="flex-shrink-0 mt-0.5">
                      <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-xs font-black ${priorityConfig.badge}`}>
                        #{idx + 1}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-1 flex-wrap">
                        <h4 className="font-bold text-white text-base">{insight.title}</h4>
                        <span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full ${priorityConfig.badge}`}>
                          {insight.priority} priority
                        </span>
                        <span className="text-xs text-gray-500">
                          {typeof insight.affectedScope === 'number' ? `${insight.affectedScope} pages` : insight.affectedScope}
                        </span>
                      </div>
                      <p className="text-sm text-gray-300/90 leading-relaxed line-clamp-2">{insight.description}</p>
                    </div>
                    <ArrowRight className={`w-5 h-5 text-gray-500 flex-shrink-0 mt-1 transition-transform duration-300 ${isExpanded ? 'rotate-90' : ''}`} />
                  </button>

                  {isExpanded && (
                    <div className="px-5 pb-5 pt-0 border-t border-white/5 space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                        <div className="p-4 rounded-xl bg-black/20 border border-white/5">
                          <h5 className="text-xs uppercase font-bold text-gray-400 tracking-wider mb-2 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5" /> Why This Matters
                          </h5>
                          <p className="text-sm text-gray-300 leading-relaxed">{insight.whyItMatters}</p>
                        </div>
                        <div className="p-4 rounded-xl bg-black/20 border border-white/5">
                          <h5 className="text-xs uppercase font-bold text-gray-400 tracking-wider mb-2 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Recommended Action
                          </h5>
                          <p className="text-sm text-gray-300 leading-relaxed">{insight.action}</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Quick Wins */}
      {report.quickWins && report.quickWins.length > 0 && (
        <section className="space-y-6">
          <h3 className="text-2xl font-bold flex items-center gap-3">
            <Rocket className="w-6 h-6 text-emerald-400" />
            Quick Wins
            <span className="text-sm font-normal text-gray-500">High-impact, low-effort fixes</span>
          </h3>

          <div className="space-y-3">
            {report.quickWins.map((win, idx) => {
              const isExpanded = expandedQuickWin === idx;
              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 overflow-hidden transition-all duration-300"
                >
                  <button
                    onClick={() => setExpandedQuickWin(isExpanded ? null : idx)}
                    className="w-full text-left p-5 flex items-start gap-4"
                  >
                    <div className="flex-shrink-0 mt-0.5">
                      <span className="inline-flex items-center justify-center w-8 h-8 rounded-full text-xs font-black bg-emerald-500/20 text-emerald-400">
                        #{idx + 1}
                      </span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 mb-1 flex-wrap">
                        <h4 className="font-bold text-white text-base">{win.title}</h4>
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">
                          {win.effort} effort
                        </span>
                        <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400">
                          High Impact
                        </span>
                        <span className="text-xs text-gray-500">{win.pagesAffected} pages</span>
                      </div>
                      <p className="text-sm text-gray-300/90 leading-relaxed line-clamp-2">{win.description}</p>
                    </div>
                    <ArrowRight className={`w-5 h-5 text-gray-500 flex-shrink-0 mt-1 transition-transform duration-300 ${isExpanded ? 'rotate-90' : ''}`} />
                  </button>

                  {isExpanded && (
                    <div className="px-5 pb-5 pt-0 border-t border-white/5 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                        <div className="p-4 rounded-xl bg-black/20 border border-white/5">
                          <h5 className="text-xs uppercase font-bold text-gray-400 tracking-wider mb-2 flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5" /> Why This Matters
                          </h5>
                          <p className="text-sm text-gray-300 leading-relaxed">{win.whyItMatters}</p>
                        </div>
                        <div className="p-4 rounded-xl bg-black/20 border border-white/5">
                          <h5 className="text-xs uppercase font-bold text-gray-400 tracking-wider mb-2 flex items-center gap-1.5">
                            <ExternalLink className="w-3.5 h-3.5" /> Example Pages
                          </h5>
                          <ul className="space-y-1">
                            {win.exampleUrls.map((url, i) => (
                              <li key={i} className="text-xs text-blue-400 truncate">{url}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Priority Action Plan */}
      <section className="space-y-6">
        <h3 className="text-2xl font-bold flex items-center gap-3">
          <HeartPulse className="w-6 h-6 text-red-400" />
          Action Plan
        </h3>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-4">
             <h4 className="font-bold text-red-400 flex items-center gap-2">
               <AlertCircle className="w-5 h-5" />
               Critical Fixes ({priorityFixes.critical.length})
             </h4>
             <div className="space-y-3">
               {priorityFixes.critical.length > 0 ? priorityFixes.critical.map((group, idx) => (
                 <div key={idx} className="p-4 bg-red-500/5 border border-red-500/10 rounded-2xl">
                   <div className="flex justify-between items-start mb-2">
                     <h5 className="font-bold text-sm text-gray-200">{group.type}</h5>
                     <span className="text-xs bg-red-500/20 text-red-400 px-2 py-1 rounded-full">{group.count} pages</span>
                   </div>
                   <p className="text-xs text-red-300/80 mb-3">{group.recommendation}</p>
                   {group.exampleUrls.length > 0 && (
                     <div className="bg-black/30 p-2 rounded-xl">
                       <p className="text-[10px] uppercase text-gray-500 font-bold mb-1">Examples:</p>
                       <ul className="text-[10px] text-gray-400 space-y-1 list-disc list-inside truncate">
                         {group.exampleUrls.slice(0, 3).map((u, i) => <li key={i} className="truncate">{u}</li>)}
                         {group.count > 3 && <li className="list-none italic pl-4">+{group.count - 3} more...</li>}
                       </ul>
                     </div>
                   )}
                 </div>
               )) : (
                 <div className="p-4 bg-green-500/5 border border-green-500/10 rounded-2xl text-green-400 text-sm">
                   No critical issues found!
                 </div>
               )}
             </div>
          </div>

          <div className="space-y-4">
             <h4 className="font-bold text-emerald-400 flex items-center gap-2">
               <CheckCircle2 className="w-5 h-5" />
               Quick Wins ({priorityFixes.quickWins.length})
             </h4>
             <div className="space-y-3">
               {priorityFixes.quickWins.length > 0 ? priorityFixes.quickWins.map((group, idx) => (
                 <div key={idx} className="p-4 bg-emerald-500/5 border border-emerald-500/10 rounded-2xl">
                   <div className="flex justify-between items-start mb-2">
                     <h5 className="font-bold text-sm text-gray-200">{group.type}</h5>
                     <span className="text-xs bg-emerald-500/20 text-emerald-400 px-2 py-1 rounded-full">{group.count} pages</span>
                   </div>
                   <p className="text-xs text-emerald-300/80 mb-3">{group.recommendation}</p>
                   {group.exampleUrls.length > 0 && (
                     <div className="bg-black/30 p-2 rounded-xl">
                       <p className="text-[10px] uppercase text-gray-500 font-bold mb-1">Examples:</p>
                       <ul className="text-[10px] text-gray-400 space-y-1 list-disc list-inside truncate">
                         {group.exampleUrls.slice(0, 3).map((u, i) => <li key={i} className="truncate">{u}</li>)}
                         {group.count > 3 && <li className="list-none italic pl-4">+{group.count - 3} more...</li>}
                       </ul>
                     </div>
                   )}
                 </div>
               )) : (
                 <div className="p-4 bg-gray-800/50 border border-white/5 rounded-2xl text-gray-400 text-sm">
                   No low-hanging fruit remaining.
                 </div>
               )}
             </div>
          </div>
        </div>
      </section>

      {/* Site-Wide Issues */}
      <section className="space-y-6">
        <h3 className="text-2xl font-bold flex items-center gap-3">
          <Database className="w-6 h-6 text-indigo-400" />
          Site-Wide Architecture
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-6 rounded-3xl bg-white/[0.02] border border-white/5">
            <span className="text-4xl font-black text-white block mb-2">{siteWideIssues.duplicateContent.length}</span>
            <span className="text-sm text-gray-400 font-bold">Duplicate Content Clusters</span>
          </div>
          <div className="p-6 rounded-3xl bg-white/[0.02] border border-white/5">
            <span className="text-4xl font-black text-white block mb-2">{siteWideIssues.duplicateTitles.length}</span>
            <span className="text-sm text-gray-400 font-bold">Duplicate Titles</span>
          </div>
          <div className="p-6 rounded-3xl bg-white/[0.02] border border-white/5">
            <span className="text-4xl font-black text-red-400 block mb-2">{siteWideIssues.brokenLinks.length}</span>
            <span className="text-sm text-red-400/80 font-bold">Broken Links</span>
          </div>
          <div className="p-6 rounded-3xl bg-white/[0.02] border border-white/5">
            <span className="text-4xl font-black text-yellow-400 block mb-2">{siteWideIssues.orphanPages.length}</span>
            <span className="text-sm text-yellow-400/80 font-bold">Orphan Pages</span>
          </div>
        </div>
      </section>

      {/* Pages Breakdown Table */}
      <section className="space-y-6">
        <h3 className="text-2xl font-bold flex items-center gap-3">
          <FileText className="w-6 h-6 text-emerald-400" />
          Pages Breakdown
        </h3>
        <div className="space-y-4">
          {pages.map((page) => (
            <div key={page.url} className="rounded-3xl border border-white/10 bg-white/[0.02] overflow-hidden transition-all">
              <div 
                className="p-6 flex flex-col md:flex-row items-center gap-6 cursor-pointer hover:bg-white/[0.04]"
                onClick={() => setExpandedPage(expandedPage === page.url ? null : page.url)}
              >
                {/* Score badge */}
                <div className={`w-14 h-14 rounded-2xl flex items-center justify-center font-black text-xl flex-shrink-0
                  ${page.seoScore >= 80 ? 'bg-green-500/20 text-green-400 border border-green-500/30' : 
                    page.seoScore >= 50 ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30' : 
                    'bg-red-500/20 text-red-400 border border-red-500/30'}
                `}>
                  {page.seoScore}
                </div>
                
                <div className="flex-1 truncate w-full text-center md:text-left">
                  <h4 className="font-bold text-lg truncate text-gray-200">{new URL(page.url).pathname || '/'}</h4>
                  <p className="text-xs text-gray-500 truncate">{page.url}</p>
                </div>

                <div className="flex flex-wrap justify-center gap-3 text-xs font-medium uppercase tracking-wider text-gray-400">
                  <div className="flex flex-col items-center bg-black/40 border border-white/5 w-16 py-2 rounded-xl">
                    <span className="text-white mb-1 font-bold text-sm">{page.issues.filter(i => i.severity === 'high').length}</span>
                    <span className="text-red-400 text-[10px]">High</span>
                  </div>
                  <div className="flex flex-col items-center bg-black/40 border border-white/5 w-16 py-2 rounded-xl">
                    <span className="text-white mb-1 font-bold text-sm">{page.issues.filter(i => i.severity === 'medium').length}</span>
                    <span className="text-yellow-400 text-[10px]">Med</span>
                  </div>
                  <div className="flex flex-col items-center bg-black/40 border border-white/5 w-16 py-2 rounded-xl">
                    <span className="text-white mb-1 font-bold text-sm">{(page.fcp / 1000).toFixed(1)}s</span>
                    <span className="text-blue-400 text-[10px]">FCP</span>
                  </div>
                </div>
              </div>

              {/* Expanded Details */}
              {expandedPage === page.url && (
                <div className="px-6 pb-6 pt-2 border-t border-white/5 bg-black/20">
                  <div className="mb-8 grid grid-cols-2 md:grid-cols-5 gap-4 mt-6">
                    <div className="p-4 bg-white/5 rounded-2xl border border-white/5">
                      <span className="block text-[10px] text-gray-500 uppercase font-bold mb-1">Words</span>
                      <span className="text-lg font-bold text-white">{page.wordCount}</span>
                    </div>
                    <div className="p-4 bg-white/5 rounded-2xl border border-white/5">
                      <span className="block text-[10px] text-gray-500 uppercase font-bold mb-1">Status</span>
                      <span className={`text-lg font-bold ${page.statusCode >= 400 ? 'text-red-400' : 'text-green-400'}`}>{page.statusCode}</span>
                    </div>
                    <div className="p-4 bg-white/5 rounded-2xl border border-white/5">
                      <span className="block text-[10px] text-gray-500 uppercase font-bold mb-1">Depth</span>
                      <span className="text-lg font-bold text-indigo-400">{page.crawlDepth}</span>
                    </div>
                    <div className="p-4 bg-white/5 rounded-2xl border border-white/5">
                      <span className="block text-[10px] text-gray-500 uppercase font-bold mb-1">In Links</span>
                      <span className="text-lg font-bold text-blue-400">{page.internalLinksCount}</span>
                    </div>
                    <div className="p-4 bg-white/5 rounded-2xl border border-white/5">
                      <span className="block text-[10px] text-gray-500 uppercase font-bold mb-1">Out Links</span>
                      <span className="text-lg font-bold text-purple-400">{page.externalLinksCount}</span>
                    </div>
                  </div>

                  <h5 className="font-bold text-lg mb-4 flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-yellow-500" />
                    Issues on this Page ({page.issues.length})
                  </h5>
                  {page.issues.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {page.issues.map((issue, idx) => (
                        <IssueCard key={idx} issue={issue} />
                      ))}
                    </div>
                  ) : (
                    <div className="p-6 bg-green-500/10 border border-green-500/20 rounded-3xl text-green-400 flex items-center justify-center gap-3 font-bold">
                      <CheckCircle2 className="w-6 h-6" />
                      Perfectly optimized page!
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
