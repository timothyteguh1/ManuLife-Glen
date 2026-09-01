'use client';

import { type HTMLAttributes, useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';

interface BannerProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'rainbow' | 'normal';
  changeLayout?: boolean;
  message?: string;
  height?: string;
}

export function Banner({
  id,
  variant = 'normal',
  changeLayout = true,
  message,
  height = '3rem',
  ...props
}: BannerProps) {
  const [open, setOpen] = useState(true);
  const globalKey = id ? `banner-${id}` : undefined;

  useEffect(() => {
    // Hanya periksa localStorage di sisi klien (browser)
    if (globalKey && typeof window !== 'undefined') {
      const isClosed = localStorage.getItem(globalKey) === 'true';
      setOpen(!isClosed);
    }
  }, [globalKey]);

  const onClick = useCallback(() => {
    setOpen(false);
    if (globalKey && typeof window !== 'undefined') {
      localStorage.setItem(globalKey, 'true');
    }
  }, [globalKey]);

  if (!open) return null; // Jika tertutup, jangan render apa-apa

  return (
    <div
      id={id}
      {...props}
      style={{ minHeight: height }}
      className={cn(
        'relative top-0 z-40 flex flex-row items-center justify-center bg-primary/10 px-4 py-2 text-center text-sm font-medium w-full',
        variant === 'rainbow' && 'bg-white',
        props.className,
      )}
    >
      {variant === 'rainbow' ? <RainbowLayer /> : null}
      <span className="font-bold text-foreground z-10">{message || props.children}</span>
      
      {id ? (
        <button 
          type="button" 
          onClick={onClick} 
          className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), "absolute right-2 top-1/2 -translate-y-1/2 z-10 h-6 w-6")}
        >
          <X className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

const RainbowLayer = () => (
  <>
    <div className="absolute inset-0 z-[0] rainbow-banner-gradient-1 opacity-40 pointer-events-none" />
    <div className="absolute inset-0 z-[0] rainbow-banner-gradient-2 opacity-40 pointer-events-none" />
  </>
);