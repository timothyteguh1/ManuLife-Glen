import AgentNavbar from '@/components/agent/agent-navbar';
import { ReactNode } from 'react';

export default function AgentLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50/50 dark:bg-background flex flex-col">
      {/* Header Sticky Glassmorphism */}
      <AgentNavbar />
      
      {/* Konten Utama akan dirender di sini */}
      <main className="flex-1 w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
        {children}
      </main>
    </div>
  );
}