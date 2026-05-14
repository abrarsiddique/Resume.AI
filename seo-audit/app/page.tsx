'use client';

import { useState, useEffect, useRef } from 'react';
import AuditForm from '@/components/AuditForm';
import AuditReport from '@/components/AuditReport';
import CrawlProgress from '@/components/CrawlProgress';
import AuthModal from '@/components/AuthModal';
import { SiteAuditResult } from '@/lib/audit';
import { CrawlProgress as CrawlProgressType } from '@/lib/crawler';
import { ShieldCheck, Zap, BarChart3, Clock, Play, Pause, Square, LogOut, User } from 'lucide-react';
import { AuditSession, saveSession, getSession, getAllSessions, deleteSession } from '@/lib/storage';
import { analyzeSite } from '@/lib/siteAnalysis';
import { supabase } from '@/lib/supabase';
import type { User as SupabaseUser } from '@supabase/supabase-js';

export default function Home() {
  const [loading, setLoading] = useState(false);
  const [report, setReport] = useState<SiteAuditResult | null>(null);
  const [isPartialReport, setIsPartialReport] = useState(false);
  const [progress, setProgress] = useState<CrawlProgressType | null>(null);
  const [error, setError] = useState<string | null>(null);
  
  const [sessions, setSessions] = useState<AuditSession[]>([]);
  const [activeSession, setActiveSession] = useState<AuditSession | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Auth state
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  useEffect(() => {
    loadSessions();
    // Check existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  const loadSessions = async () => {
    if (!user) {
      setSessions([]);
      return;
    }
    const all = await getAllSessions();
    setSessions(all.filter(s => s.userId === user.id).sort((a, b) => b.updatedAt - a.updatedAt));
  };

  useEffect(() => {
    loadSessions();
  }, [user]);

  const startOrResumeAudit = async (urlOrSessionId: string, isResume: boolean = false, maxPages: number = 50) => {
    setLoading(true);
    setReport(null);
    setError(null);
    setIsPartialReport(false);

    let session: AuditSession;

    if (isResume) {
      const existing = await getSession(urlOrSessionId);
      if (!existing) {
        setError('Session not found.');
        setLoading(false);
        return;
      }
      session = existing;
      session.status = 'running';
      session.updatedAt = Date.now();
    } else {
      session = {
        id: Date.now().toString() + '-' + Math.random().toString(36).substr(2, 9),
        url: urlOrSessionId,
        status: 'running',
        results: [],
        queue: [],
        visited: [],
        robotsTxtFound: false,
        sitemapXmlFound: false,
        userId: user?.id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
    }

    setActiveSession(session);
    if (user) {
      await saveSession(session);
      await loadSessions();
    }

    setProgress({ 
      crawled: session.results.length, 
      total: session.results.length + (session.queue.length || 1), 
      currentUrl: session.url, 
      phase: 'crawling' 
    });

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const res = await fetch('/api/audit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: session.url,
          maxPages,
          userId: user?.id,
          queue: session.queue.length > 0 ? session.queue : undefined,
          visited: session.visited.length > 0 ? session.visited : undefined,
          robotsTxtFound: session.robotsTxtFound,
          sitemapXmlFound: session.sitemapXmlFound,
        }),
        signal: controller.signal
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to start audit');
      }

      if (!res.body) throw new Error('ReadableStream not supported');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const dataStr = line.slice(6);
            try {
              const event = JSON.parse(dataStr);
              if (event.type === 'progress') {
                setProgress(event);
                
                // Save incremental progress
                if (event.pageResult && event.queue && event.visited) {
                  session.results.push(event.pageResult);
                  session.queue = event.queue;
                  session.visited = event.visited;
                  session.updatedAt = Date.now();
                  if (user) {
                    await saveSession(session);
                  }
                }
              } else if (event.type === 'result') {
                if (user) {
                  session.status = 'completed';
                  await saveSession(session);
                  await loadSessions();
                }
                setReport(event.data);
                setProgress(null);
                setActiveSession(null);
              } else if (event.type === 'error') {
                throw new Error(event.message);
              }
            } catch (e) {
              // Ignore partial parse chunks
            }
          }
        }
      }
    } catch (err: any) {
      if (err.name === 'AbortError') {
        // Expected when user pauses or stops
        console.log('Audit aborted by user.');
      } else {
        setError(err.message);
        setProgress(null);
        if (user) {
          session.status = 'failed';
          await saveSession(session);
          await loadSessions();
        }
        setActiveSession(null);
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePause = async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    if (activeSession) {
      activeSession.status = 'paused';
      if (user) {
        await saveSession(activeSession);
        await loadSessions();
      }
      setActiveSession(null);
      setLoading(false);
      setProgress(null);
    }
  };

  const handleStop = async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    if (activeSession) {
      activeSession.status = 'stopped';
      if (user) {
        await saveSession(activeSession);
        await loadSessions();
      }
      
      if (activeSession.results.length > 0) {
        const partialReport = analyzeSite(
          activeSession.url, 
          activeSession.results, 
          activeSession.robotsTxtFound, 
          activeSession.sitemapXmlFound
        );
        setIsPartialReport(true);
        setReport(partialReport);
      } else {
        setError('Audit stopped before any pages were fully crawled.');
      }
      
      setActiveSession(null);
      setLoading(false);
      setProgress(null);
    }
  };

  const handleDeleteSession = async (id: string) => {
    await deleteSession(id);
    await loadSessions();
  };

  return (
    <main className="min-h-screen bg-[#0a0a0c] text-white selection:bg-blue-500/30">
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(59,130,246,0.1),transparent_50%)] pointer-events-none" />

      <div className="max-w-6xl mx-auto px-6 py-12 relative z-10">
        <header className="flex justify-between items-center mb-20">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-600/20">
              <Zap className="text-white w-6 h-6" />
            </div>
            <span className="text-xl font-bold tracking-tight">Rank<span className="text-blue-500">Forge</span></span>
          </div>
          <div className="hidden md:flex items-center gap-3">
            {user ? (
              <>
                <div className="flex items-center gap-2 bg-white/5 px-4 py-2 rounded-full border border-white/10">
                  <User className="w-4 h-4 text-blue-400" />
                  <span className="text-sm text-gray-300 max-w-[150px] truncate">{user.email}</span>
                </div>
                <button
                  onClick={() => supabase.auth.signOut()}
                  className="p-2.5 rounded-full hover:bg-white/10 transition-all text-gray-400 hover:text-white border border-white/10"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                onClick={() => setShowAuthModal(true)}
                className="bg-white/5 hover:bg-white/10 px-5 py-2.5 rounded-full border border-white/10 transition-all text-sm font-medium text-gray-300 hover:text-white"
              >
                Sign In
              </button>
            )}
          </div>
        </header>

        {/* Hero Section */}
        {!report && !progress && !loading && (
          <div className="text-center mb-16 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <h1 className="text-5xl md:text-7xl font-extrabold mb-6 tracking-tight leading-[1.1]">
              Audit your entire site for <br />
              <span className="bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-indigo-500">
                SEO Perfection.
              </span>
            </h1>
            <p className="text-gray-400 text-lg md:text-xl max-w-2xl mx-auto mb-10 leading-relaxed">
              Crawl multiple pages to find technical errors, broken links, and missing meta tags.
              Get actionable insights and a comprehensive PDF report.
            </p>
            
            <div className="max-w-2xl mx-auto mb-16">
              <AuditForm 
                onAudit={(url, maxPages) => startOrResumeAudit(url, false, maxPages)} 
                isLoading={loading} 
                isLoggedIn={!!user}
                onShowAuth={() => setShowAuthModal(true)}
              />
            </div>

            {/* Audit History / Paused Sessions */}
            {user ? (
              sessions.length > 0 && (
                <div className="max-w-2xl mx-auto text-left mt-8">
                  <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                    <Clock className="w-5 h-5 text-gray-400" /> My Audit Reports
                  </h3>
                  <div className="space-y-3">
                    {sessions.map((s) => (
                      <div key={s.id} className="p-4 rounded-xl border border-white/10 bg-white/5 flex items-center justify-between group">
                        <div>
                          <div className="font-medium text-white flex items-center gap-2">
                            {s.url}
                            {s.status === 'paused' && <span className="text-[10px] uppercase font-bold bg-yellow-500/20 text-yellow-500 px-2 py-0.5 rounded-full">Paused</span>}
                            {s.status === 'stopped' && <span className="text-[10px] uppercase font-bold bg-gray-500/20 text-gray-400 px-2 py-0.5 rounded-full">Stopped</span>}
                            {s.status === 'completed' && <span className="text-[10px] uppercase font-bold bg-green-500/20 text-green-500 px-2 py-0.5 rounded-full">Completed</span>}
                            {s.status === 'failed' && <span className="text-[10px] uppercase font-bold bg-red-500/20 text-red-500 px-2 py-0.5 rounded-full">Failed</span>}
                          </div>
                          <div className="text-xs text-gray-400 mt-1">
                            {s.results.length} pages crawled &bull; Last updated: {new Date(s.updatedAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                          {(s.status === 'paused' || s.status === 'failed') && (
                            <button onClick={() => startOrResumeAudit(s.id, true)} className="px-3 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white rounded-lg flex items-center gap-1">
                              <Play className="w-3 h-3" /> Resume
                            </button>
                          )}
                          {(s.status === 'stopped' || s.status === 'completed') && (
                            <button onClick={() => {
                              const partialReport = analyzeSite(s.url, s.results, s.robotsTxtFound, s.sitemapXmlFound);
                              setIsPartialReport(s.status === 'stopped');
                              setReport(partialReport);
                            }} className="px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white rounded-lg flex items-center gap-1">
                              <BarChart3 className="w-3 h-3" /> View
                            </button>
                          )}
                          <button onClick={() => handleDeleteSession(s.id)} className="px-3 py-1.5 text-xs font-semibold bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-lg">
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )
            ) : (
              <div className="max-w-2xl mx-auto p-8 rounded-[2rem] bg-white/5 border border-white/10 text-center">
                <Clock className="w-10 h-10 text-gray-500 mx-auto mb-4 opacity-50" />
                <h3 className="text-xl font-bold mb-2">My Audit Reports</h3>
                <p className="text-gray-400 mb-6">
                  Sign in to unlock Full Audit and save your reports permanently to your dashboard.
                </p>
                <button 
                  onClick={() => setShowAuthModal(true)}
                  className="bg-white/10 hover:bg-white/20 px-8 py-3 rounded-2xl font-bold transition-all border border-white/10"
                >
                  Create Free Account
                </button>
              </div>
            )}
          </div>
        )}

        {/* Loading State & Progress */}
        {loading && progress && (
          <div className="py-20 flex flex-col items-center justify-center animate-in fade-in duration-500">
            <CrawlProgress progress={progress} />
            <div className="flex gap-4 mt-8">
              <button onClick={handlePause} className="px-6 py-3 bg-yellow-500/20 text-yellow-500 hover:bg-yellow-500/30 rounded-xl font-medium flex items-center gap-2 transition-colors">
                <Pause className="w-4 h-4" /> Pause Audit
              </button>
              <button onClick={handleStop} className="px-6 py-3 bg-red-500/20 text-red-500 hover:bg-red-500/30 rounded-xl font-medium flex items-center gap-2 transition-colors">
                <Square className="w-4 h-4" /> Stop & View Results
              </button>
            </div>
            <p className="text-gray-500 text-sm mt-6">
              Your progress is automatically saved to your browser. You can safely pause and resume later.
            </p>
          </div>
        )}

        {/* Error State */}
        {error && (
          <div className="max-w-xl mx-auto mt-10 p-6 rounded-2xl bg-red-500/10 border border-red-500/20 text-center">
            <p className="text-red-400 font-medium">{error}</p>
            <button 
              onClick={() => setError(null)}
              className="mt-4 text-sm text-red-400 underline underline-offset-4 hover:text-red-300"
            >
              Try again
            </button>
          </div>
        )}

        {/* Report View */}
        {report && !loading && (
          <div className="animate-in fade-in zoom-in-95 duration-500">
            <div className="flex justify-between items-end mb-8">
              <div>
                <button 
                  onClick={() => { setReport(null); loadSessions(); }}
                  className="text-gray-400 hover:text-white flex items-center gap-2 mb-4 transition-colors"
                >
                  &larr; Back to dashboard
                </button>
                <div className="flex items-center gap-4">
                  <h2 className="text-3xl font-bold">Site Audit Report</h2>
                  {isPartialReport && (
                    <span className="bg-yellow-500/20 text-yellow-500 border border-yellow-500/30 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">
                      Partial Report
                    </span>
                  )}
                </div>
                <p className="text-gray-400 mt-2 truncate max-w-md">{report.rootUrl}</p>
                {isPartialReport && (
                  <p className="text-yellow-500/80 text-sm mt-1">
                    Based on {report.pages.length} pages crawled before stopping.
                  </p>
                )}
              </div>
            </div>
            <AuditReport report={report} isPartial={isPartialReport} />
          </div>
        )}
      </div>

      <footer className="border-t border-white/5 py-12 mt-20 text-center text-sm text-gray-500">
        <p>&copy; 2026 SEO Tools by RankForge.</p>
      </footer>

      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onAuth={() => {}}
      />
    </main>
  );
}
