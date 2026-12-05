import React, { useRef, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';

interface SwipeToDeleteProps {
  children: React.ReactNode;
  onDelete: () => Promise<void> | void;
  deleteLabel?: string;
  deleteSubLabel?: string;
  disabled?: boolean;
  className?: string;
}

const REVEAL_WIDTH = 108;

export function SwipeToDelete({
  children,
  onDelete,
  deleteLabel = 'Ta bort',
  deleteSubLabel,
  disabled = false,
  className = '',
}: SwipeToDeleteProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const baseOffsetRef = useRef(0);
  const axisLockRef = useRef<'none' | 'horizontal' | 'vertical'>('none');
  const draggingRef = useRef(false);
  const didSwipeRef = useRef(false);

  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const fullThreshold = () => {
    const width = containerRef.current?.offsetWidth || 320;
    return Math.max(175, Math.round(width * 0.56));
  };

  const triggerDelete = async () => {
    if (isDeleting || disabled) return;
    setIsDeleting(true);
    try {
      await onDelete();
    } catch {
      setIsDeleting(false);
      setOffsetX(0);
    }
  };

  const handleStart = (clientX: number, clientY: number) => {
    if (disabled || isDeleting) return;
    startXRef.current = clientX;
    startYRef.current = clientY;
    baseOffsetRef.current = offsetX;
    axisLockRef.current = 'none';
    draggingRef.current = true;
    didSwipeRef.current = false;
  };

  const handleMove = (clientX: number, clientY: number) => {
    if (!draggingRef.current || disabled || isDeleting) return;
    const dx = clientX - startXRef.current;
    const dy = clientY - startYRef.current;

    if (axisLockRef.current === 'none') {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        axisLockRef.current = 'vertical';
        draggingRef.current = false;
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        axisLockRef.current = 'horizontal';
        setIsDragging(true);
        didSwipeRef.current = true;
      } else {
        return;
      }
    }

    if (axisLockRef.current !== 'horizontal') return;

    const width = containerRef.current?.offsetWidth || 320;
    const next = Math.min(0, Math.max(-width * 0.85, baseOffsetRef.current + dx));
    setOffsetX(next);
  };

  const handleEnd = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);

    if (axisLockRef.current !== 'horizontal') {
      axisLockRef.current = 'none';
      return;
    }
    axisLockRef.current = 'none';

    const absX = Math.abs(offsetX);
    if (absX >= fullThreshold()) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(15);
        } catch {
          // Ignore unsupported vibration
        }
      }
      const width = containerRef.current?.offsetWidth || 360;
      setOffsetX(-width);
      void triggerDelete();
    } else if (absX >= REVEAL_WIDTH * 0.55) {
      setOffsetX(-REVEAL_WIDTH);
    } else {
      setOffsetX(0);
    }
  };

  const willAutoDelete = Math.abs(offsetX) >= fullThreshold();
  const isRevealed = offsetX < -4;

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden rounded-2xl ${className}`}
      style={{ touchAction: 'pan-y' }}
      onTouchStart={(e) => {
        if (e.touches.length === 1) {
          handleStart(e.touches[0].clientX, e.touches[0].clientY);
        }
      }}
      onTouchMove={(e) => {
        if (e.touches.length === 1) {
          handleMove(e.touches[0].clientX, e.touches[0].clientY);
        }
      }}
      onTouchEnd={handleEnd}
      onTouchCancel={handleEnd}
      onMouseDown={(e) => {
        if (e.button === 0) {
          handleStart(e.clientX, e.clientY);
        }
      }}
      onMouseMove={(e) => {
        if (draggingRef.current) {
          handleMove(e.clientX, e.clientY);
        }
      }}
      onMouseUp={handleEnd}
      onMouseLeave={() => {
        if (draggingRef.current) handleEnd();
      }}
    >
      {/* Red action background revealed on swipe left */}
      <div
        className={`absolute inset-0 flex items-center justify-end transition-colors ${
          willAutoDelete ? 'bg-rose-600' : 'bg-rose-600/90'
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void triggerDelete();
          }}
          disabled={isDeleting}
          style={{ width: willAutoDelete ? '100%' : `${REVEAL_WIDTH}px` }}
          className="flex h-full flex-col items-center justify-center gap-1 px-3 text-white transition-all hover:bg-rose-500 disabled:opacity-70"
        >
          {isDeleting ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Trash2 className="h-5 w-5" />
          )}
          <span className="text-center text-[11px] leading-tight font-bold">
            {isDeleting
              ? 'Tar bort...'
              : willAutoDelete
                ? 'Släpp för att ta bort'
                : deleteLabel}
          </span>
          {!willAutoDelete && !isDeleting && deleteSubLabel && (
            <span className="text-center text-[10px] leading-tight text-rose-100/90">
              {deleteSubLabel}
            </span>
          )}
        </button>
      </div>

      {/* Foreground swipeable card */}
      <div
        onClickCapture={(e) => {
          // Prevent accidental card open right after a swipe gesture or while delete tray is open
          if (didSwipeRef.current) {
            e.preventDefault();
            e.stopPropagation();
            didSwipeRef.current = false;
            return;
          }
          if (isRevealed) {
            e.preventDefault();
            e.stopPropagation();
            setOffsetX(0);
          }
        }}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative z-10"
      >
        {children}
      </div>
    </div>
  );
}
