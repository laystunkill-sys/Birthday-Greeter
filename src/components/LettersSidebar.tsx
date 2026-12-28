import React, { useState } from 'react';
import {
  Check,
  Copy,
  PanelLeftClose,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildLetterShareUrl,
  OwnerLetterSummary,
} from '../firebase/keepsakeService';

interface LettersSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  letters: OwnerLetterSummary[];
  activeLetterId: string;
  isLoading: boolean;
  isCreating: boolean;
  onSelectLetter: (letterId: string) => void;
  onCreateLetter: (recipientName: string, birthdayDate: string) => Promise<void>;
  onDeleteLetter: (letterId: string) => Promise<void>;
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const temp = document.createElement('textarea');
      temp.value = text;
      temp.setAttribute('readonly', '');
      temp.style.position = 'fixed';
      temp.style.opacity = '0';
      document.body.appendChild(temp);
      temp.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(temp);
      return ok;
    } catch {
      return false;
    }
  }
}

export const LettersSidebar: React.FC<LettersSidebarProps> = ({
  isOpen,
  onClose,
  letters,
  activeLetterId,
  isLoading,
  isCreating,
  onSelectLetter,
  onCreateLetter,
  onDeleteLetter,
}) => {
  const [showNewForm, setShowNewForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDate, setNewDate] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmitNew = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setFormError("Please enter your friend's name.");
      return;
    }
    setFormError(null);
    try {
      await onCreateLetter(trimmed, newDate.trim());
      setNewName('');
      setNewDate('');
      setShowNewForm(false);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Could not create new letter. Please try again.'
      );
    }
  };

  const handleCopy = async (e: React.MouseEvent, letterId: string) => {
    e.stopPropagation();
    const url = buildLetterShareUrl(letterId);
    const ok = await copyTextSafely(url);
    if (ok) {
      setCopiedId(letterId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === letterId ? null : prev));
      }, 2200);
    }
  };

  const handleConfirmDelete = async (e: React.MouseEvent, letterId: string) => {
    e.stopPropagation();
    setDeletingId(letterId);
    try {
      await onDeleteLetter(letterId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      {/* Light backdrop on smaller screens so closing feels effortless */}
      <div
        className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[1px] lg:bg-black/20"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="navigation"
        aria-label="Your created birthday letters"
        className="fixed top-0 left-0 bottom-0 z-50 w-[308px] max-w-[88vw] bg-[#FCFBF8] text-[#1C1917] shadow-2xl border-r border-[#1C1917]/10 flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1C1917]/10 bg-white flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold leading-tight">Your Letters</h2>
            <p className="text-[11px] text-[#78716C] mt-0.5">
              {letters.length} saved · unique link each
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide letters sidebar"
            title="Hide sidebar"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-[#78716C] hover:text-[#1C1917] hover:bg-[#F3F1EC] cursor-pointer shrink-0"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        </div>

        {/* + New Letter CTA / Inline Form */}
        <div className="p-4 border-b border-[#1C1917]/10 bg-[#FCFBF8]">
          {!showNewForm ? (
            <button
              type="button"
              onClick={() => {
                setShowNewForm(true);
                setFormError(null);
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-[#C83E4D] hover:bg-[#AE303E] text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              New Letter for Someone Else
            </button>
          ) : (
            <form onSubmit={(e) => void handleSubmitNew(e)} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#1C1917]">New separate letter</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowNewForm(false);
                    setFormError(null);
                  }}
                  aria-label="Cancel new letter"
                  className="p-1 rounded text-[#78716C] hover:text-[#1C1917] hover:bg-[#F3F1EC] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                autoFocus
                maxLength={80}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Friend's name (e.g. Maya)"
                className="w-full px-3 py-2 text-xs bg-white border border-[#1C1917]/15 rounded-lg focus:outline-none focus:border-[#C83E4D]"
              />
              <input
                type="text"
                maxLength={60}
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                placeholder="Birthday date (optional)"
                className="w-full px-3 py-2 text-xs bg-white border border-[#1C1917]/15 rounded-lg focus:outline-none focus:border-[#C83E4D]"
              />
              {formError && (
                <p className="text-[11px] text-[#C83E4D]">{formError}</p>
              )}
              <button
                type="submit"
                disabled={isCreating}
                className="w-full py-2 px-3 rounded-lg bg-[#1C1917] hover:bg-[#332E2B] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
              >
                {isCreating ? 'Creating…' : 'Create & Open New Letter'}
              </button>
            </form>
          )}
        </div>

        {/* Saved Letters List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {isLoading ? (
            <p className="text-xs text-[#78716C] text-center py-6">Loading your letters…</p>
          ) : letters.length === 0 ? (
            <p className="text-xs text-[#78716C] text-center py-6 px-3">
              Your created letters will appear here with their own unique links.
            </p>
          ) : (
            letters.map((item) => {
              const isActive = item.letterId === activeLetterId;
              const isConfirming = confirmDeleteId === item.letterId;
              const isDeleting = deletingId === item.letterId;

              return (
                <div
                  key={item.letterId}
                  onClick={() => onSelectLetter(item.letterId)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectLetter(item.letterId);
                    }
                  }}
                  className={`p-3 rounded-xl border transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-white border-[#C83E4D] shadow-xs'
                      : 'bg-white/70 border-[#1C1917]/10 hover:bg-white hover:border-[#1C1917]/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {isActive && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-[#C83E4D] shrink-0"
                            aria-hidden="true"
                          />
                        )}
                        <p className="font-display text-sm font-semibold text-[#1C1917] truncate">
                          {item.recipientName || 'Untitled'}
                        </p>
                      </div>
                      {item.birthdayDate && (
                        <p className="text-[11px] text-[#78716C] truncate mt-0.5">
                          {item.birthdayDate}
                        </p>
                      )}
                    </div>
                  </div>

                  <p className="mt-1.5 text-[10px] font-mono text-[#78716C] truncate bg-[#F3F1EC] px-2 py-1 rounded">
                    ?letter={item.letterId}
                  </p>

                  {isConfirming ? (
                    <div
                      className="mt-2.5 flex items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-[11px] text-[#C83E4D] font-medium">
                        Delete this letter?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded text-[11px] text-[#57534E] hover:bg-[#F3F1EC] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={(e) => void handleConfirmDelete(e, item.letterId)}
                          className="px-2 py-1 rounded text-[11px] bg-[#C83E4D] text-white hover:bg-[#AE303E] cursor-pointer disabled:opacity-60"
                        >
                          {isDeleting ? 'Deleting…' : 'Delete'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2.5 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={(e) => void handleCopy(e, item.letterId)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-[#1C1917] hover:bg-[#F3F1EC] transition-colors cursor-pointer"
                      >
                        {copiedId === item.letterId ? (
                          <>
                            <Check className="w-3 h-3 text-[#C83E4D]" />
                            <span className="text-[#C83E4D]">Link copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-[#78716C]" />
                            <span>Copy unique link</span>
                          </>
                        )}
                      </button>

                      {letters.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(item.letterId);
                          }}
                          aria-label={`Delete letter for ${item.recipientName}`}
                          title="Delete letter"
                          className="p-1.5 rounded-md text-[#78716C] hover:text-[#C83E4D] hover:bg-[#C83E4D]/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#1C1917]/10 bg-white">
          <p className="text-[11px] text-[#78716C] leading-snug">
            Each letter keeps its own words, photos, song, and link — editing one never changes another.
          </p>
        </div>
      </aside>
    </>
  );
};
