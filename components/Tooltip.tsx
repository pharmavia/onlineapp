
import React, { useState, useRef, useEffect } from 'react';
import { usePharmaviaStore } from '../store';

interface TooltipProps {
  text: string;
  children: React.ReactElement;
  position?: 'top' | 'bottom' | 'left' | 'right';
}

const Tooltip: React.FC<TooltipProps> = ({ text, children, position = 'top' }) => {
  const { settings } = usePharmaviaStore();
  const [isVisible, setIsVisible] = useState(false);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);

  // Tooltips are hover-only — disable on touch/mobile devices to prevent
  // them sticking after a tap and overflowing off screen edges.
  const [isHoverDevice] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches
  );

  const getPositionClasses = () => {
    switch (position) {
      case 'top': return 'bottom-full left-1/2 -translate-x-1/2 mb-2';
      case 'bottom': return 'top-full left-1/2 -translate-x-1/2 mt-2';
      case 'left': return 'right-full top-1/2 -translate-y-1/2 mr-2';
      case 'right': return 'left-full top-1/2 -translate-y-1/2 ml-2';
      default: return 'bottom-full left-1/2 -translate-x-1/2 mb-2';
    }
  };

  return (
    <div 
      className="relative inline-block"
      onMouseEnter={() => isHoverDevice && setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
      ref={triggerRef}
    >
      {children}
      {isVisible && isHoverDevice && (
        <div 
          ref={tooltipRef}
          className={`absolute z-[1000] px-3 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest whitespace-nowrap pointer-events-none animate-in fade-in zoom-in duration-200 shadow-xl ${
            settings.isDarkMode ? 'bg-emerald-500 text-white' : 'bg-slate-900 text-white'
          } ${getPositionClasses()}`}
        >
          {text}
          <div className={`absolute w-2 h-2 rotate-45 ${
            settings.isDarkMode ? 'bg-emerald-500' : 'bg-slate-900'
          } ${
            position === 'top' ? 'bottom-[-4px] left-1/2 -translate-x-1/2' :
            position === 'bottom' ? 'top-[-4px] left-1/2 -translate-x-1/2' :
            position === 'left' ? 'right-[-4px] top-1/2 -translate-y-1/2' :
            'left-[-4px] top-1/2 -translate-y-1/2'
          }`} />
        </div>
      )}
    </div>
  );
};

export default Tooltip;
