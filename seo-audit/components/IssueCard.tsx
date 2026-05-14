'use client';

import { AuditIssue } from '@/lib/audit';
import { AlertCircle, AlertTriangle, Info, ChevronRight, HelpCircle } from 'lucide-react';
import { useState } from 'react';

export default function IssueCard({ issue }: { issue: AuditIssue }) {
  const [expanded, setExpanded] = useState(false);

  const getSeverityStyles = () => {
    switch (issue.severity) {
      case 'high': return { icon: AlertCircle, color: 'text-red-500', bg: 'bg-red-500/10', border: 'border-red-500/20' };
      case 'medium': return { icon: AlertTriangle, color: 'text-yellow-500', bg: 'bg-yellow-500/10', border: 'border-yellow-500/20' };
      case 'low': return { icon: Info, color: 'text-blue-500', bg: 'bg-blue-500/10', border: 'border-blue-500/20' };
    }
  };

  const styles = getSeverityStyles();

  return (
    <div 
      className={`group rounded-3xl border ${styles.border} ${styles.bg} transition-all duration-300 overflow-hidden ${expanded ? 'ring-1 ring-white/10' : ''}`}
    >
      <button 
        onClick={() => setExpanded(!expanded)}
        className="w-full p-6 flex items-center gap-4 text-left"
      >
        <div className={`p-3 rounded-2xl ${styles.bg} border ${styles.border} group-hover:scale-110 transition-transform`}>
          <styles.icon className={`${styles.color} w-5 h-5`} />
        </div>
        <div className="flex-1">
          <h4 className="font-bold text-lg">{issue.type}</h4>
          <p className="text-gray-400 text-sm line-clamp-1 group-hover:text-gray-300 transition-colors">
            {issue.explanation}
          </p>
        </div>
        <ChevronRight className={`w-5 h-5 text-gray-600 transition-transform duration-300 ${expanded ? 'rotate-90' : ''}`} />
      </button>

      {expanded && (
        <div className="px-6 pb-6 pt-2 space-y-6 animate-in slide-in-from-top-2 duration-300">
          <div className="p-5 rounded-2xl bg-black/40 border border-white/5">
            <div className="flex items-center gap-2 mb-3 text-sm font-bold text-gray-400 uppercase tracking-wider">
              <HelpCircle className="w-4 h-4" />
              Why it matters
            </div>
            <p className="text-gray-300 text-sm leading-relaxed">
              {issue.explanation}
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-blue-600/10 border border-blue-500/20">
            <div className="flex items-center gap-2 mb-3 text-sm font-bold text-blue-400 uppercase tracking-wider">
              <ChevronRight className="w-4 h-4" />
              How to fix
            </div>
            <p className="text-blue-100 text-sm leading-relaxed font-medium">
              {issue.recommendation}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
