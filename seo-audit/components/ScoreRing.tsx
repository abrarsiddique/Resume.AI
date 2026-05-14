'use client';

import { useEffect, useState } from 'react';

export default function ScoreRing({ score }: { score: number }) {
  const [offset, setOffset] = useState(251.2); // Full circle
  const percentage = Math.max(0, Math.min(100, score));
  const radius = 40;
  const circumference = 2 * Math.PI * radius;

  useEffect(() => {
    const progress = ((100 - percentage) / 100) * circumference;
    setOffset(progress);
  }, [percentage, circumference]);

  const getColor = () => {
    if (percentage >= 80) return 'stroke-green-500';
    if (percentage >= 50) return 'stroke-yellow-500';
    return 'stroke-red-500';
  };

  const getBgColor = () => {
    if (percentage >= 80) return 'text-green-500/20';
    if (percentage >= 50) return 'text-yellow-500/20';
    return 'text-red-500/20';
  };

  return (
    <div className="relative flex items-center justify-center">
      <svg className="w-48 h-48 transform -rotate-90">
        {/* Background Circle */}
        <circle
          cx="96"
          cy="96"
          r={radius}
          stroke="currentColor"
          strokeWidth="10"
          fill="transparent"
          className={getBgColor()}
        />
        {/* Progress Circle */}
        <circle
          cx="96"
          cy="96"
          r={radius}
          stroke="currentColor"
          strokeWidth="10"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          fill="transparent"
          className={`${getColor()} transition-all duration-1000 ease-out`}
        />
      </svg>
      <div className="absolute flex flex-col items-center justify-center">
        <span className="text-5xl font-black">{percentage}</span>
        <span className="text-xs font-bold text-gray-500 uppercase tracking-widest mt-1">SEO Score</span>
      </div>
      
      {/* Glow Effect */}
      <div className={`absolute inset-0 blur-3xl opacity-20 ${getColor().replace('stroke-', 'bg-')} animate-pulse`} />
    </div>
  );
}
