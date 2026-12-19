import React, { useState, useRef } from 'react';
import { Edit3, Loader2, Plus, Search, Trash2, Upload, Wand2, X } from 'lucide-react';
import { Character, Project } from '../types';
import { callAiWriter } from '../lib/api';
import { StudioImage } from './StudioImage';

interface CharacterManagerViewProps {
  project: Project | null;
  characters: Character[];
  isOffline: boolean;
  uiLanguage: string;
  onSaveCharacter: (char: Omit<Character, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => void;
  onDeleteCharacter: (id: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'error' | 'success') => void;
}

const EMPTY_FORM = {
  name: '',
  altNames: '',
  role: 'Protagonist',
  age: '',
  gender: '',
  appearance: '',
  personality: '',
  powers: '',
  background: '',
  relationships: '',
  image: '',
};

export const CharacterManagerView: React.FC<CharacterManagerViewProps> = ({
  project,
  characters,
  isOffline,
  uiLanguage,
  onSaveCharacter,
  onDeleteCharacter,
  onNotify,
}) => {
  const isBn = uiLanguage === 'Bengali';
  const tr = (en: string, bn: string) => (isBn ? bn : en);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Character | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiDraft, setAiDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!project) {
    return (
      <div className="font-story mx-auto max-w-4xl py-16 text-center text-sm text-neutral-500">
        {tr(
          'Select or create a story project first to manage its characters.',
          'চরিত্র যোগ করতে প্রথমে একটি গল্প নির্বাচন বা তৈরি করুন।'
        )}
      </div>
    );
  }

