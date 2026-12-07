import React, { useState } from 'react';
import {
  BookOpen,
  Printer,
  Search,
  Share2,
  Trash2,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { APP_IMAGES } from '../data/assets';
import { useBrowserSpeech } from '../hooks/useSpeech';
import type { SavedLesson, ShareCardData, UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { ResilientImage } from './ResilientImage';

interface SavedLessonsProps {
  profile: UserProfile;
  lessons: SavedLesson[];
  activeLessonId: string | null;
  onSelectLesson: (lesson: SavedLesson | null) => void;
  onDeleteLesson: (id: string) => void;
  onShareCard: (card: ShareCardData) => void;
}

export const SavedLessons: React.FC<SavedLessonsProps> = ({
  profile,
  lessons,
  activeLessonId,
  onSelectLesson,
  onDeleteLesson,
  onShareCard,
}) => {
  const { speakText, hasTTS } = useBrowserSpeech(profile.speechRate);
  const [filterType, setFilterType] = useState<'all' | SavedLesson['type']>('all');
  const [query, setQuery] = useState('');

  const filtered = lessons.filter((l) => {
    const matchType = filterType === 'all' || l.type === filterType;
    const q = query.trim().toLowerCase();
    const matchQuery =
      !q ||
      l.title.toLowerCase().includes(q) ||
      l.subject.toLowerCase().includes(q) ||
      l.summaryHindi.toLowerCase().includes(q);
    return matchType && matchQuery;
  });

  const activeLesson =
    lessons.find((l) => l.id === activeLessonId) ?? filtered[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DCE3DD] pb-5">
        <div>
          <p className="text-xs font-medium text-[#174D38] flex items-center gap-1.5">
            <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>100% Offline Accessible · Stored in Local Browser Storage</span>
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#202923]">
            Saved Lessons Library
          </h1>
          <p className="mt-1 text-sm text-[#526057]">
            Every AI Tutor explanation, generated worksheet, and classroom note you save stays
            readable here without mobile data.
          </p>
        </div>

        <PWAInstallButton variant="secondary" showFallbackInfo />
      </div>

      {/* Filter & Search Bar */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all', label: 'All Saved' },
            { id: 'tutor-lesson', label: 'AI Tutor' },
            { id: 'generated-content', label: 'Worksheets' },
            { id: 'classroom-note', label: 'Classroom Notes' },
            { id: 'starter-offline', label: 'Offline Starters' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterType(f.id as typeof filterType)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium min-h-[36px] transition-colors ${
                filterType === f.id
                  ? 'bg-[#174D38] text-[#FAF9F6]'
                  : 'border border-[#DCE3DD] bg-white text-[#526057] hover:text-[#202923]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="w-4 h-4 text-[#526057] absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter saved lessons..."
            className="w-full rounded-lg border border-[#DCE3DD] bg-white pl-9 pr-3 py-2 text-sm text-[#202923] min-h-[40px]"
          />
        </div>
      </div>

      {/* Split Master-Detail Offline Reader */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="no-print lg:col-span-5 space-y-2.5">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE3DD] bg-white p-6 text-center space-y-2">
              <BookOpen className="w-7 h-7 text-[#526057] mx-auto" aria-hidden="true" />
              <p className="font-medium text-sm text-[#202923]">No matching saved lessons</p>
              <p className="text-xs text-[#526057]">
                Save lessons from AI Tutor, Live Classroom, or Content Generator to read offline.
              </p>
            </div>
          ) : (
            filtered.map((lesson) => {
              const selected = activeLesson?.id === lesson.id;
              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => onSelectLesson(lesson)}
                  className={`w-full text-left rounded-xl border p-4 transition-colors ${
                    selected
                      ? 'border-[#174D38] bg-[#E8F0E9]/60'
                      : 'border-[#DCE3DD] bg-white hover:border-[#174D38]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#526057]">
                    <span>
                      {lesson.subject} · {lesson.grade}
                    </span>
                    <span>{lesson.createdAt}</span>
                  </div>
                  <p className="mt-1 font-semibold text-sm text-[#202923] line-clamp-2">
                    {lesson.title}
                  </p>
                  <p className="mt-1 text-xs text-[#526057] line-clamp-1">
                    {lesson.languagePair}
                  </p>
                </button>
              );
            })
          )}
        </div>

        {/* Reader Panel */}
        <div className="print-only-full lg:col-span-7 rounded-2xl border border-[#DCE3DD] bg-white overflow-hidden">
          {!activeLesson ? (
            <div className="p-10 text-center text-sm text-[#526057]">
              Select a saved lesson on the left to open it.
            </div>
          ) : (
            <div>
              <div className="no-print aspect-[21/7] w-full overflow-hidden bg-[#E8F0E9]">
                <ResilientImage
                  src={APP_IMAGES.offlineVillage}
                  alt="Rural village primary school study scene"
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#DCE3DD] pb-4">
                  <div>
                    <p className="text-xs font-medium text-[#B85D3B]">
                      {activeLesson.subject} · {activeLesson.grade} · {activeLesson.languagePair}
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-semibold text-[#202923]">
                      {activeLesson.title}
                    </h2>
                  </div>

                  <div className="no-print flex flex-wrap items-center gap-2">
                    {hasTTS && (
                      <button
                        type="button"
                        onClick={() => speakText(activeLesson.summaryHindi, 'Hindi')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] min-h-[40px]"
                      >
                        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Hindi Audio</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[40px]"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Print</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onShareCard({
                          topic: activeLesson.title,
                          hindiText: activeLesson.summaryHindi,
                          shortExplanation: activeLesson.summaryBridge,
                          languageLabel: activeLesson.languagePair,
                          gradeOrSubject: `${activeLesson.subject} · ${activeLesson.grade}`,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#174D38] px-3.5 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#113B2A] min-h-[40px]"
                    >
                      <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </button>

                    {!activeLesson.isDemoStarter && (
                      <button
                        type="button"
                        onClick={() => onDeleteLesson(activeLesson.id)}
                        className="inline-flex items-center justify-center rounded-lg border border-[#DCE3DD] bg-white px-2.5 py-2 text-xs text-[#B85D3B] hover:bg-[#FBF1EC] min-h-[40px]"
                        aria-label="Delete saved lesson"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-[#E8F0E9]/55 p-4 space-y-1">
                  <p className="text-xs font-semibold text-[#174D38]">Hindi Summary</p>
                  <p className="text-sm sm:text-base text-[#202923] leading-relaxed">
                    {activeLesson.summaryHindi}
                  </p>
                </div>

                <div className="rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] p-4 space-y-1">
                  <p className="text-xs font-semibold text-[#526057]">Language Bridge</p>
                  <p className="text-sm text-[#202923] leading-relaxed">
                    {activeLesson.summaryBridge}
                  </p>
                </div>

                <div className="text-sm text-[#202923] leading-relaxed whitespace-pre-line">
                  {activeLesson.bodyText}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
