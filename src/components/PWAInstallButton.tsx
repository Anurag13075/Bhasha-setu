import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'primary' | 'secondary' | 'compact';
  showFallbackInfo?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'secondary',
  showFallbackInfo = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (!showFallbackInfo) return null;
    return (
      <span className="text-xs font-medium text-[#174D38]">
        Installed on this device
      </span>
    );
  }

  const baseClass =
    variant === 'primary'
      ? 'inline-flex items-center justify-center gap-2 rounded-lg bg-[#174D38] px-4 py-2.5 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] transition-colors whitespace-nowrap shrink-0 min-h-[44px]'
      : variant === 'compact'
        ? 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-white px-3 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] transition-colors whitespace-nowrap shrink-0 min-h-[40px]'
        : 'inline-flex items-center justify-center gap-2 rounded-lg border border-[#174D38]/25 bg-[#E8F0E9]/60 px-4 py-2.5 text-sm font-medium text-[#174D38] hover:bg-[#E8F0E9] transition-colors whitespace-nowrap shrink-0 min-h-[44px]';

  if (isInstallable) {
    return (
      <button type="button" onClick={install} className={baseClass}>
        <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS || showFallbackInfo) {
    return (
      <>
        <button type="button" onClick={() => setShowGuide(true)} className={baseClass}>
          <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{isIOS ? 'Install on iOS' : 'How to Install Offline App'}</span>
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#202923]/50 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
          >
            <div className="w-full max-w-md rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] p-6 shadow-xl">
              <div className="flex items-start justify-between gap-4">
                <h3 id="pwa-guide-title" className="font-display text-xl font-semibold text-[#202923]">
                  Install Bhasha Setu on Your Device
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  className="p-2 text-[#526057] hover:text-[#202923] rounded-lg min-h-[40px] min-w-[40px] flex items-center justify-center"
                  aria-label="Close install instructions"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-4 space-y-3 text-sm text-[#526057] leading-relaxed">
                {isIOS ? (
                  <>
                    <p>
                      1. Tap the <strong className="text-[#202923]">Share</strong> button in Safari&apos;s bottom toolbar.
                    </p>
                    <p>
                      2. Scroll down and select <strong className="text-[#202923]">Add to Home Screen</strong>.
                    </p>
                    <p>
                      3. Open Bhasha Setu from your home screen for offline saved lessons and vocabulary cards.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      On Android Chrome or desktop Edge/Chrome, open your browser menu (three dots) and choose{' '}
                      <strong className="text-[#202923]">Install app</strong> or{' '}
                      <strong className="text-[#202923]">Add to Home screen</strong>.
                    </p>
                    <p>
                      Once installed, your saved lessons, worksheets, and verified offline vocabulary remain readable even without mobile data.
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-6 w-full rounded-lg bg-[#174D38] py-2.5 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] transition-colors min-h-[44px]"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