  const projectChars = characters.filter((c) => c.projectId === project.id);
  const filtered = projectChars.filter((c) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.altNames.toLowerCase().includes(q) ||
      c.role.toLowerCase().includes(q) ||
      c.powers.toLowerCase().includes(q)
    );
  });

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setAiDraft('');
    setShowForm(true);
  };

  const openEdit = (char: Character) => {
    setEditing(char);
    setForm({
      name: char.name,
      altNames: char.altNames,
      role: char.role,
      age: char.age,
      gender: char.gender,
      appearance: char.appearance,
      personality: char.personality,
      powers: char.powers,
      background: char.background,
      relationships: char.relationships,
      image: char.image || '',
    });
    setAiDraft('');
    setShowForm(true);
  };

  const handleImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      onNotify('Character image must be under 4 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((f) => ({ ...f, image: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAiDevelop = async () => {
    if (!form.name.trim()) {
      onNotify('Enter a character name first.', 'error');
      return;
    }
    if (isOffline) {
      onNotify('AI development requires an internet connection.', 'error');
      return;
    }
    setAiLoading(true);
    try {
      const notes = [
        `Name: ${form.name}`,
        form.role ? `Role: ${form.role}` : '',
        form.powers ? `Powers: ${form.powers}` : '',
        form.personality ? `Personality: ${form.personality}` : '',
        form.background ? `Current background: ${form.background}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const result = await callAiWriter({
        action: 'character',
        language: project.primaryLanguage,
        projectTitle: project.title,
        genre: project.genre,
        worldSetting: project.worldSetting,
        synopsis: project.synopsis,
        currentText: notes,
        characters: projectChars,
      });
      setAiDraft(result);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to develop character.', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      onNotify('Character name is required.', 'error');
      return;
    }
    onSaveCharacter(
      {
        projectId: project.id,
        name: form.name.trim(),
        altNames: form.altNames.trim(),
        role: form.role.trim(),
        age: form.age.trim(),
        gender: form.gender.trim(),
        appearance: form.appearance.trim(),
        personality: form.personality.trim(),
        powers: form.powers.trim(),
        background: form.background.trim(),
        relationships: form.relationships.trim(),
        image: form.image || undefined,
      },
      editing?.id
    );
    setShowForm(false);
    setEditing(null);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#FF2D46]">{project.title}</p>
          <h1 className="font-display font-story text-3xl sm:text-4xl font-bold text-neutral-900 dark:text-white">
            {tr('Character Database', 'চরিত্র তালিকা')}
          </h1>
          <p className="font-story mt-1 text-sm text-neutral-500 dark:text-neutral-400">
            {tr(
              'Canonical names here are automatically locked during AI writing and every translation.',
              'এখানে সেভ করা চরিত্রের নাম এআই লেখা ও প্রতিটি অনুবাদে অপরিবর্তিত থাকে।'
            )}
          </p>
        </div>
        <button
          onClick={openCreate}
          className="font-story inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FF2D46] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E0243C] whitespace-nowrap cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {tr('Add Character', 'চরিত্র যোগ করুন')}
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr(
            'Search characters by name, role, or ability...',
            'নাম, ভূমিকা বা শক্তি দিয়ে চরিত্র খুঁজুন...'
          )}
          className="font-story w-full rounded-xl border border-neutral-300 bg-white py-2.5 pl-10 pr-4 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#121215] dark:text-white"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="font-story rounded-2xl border border-neutral-200 bg-white p-10 text-center text-sm text-neutral-500 dark:border-[#26262D] dark:bg-[#121215] dark:text-neutral-400">
          {query
            ? tr('No characters match your search.', 'আপনার খোঁজের সাথে কোনো চরিত্র মেলেনি।')
            : tr(
                'No characters yet. Add your protagonist to keep names consistent across chapters.',
                'এখনো কোনো চরিত্র নেই। প্রথম চরিত্রটি যোগ করুন।'
              )}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filtered.map((char) => (
            <article
              key={char.id}
              className="flex flex-col sm:flex-row overflow-hidden rounded-2xl border border-neutral-200 bg-white dark:border-[#26262D] dark:bg-[#121215]"
            >
              <div className="h-56 w-full sm:h-auto sm:w-40 shrink-0 overflow-hidden bg-neutral-100 dark:bg-[#1A1A1F]">
                <StudioImage
                  src={char.image}
                  alt={char.name}
                  fallbackTitle={char.name}
                  className="h-full w-full object-cover object-top"
                />
              </div>
              <div className="flex flex-1 flex-col justify-between p-4">
                <div>
                  <div className="text-xs font-medium text-[#FF2D46]">
                    {char.role || 'Character'}
                    {char.age ? ` · Age ${char.age}` : ''}
                    {char.gender ? ` · ${char.gender}` : ''}
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-bold text-neutral-900 dark:text-white">
                    {char.name}
                  </h3>
                  {char.altNames && (
                    <div className="font-story text-xs text-neutral-500 dark:text-neutral-400">
                      Aliases: {char.altNames}
                    </div>
                  )}
                  <div className="font-story mt-2.5 space-y-1.5 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                    {char.powers && (
                      <p>
                        <span className="font-semibold text-neutral-900 dark:text-white">{tr('Powers:', 'শক্তি:')}</span>{' '}
                        {char.powers}
                      </p>
                    )}
                    {char.personality && (
                      <p>
                        <span className="font-semibold text-neutral-900 dark:text-white">{tr('Personality:', 'স্বভাব:')}</span>{' '}
                        {char.personality}
                      </p>
                    )}
                    {char.background && <p className="line-clamp-3">{char.background}</p>}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-end gap-2 border-t border-neutral-200 pt-3 dark:border-[#26262D]">
                  <button
                    onClick={() => openEdit(char)}
                    className="font-story inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:border-[#26262D] dark:text-neutral-200 dark:hover:bg-[#1A1A1F] cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    {tr('Edit', 'সম্পাদনা')}
                  </button>
                  {confirmDeleteId === char.id ? (
                    <button
                      onClick={() => {
                        onDeleteCharacter(char.id);
                        setConfirmDeleteId(null);
                      }}
                      className="font-story rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      {tr('Delete', 'মুছুন')}
                    </button>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteId(char.id)}
                      aria-label={`Delete ${char.name}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-neutral-500 hover:bg-red-500/10 hover:text-[#FF2D46] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-6 dark:border-[#26262D] dark:bg-[#121215]">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-4 dark:border-[#26262D]">
              <h2 className="font-display font-story text-2xl font-bold text-neutral-900 dark:text-white">
                {editing ? `${tr('Edit', 'সম্পাদনা')} ${editing.name}` : tr('Create Character', 'নতুন চরিত্র')}
              </h2>
              <button
                onClick={() => setShowForm(false)}
                className="flex h-10 w-10 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-[#1A1A1F] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <div className="h-32 w-24 shrink-0 overflow-hidden rounded-xl border border-neutral-200 dark:border-[#26262D]">
                  <StudioImage
                    src={form.image}
                    alt={form.name || 'Portrait'}
                    fallbackTitle="Portrait"
                    className="h-full w-full object-cover object-top"
                  />
                </div>
                <div className="flex-1 grid gap-3 sm:grid-cols-2 w-full">
                  <div>
                    <label className="font-story mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                      {tr('Canonical Name (Locked)', 'মূল নাম (স্থির)')}
                    </label>
                    <input
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder={tr('Character name', 'চরিত্রের নাম')}
                      className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-story mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                      {tr('Alternative Names / Aliases', 'অন্য নাম / ডাকনাম')}
                    </label>
                    <input
                      value={form.altNames}
                      onChange={(e) => setForm({ ...form, altNames: e.target.value })}
                      placeholder={tr('Optional aliases or nicknames', 'ঐচ্ছিক ডাকনাম')}
                      className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center gap-3">
                    <input ref={fileRef} type="file" accept="image/*" onChange={handleImage} className="hidden" />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="font-story inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-[#26262D] dark:text-neutral-300 dark:hover:bg-[#1A1A1F] cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {tr('Upload Portrait', 'ছবি আপলোড করুন')}
                    </button>
                    {form.image && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, image: '' })}
                        className="font-story text-xs text-neutral-500 hover:text-[#FF2D46] cursor-pointer"
                      >
                        {tr('Remove', 'সরান')}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="font-story mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">{tr('Role', 'ভূমিকা')}</label>
                  <input
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    placeholder={tr('Protagonist, Rival...', 'প্রধান চরিত্র, প্রতিদ্বন্দ্বী...')}
                    className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-story mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">{tr('Age', 'বয়স')}</label>
                  <input
                    value={form.age}
                    onChange={(e) => setForm({ ...form, age: e.target.value })}
                    placeholder="21"
                    className="w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-story mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">{tr('Gender', 'লিঙ্গ')}</label>
                  <input
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    placeholder={tr('Male / Female / Other', 'পুরুষ / নারী / অন্যান্য')}
                    className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-story mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">{tr('Appearance', 'চেহারা ও পোশাক')}</label>
                  <textarea
                    rows={2}
                    value={form.appearance}
                    onChange={(e) => setForm({ ...form, appearance: e.target.value })}
                    className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-story mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">{tr('Personality', 'ব্যক্তিত্ব')}</label>
                  <textarea
                    rows={2}
                    value={form.personality}
                    onChange={(e) => setForm({ ...form, personality: e.target.value })}
                    className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-story mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">{tr('Powers & Abilities', 'শক্তি ও দক্ষতা')}</label>
                  <textarea
                    rows={2}
                    value={form.powers}
                    onChange={(e) => setForm({ ...form, powers: e.target.value })}
                    className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
                  />
                </div>
                <div>
                  <label className="font-story mb-1 block text-xs font-semibold text-neutral-700 dark:text-neutral-300">{tr('Relationships', 'সম্পর্ক')}</label>
                  <textarea
                    rows={2}
                    value={form.relationships}
                    onChange={(e) => setForm({ ...form, relationships: e.target.value })}
                    className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="font-story text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                    {tr('Background Story', 'অতীত গল্প')}
                  </label>
                  <button
                    type="button"
                    onClick={handleAiDevelop}
                    disabled={aiLoading}
                    className="font-story inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF2D46] hover:underline disabled:opacity-50 cursor-pointer"
                  >
                    {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                    {tr('Develop with AI', 'এআই দিয়ে তৈরি')}
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={form.background}
                  onChange={(e) => setForm({ ...form, background: e.target.value })}
                  className="font-story w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-900 outline-none focus:border-[#FF2D46] dark:border-[#26262D] dark:bg-[#0A0A0B] dark:text-white"
                />
              </div>

              {aiDraft && (
                <div className="rounded-xl border border-[#FF2D46]/40 bg-[#FF2D46]/5 p-4">
                  <div className="text-xs font-semibold text-[#FF2D46]">AI Character Suggestion (review before applying)</div>
                  <p className="font-story mt-2 whitespace-pre-wrap text-xs leading-relaxed text-neutral-800 dark:text-neutral-200">
                    {aiDraft}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setForm((f) => ({
                          ...f,
                          background: f.background ? `${f.background}\n\n${aiDraft}` : aiDraft,
                        }));
                        setAiDraft('');
                      }}
                      className="rounded-lg bg-[#FF2D46] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                    >
                      Append to Background
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiDraft('')}
                      className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs text-neutral-600 dark:border-[#26262D] dark:text-neutral-300 cursor-pointer"
                    >
                      Discard
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 border-t border-neutral-200 pt-4 dark:border-[#26262D]">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="font-story min-h-[42px] rounded-xl border border-neutral-300 px-5 py-2 text-sm text-neutral-700 dark:border-[#26262D] dark:text-neutral-300 cursor-pointer"
                >
                  {tr('Cancel', 'বাতিল')}
                </button>
                <button
                  type="submit"
                  className="font-story min-h-[42px] rounded-xl bg-[#FF2D46] px-6 py-2 text-sm font-semibold text-white hover:bg-[#E0243C] cursor-pointer"
                >
                  {tr('Save Character', 'চরিত্র সংরক্ষণ করুন')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
