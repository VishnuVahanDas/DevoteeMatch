'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Sparkles, Search, X } from 'lucide-react';

function ModalShell({ title, onClose, children }) {
  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="modal-content sacred-card w-full max-w-lg rounded-2xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[#6B5B4F] hover:text-[#3E2C22]"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function SuggestProfileButton({
  profileId,
  profileName,
  searchUsersByContactAction,
  suggestProfileToUserAction,
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searched, setSearched] = useState(false);
  const [suggestedUserIds, setSuggestedUserIds] = useState(new Set());
  const [isSearching, startSearchTransition] = useTransition();
  const [isSuggesting, startSuggestTransition] = useTransition();

  const closeModal = () => {
    setModalOpen(false);
    setQuery('');
    setResults([]);
    setSearched(false);
  };

  const handleSearch = (event) => {
    event.preventDefault();
    startSearchTransition(async () => {
      const result = await searchUsersByContactAction(query);
      setSearched(true);
      if (result && result.success) {
        setResults(result.data.filter((u) => u.id !== profileId));
      } else {
        setResults([]);
        toast.error((result && result.error) || 'Could not search for devotees.');
      }
    });
  };

  const handleSuggest = (targetUser) => {
    startSuggestTransition(async () => {
      const result = await suggestProfileToUserAction(targetUser.id, profileId);
      if (result && result.success) {
        setSuggestedUserIds((prev) => new Set(prev).add(targetUser.id));
        toast.success(`${profileName || 'This profile'} was suggested to ${targetUser.name}.`);
      } else {
        toast.error((result && result.error) || 'Could not suggest this profile.');
      }
    });
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#C9A961] px-5 py-3 text-sm font-medium text-[#9B5B17] transition-colors hover:bg-[#FFF7E6]"
      >
        <Sparkles size={16} /> Suggest to User
      </button>

      {modalOpen ? (
        <ModalShell title={`Suggest ${profileName || 'this profile'} to a devotee`} onClose={closeModal}>
          <p className="text-sm text-[#6B5B4F] leading-6 mb-4">
            Search by mobile or email to find the devotee you want to recommend this profile to. This only adds a
            &ldquo;Recommended by Temple&rdquo; badge for them — they still need to express interest normally.
          </p>

          <form onSubmit={handleSearch} className="flex gap-2 mb-4">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="9876543210 or devotee@example.com"
              className="sacred-input flex-1 rounded-xl px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={isSearching}
              className="sacred-button sacred-button-primary inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full text-sm disabled:opacity-60"
            >
              <Search size={14} /> {isSearching ? 'Searching...' : 'Search'}
            </button>
          </form>

          <div className="max-h-80 overflow-y-auto space-y-2">
            {searched && results.length === 0 ? (
              <p className="text-sm text-[#6B5B4F] text-center py-4">No devotees found for that search.</p>
            ) : null}

            {results.map((user) => {
              const alreadySuggested = suggestedUserIds.has(user.id);
              return (
                <div
                  key={user.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E8DFD0] px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium truncate">{user.name}</div>
                    <div className="text-xs text-[#6B5B4F] truncate">{user.email} • {user.mobile || 'No mobile on file'}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSuggest(user)}
                    disabled={isSuggesting || alreadySuggested}
                    className="flex-shrink-0 inline-flex items-center gap-1.5 rounded-full border border-[#9B2335] px-3 py-1.5 text-xs font-medium text-[#9B2335] hover:bg-[#FFF0F1] disabled:opacity-60"
                  >
                    <Sparkles size={12} /> {alreadySuggested ? 'Suggested' : 'Suggest'}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end pt-4">
            <button
              type="button"
              onClick={closeModal}
              className="px-5 py-2.5 rounded-full text-sm border border-[#E8DFD0] hover:bg-[#FDF8F0]"
            >
              Done
            </button>
          </div>
        </ModalShell>
      ) : null}
    </>
  );
}
