import React, { useState, useRef } from 'react';
import { Upload, X } from 'lucide-react';
import { Project, SUPPORTED_LANGUAGES } from '../types';
import { StudioImage } from './StudioImage';

interface CreateStoryModalProps {
  initialProject?: Project | null;
  defaultLanguage?: string;
  uiLanguage: string;
  onClose: () => void;
  onSave: (data: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => void;
}

export const CreateStoryModal: React.FC<CreateStoryModalProps> = ({
  initialProject,
  defaultLanguage = 'Bengali',
  uiLanguage,
  onClose,
  onSave,
}) => {
  const isBn = uiLanguage === 'Bengali';
  const tr = (en: string, bn: string) => (isBn ? bn : en);
  const [title, setTitle] = useState(initialProject?.title || '');
  const [genre, setGenre] = useState(initialProject?.genre || 'Action / Fantasy Manga');
  const [primaryLanguage, setPrimaryLanguage] = useState(
    initialProject?.primaryLanguage || defaultLanguage
  );
  const [authorName, setAuthorName] = useState(initialProject?.authorName || '');
  const [authorPhone, setAuthorPhone] = useState(initialProject?.authorPhone || '');
  const [authorEmail, setAuthorEmail] = useState(initialProject?.authorEmail || '');
  const [synopsis, setSynopsis] = useState(initialProject?.synopsis || '');
  const [worldSetting, setWorldSetting] = useState(initialProject?.worldSetting || '');
  const [coverImage, setCoverImage] = useState(initialProject?.coverImage || '');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError(tr('Cover image must be under 4 MB.', 'কভার ছবিটি ৪ MB-এর নিচে হতে হবে।'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCoverImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(tr('Please enter a story title.', 'অনুগ্রহ করে গল্পের নাম লিখুন।'));
      return;
    }
    onSave(
      {
        title: title.trim(),
        genre: genre.trim() || 'Manga / Anime Novel',
        primaryLanguage,
        authorName: authorName.trim() || undefined,
        authorPhone: authorPhone.trim() || undefined,
        authorEmail: authorEmail.trim() || undefined,
        synopsis: synopsis.trim(),
        worldSetting: worldSetting.trim(),
        coverImage: coverImage || undefined,
      },
      initialProject?.id
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-6 dark:border-[#26262D] dark:bg-[#121215]">
        <div className="flex items-center justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-[#26262D]">
          <div>
            <h2 className="font-display font-story text-2xl font-bold text-neutral-900 dark:text-white">
              {initialProject
                ? tr('Edit Story Project', 'গল্পের তথ্য সম্পাদনা')
                : tr('Create New Story', 'নতুন গল্প তৈরি করুন')}
            </h2>
            <p className="font-story text-xs text-neutral-500 dark:text-neutral-400">
              {tr(
                'Your original manuscript stays saved locally first.',
                'আপনার মূল লেখাটি প্রথমেই আপনার ডিভাইসে নিরাপদে সংরক্ষিত থাকে।'
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900 dark:hover:bg-[#1A1A1F] dark:hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-[#FF6B7D]">
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="font-story mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                {tr('Story Title', 'গল্পের নাম')}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tr('Enter your story title', 'আপনার গল্পের নাম লিখুন')}
                className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
              />
            </div>

            <div>
              <label className="font-story mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                {tr('Primary Writing Language', 'মূল লেখার ভাষা')}
              </label>
              <select
                value={primaryLanguage}
                onChange={(e) => setPrimaryLanguage(e.target.value)}
                className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.name}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Author Details (optional — phone & email not required) */}
          <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-3 dark:border-[#26262D] dark:bg-[#0A0A0B]/70">
            <div className="font-story text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {tr('Author Details (optional)', 'লেখকের তথ্য (ঐচ্ছিক)')}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="font-story mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                  {tr('Author Name', 'লেখকের নাম')}
                </label>
                <input
                  type="text"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  maxLength={160}
                  placeholder={tr('e.g., Poran', 'যেমন: পরাণ')}
                  className="font-story w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#121215] dark:text-white"
                />
              </div>
              <div>
                <label className="font-story mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                  {tr('Phone (optional)', 'ফোন নাম্বার (ঐচ্ছিক)')}
                </label>
                <input
                  type="tel"
                  value={authorPhone}
                  onChange={(e) => setAuthorPhone(e.target.value)}
                  maxLength={40}
                  placeholder={tr('Optional phone', 'ফোন নাম্বার (না দিলেও হবে)')}
                  className="font-story w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#121215] dark:text-white"
                />
              </div>
              <div>
                <label className="font-story mb-1 block text-[11px] font-medium text-neutral-600 dark:text-neutral-400">
                  {tr('Email (optional)', 'ইমেইল (ঐচ্ছিক)')}
                </label>
                <input
                  type="email"
                  value={authorEmail}
                  onChange={(e) => setAuthorEmail(e.target.value)}
                  maxLength={160}
                  placeholder={tr('Optional email', 'ইমেইল (না দিলেও হবে)')}
                  className="font-story w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#121215] dark:text-white"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="font-story mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {tr('Genre / Style', 'ধরন / স্টাইল')}
            </label>
            <input
              type="text"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder={tr(
                'e.g., Dark Action / Sci-Fi Manga, Isekai, Drama',
                'যেমন: অ্যাকশন / সায়েন্স ফিকশন, রোমান্স, ড্রামা'
              )}
              className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
            />
          </div>

          <div>
            <label className="font-story mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {tr('Synopsis', 'সারসংক্ষেপ')}
            </label>
            <textarea
              rows={3}
              value={synopsis}
              onChange={(e) => setSynopsis(e.target.value)}
              placeholder={tr(
                'Write your main story premise in Bengali or any language...',
                'বাংলা বা যেকোনো ভাষায় আপনার গল্পের মূল ধারণা লিখুন...'
              )}
              className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
            />
          </div>

          <div>
            <label className="font-story mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {tr(
                'World Setting & Lore Notes (shared with AI Writer)',
                'জগৎ ও পটভূমির নোট (এআই লেখায় ব্যবহৃত হবে)'
              )}
            </label>
            <textarea
              rows={2}
              value={worldSetting}
              onChange={(e) => setWorldSetting(e.target.value)}
              placeholder={tr(
                'Key locations, timeline, rules of power system, factions...',
                'প্রধান স্থান, সময়কাল, শক্তির নিয়ম বা চরিত্রের দল...'
              )}
              className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
            />
          </div>

          <div>
            <label className="font-story mb-1.5 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              {tr('Cover Illustration (optional)', 'কভার ছবি (ঐচ্ছিক)')}
            </label>
            <div className="flex flex-wrap items-center gap-4">
              <div className="h-24 w-40 overflow-hidden rounded-xl border border-neutral-200 dark:border-[#26262D]">
                <StudioImage
                  src={coverImage}
                  alt={title || 'Story cover'}
                  fallbackTitle={tr('No cover yet', 'কোনো কভার নেই')}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-col gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="font-story inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-neutral-300 px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 dark:border-[#26262D] dark:text-neutral-200 dark:hover:bg-[#1A1A1F] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {tr('Upload Cover', 'কভার আপলোড করুন')}
                </button>
                {coverImage && (
                  <button
                    type="button"
                    onClick={() => setCoverImage('')}
                    className="font-story text-left text-xs text-neutral-500 hover:text-[#FF2D46] cursor-pointer"
                  >
                    {tr('Remove cover', 'কভার সরান')}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-neutral-200 pt-4 dark:border-[#26262D]">
            <button
              type="button"
              onClick={onClose}
              className="font-story min-h-[44px] rounded-xl border border-neutral-300 px-5 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100 dark:border-[#26262D] dark:text-neutral-300 dark:hover:bg-[#1A1A1F] cursor-pointer"
            >
              {tr('Cancel', 'বাতিল')}
            </button>
            <button
              type="submit"
              className="font-story min-h-[44px] rounded-xl bg-[#FF2D46] px-6 py-2 text-sm font-semibold text-white hover:bg-[#E0243C] cursor-pointer"
            >
              {initialProject
                ? tr('Save Changes', 'পরিবর্তন সংরক্ষণ')
                : tr('Create Story', 'গল্প তৈরি করুন')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
