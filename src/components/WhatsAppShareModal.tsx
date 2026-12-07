import React, { useState } from 'react';
import { Check, Copy, Download, MessageCircle, Share2, X } from 'lucide-react';
import { APP_IMAGES } from '../data/assets';
import type { ShareCardData } from '../types';
import { ResilientImage } from './ResilientImage';

interface WhatsAppShareModalProps {
  card: ShareCardData | null;
  onClose: () => void;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): number {
  const words = text.split(/\s+/);
  let line = '';
  let currentY = y;
  let lineCount = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line + (line ? ' ' : '') + words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      lineCount += 1;
      if (lineCount >= maxLines) {
        ctx.fillText(line + '...', x, currentY);
        return currentY + lineHeight;
      }
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

export const WhatsAppShareModal: React.FC<WhatsAppShareModalProps> = ({ card, onClose }) => {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  if (!card) return null;

  const formattedMessage = [
    `*Bhasha Setu (भाषा सेतु) — Learning Card*`,
    `Topic: *${card.topic}*`,
    card.gradeOrSubject ? `${card.gradeOrSubject} · ${card.languageLabel}` : card.languageLabel,
    '',
    card.hindiText ? `${card.hindiText}\n` : '',
    card.shortExplanation,
    card.keyWords && card.keyWords.length > 0 ? `\nKey Words: ${card.keyWords.join(' · ')}` : '',
    '',
    'Knowledge speaks every language — shared via Bhasha Setu.',
  ]
    .filter(Boolean)
    .join('\n');

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(formattedMessage)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setShareNote('Could not copy automatically. Please select and copy the text manually.');
    }
  };

  const handleNativeShare = async () => {
    setShareNote(null);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Bhasha Setu: ${card.topic}`,
          text: formattedMessage,
        });
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      }
    }
    setShareNote('Native share sheet is not available in this browser — use WhatsApp Link or Download Card PNG below.');
  };

  const handleDownloadCardPng = async () => {
    setDownloading(true);
    setShareNote(null);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1280;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');

      // Warm ivory card backdrop
      ctx.fillStyle = '#FAF9F6';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Forest green top header band
      ctx.fillStyle = '#174D38';
      ctx.fillRect(0, 0, canvas.width, 132);

      ctx.fillStyle = '#FAF9F6';
      ctx.font = 'bold 40px Georgia, serif';
      ctx.fillText('BHASHA SETU  |  भाषा सेतु', 56, 74);

      ctx.fillStyle = '#E8F0E9';
      ctx.font = '24px sans-serif';
      ctx.fillText('Knowledge speaks every language', 56, 110);

      // Draw educational illustration
      const imgSrc = card.imageUrl || APP_IMAGES.scienceNature;
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          const targetX = 56;
          const targetY = 172;
          const targetW = 968;
          const targetH = 420;
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(targetX, targetY, targetW, targetH, 16);
          ctx.clip();
          const scale = Math.max(targetW / img.width, targetH / img.height);
          const drawW = img.width * scale;
          const drawH = img.height * scale;
          ctx.drawImage(
            img,
            targetX + (targetW - drawW) / 2,
            targetY + (targetH - drawH) / 2,
            drawW,
            drawH
          );
          ctx.restore();
          resolve();
        };
        img.onerror = () => resolve();
        img.src = imgSrc;
      });

      // Metadata line
      ctx.fillStyle = '#B85D3B';
      ctx.font = '600 24px sans-serif';
      const metaLine = [card.gradeOrSubject, card.languageLabel].filter(Boolean).join('  ·  ');
      ctx.fillText(metaLine, 56, 650);

      // Topic title
      ctx.fillStyle = '#202923';
      ctx.font = 'bold 44px Georgia, serif';
      let cursorY = wrapCanvasText(ctx, card.topic, 56, 712, 968, 54, 2);

      // Hindi summary
      if (card.hindiText) {
        ctx.fillStyle = '#174D38';
        ctx.font = '600 28px sans-serif';
        cursorY = wrapCanvasText(ctx, card.hindiText, 56, cursorY + 16, 968, 42, 3);
      }

      // Main explanation
      ctx.fillStyle = '#3A463F';
      ctx.font = '26px sans-serif';
      cursorY = wrapCanvasText(ctx, card.shortExplanation, 56, cursorY + 20, 968, 38, 6);

      // Key words strip
      if (card.keyWords && card.keyWords.length > 0) {
        ctx.fillStyle = '#E8F0E9';
        ctx.beginPath();
        ctx.roundRect(56, Math.min(cursorY + 24, 1085), 968, 72, 12);
        ctx.fill();

        ctx.fillStyle = '#174D38';
        ctx.font = '600 22px sans-serif';
        ctx.fillText(
          `Key words: ${card.keyWords.slice(0, 4).join('  ·  ')}`,
          80,
          Math.min(cursorY + 68, 1129)
        );
      }

      // Footer
      ctx.strokeStyle = '#DCE3DD';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(56, 1200);
      ctx.lineTo(1024, 1200);
      ctx.stroke();

      ctx.fillStyle = '#526057';
      ctx.font = '22px sans-serif';
      ctx.fillText('Shared for family learning via Bhasha Setu (Jharkhand Primary Education)', 56, 1242);

      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = url;
      link.download = `bhasha-setu-${card.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      setShareNote('Could not export image card in this browser. Try sharing the formatted WhatsApp text.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#202923]/60 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsapp-share-heading"
    >
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#DCE3DD] bg-[#FAF9F6] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#DCE3DD] px-5 py-4">
          <div>
            <h2 id="whatsapp-share-heading" className="font-display text-lg font-semibold text-[#202923]">
              Share Learning Card
            </h2>
            <p className="text-xs text-[#526057]">
              Send to parents, WhatsApp family groups, or download as an image card
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#526057] hover:bg-[#E8F0E9] hover:text-[#202923]"
            aria-label="Close share dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Visual Learning Card Preview */}
          <div className="overflow-hidden rounded-xl border border-[#DCE3DD] bg-white">
            <div className="bg-[#174D38] px-4 py-3 flex items-center justify-between text-[#FAF9F6]">
              <span className="font-display text-sm font-semibold tracking-tight">
                Bhasha Setu · भाषा सेतु
              </span>
              <span className="text-xs text-[#E8F0E9]">Knowledge speaks every language</span>
            </div>

            <div className="aspect-[16/9] w-full overflow-hidden bg-[#E8F0E9]">
              <ResilientImage
                src={card.imageUrl || APP_IMAGES.scienceNature}
                alt={card.topic}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#B85D3B]">
                {card.gradeOrSubject && (
                  <>
                    <span>{card.gradeOrSubject}</span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span>{card.languageLabel}</span>
              </div>

              <h3 className="font-display text-xl font-semibold text-[#202923] leading-snug">
                {card.topic}
              </h3>

              {card.hindiText && (
                <p className="text-sm font-medium text-[#174D38] leading-relaxed">
                  {card.hindiText}
                </p>
              )}

              <p className="text-sm text-[#526057] leading-relaxed">
                {card.shortExplanation}
              </p>

              {card.keyWords && card.keyWords.length > 0 && (
                <div className="pt-2 border-t border-[#DCE3DD] text-xs text-[#526057]">
                  <span className="font-semibold text-[#202923]">Key words: </span>
                  {card.keyWords.join(' · ')}
                </div>
              )}
            </div>
          </div>

          {shareNote && (
            <p className="text-xs text-[#B85D3B] bg-[#FBF1EC] border border-[#B85D3B]/20 rounded-lg px-3.5 py-2.5">
              {shareNote}
            </p>
          )}

          {/* Primary Sharing Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#174D38] px-4 py-3 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] transition-colors min-h-[44px]"
            >
              <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Share on WhatsApp</span>
            </a>

            <button
              type="button"
              onClick={handleDownloadCardPng}
              disabled={downloading}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#174D38] bg-white px-4 py-3 text-sm font-medium text-[#174D38] hover:bg-[#E8F0E9] transition-colors min-h-[44px] disabled:opacity-60"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{downloading ? 'Preparing PNG...' : 'Download Card Image'}</span>
            </button>

            <button
              type="button"
              onClick={handleNativeShare}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-4 py-2.5 text-sm font-medium text-[#202923] hover:bg-[#E8F0E9] transition-colors min-h-[44px]"
            >
              <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Device Share Sheet</span>
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-4 py-2.5 text-sm font-medium text-[#202923] hover:bg-[#E8F0E9] transition-colors min-h-[44px]"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#174D38] shrink-0" aria-hidden="true" />
                  <span>Copied for WhatsApp</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Copy Formatted Text</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
