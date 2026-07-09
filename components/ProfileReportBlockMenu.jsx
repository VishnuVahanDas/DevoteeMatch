'use client';

import { useState, useTransition, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Flag, Ban, MoreVertical, X } from 'lucide-react';

const REPORT_REASONS = [
  { value: 'FAKE_PROFILE', label: 'Fake profile' },
  { value: 'INAPPROPRIATE_CONTENT', label: 'Inappropriate content' },
  { value: 'HARASSMENT', label: 'Harassment' },
  { value: 'SPAM', label: 'Spam' },
  { value: 'OTHER', label: 'Other' },
];

function ModalShell({ title, onClose, children }) {
  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="modal-content sacred-card w-full max-w-md rounded-2xl p-6">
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

export default function ProfileReportBlockMenu({
  profileId,
  profileName,
  reportUserAction,
  blockUserAction,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState(null); // 'report' | 'block' | null
  const [reason, setReason] = useState(REPORT_REASONS[0].value);
  const [description, setDescription] = useState('');
  const [isPending, startTransition] = useTransition();
  const menuRef = useRef(null);
  const router = useRouter();

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const closeModals = () => {
    setActiveModal(null);
    setReason(REPORT_REASONS[0].value);
    setDescription('');
  };

  const handleReportSubmit = (event) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await reportUserAction(profileId, reason, description);
      if (result && result.success) {
        toast.success('Thank you. Our team will review this report.');
        closeModals();
      } else {
        toast.error((result && result.error) || 'Could not submit the report.');
      }
    });
  };

  const handleBlockConfirm = () => {
    startTransition(async () => {
      const result = await blockUserAction(profileId);
      if (result && result.success) {
        toast.success(`${profileName || 'This profile'} has been blocked.`);
        closeModals();
        router.push('/dashboard/discover');
        router.refresh();
      } else {
        toast.error((result && result.error) || 'Could not block this user.');
      }
    });
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setMenuOpen((open) => !open)}
        className="inline-flex items-center justify-center rounded-full border border-[#E8DFD0] w-10 h-10 hover:bg-[#FDF8F0]"
        aria-label="Profile options"
        aria-haspopup="menu"
        aria-expanded={menuOpen}
      >
        <MoreVertical size={16} />
      </button>

      {menuOpen ? (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-48 rounded-2xl border border-[#E8DFD0] bg-white shadow-lg overflow-hidden z-40"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              setActiveModal('report');
            }}
            className="w-full flex items-center gap-2 px-4 py-3 text-sm text-left hover:bg-[#FDF8F0]"
          >
            <Flag size={15} /> Report Profile
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              setActiveModal('block');
            }}
            className="w-full flex items-center gap-2 px-4 py-3 text-sm text-left text-[#8D1E31] hover:bg-[#FFF7F5]"
          >
            <Ban size={15} /> Block User
          </button>
        </div>
      ) : null}

      {activeModal === 'report' ? (
        <ModalShell title="Report Profile" onClose={closeModals}>
          <form onSubmit={handleReportSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Reason</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="sacred-input w-full rounded-xl px-3 py-2 text-sm"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1.5">Details (optional)</label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={1000}
                rows={4}
                placeholder="Share any details that will help our team review this report."
                className="sacred-input w-full rounded-xl px-3 py-2 text-sm resize-none"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={closeModals}
                className="px-5 py-2.5 rounded-full text-sm border border-[#E8DFD0] hover:bg-[#FDF8F0]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="sacred-button sacred-button-primary px-5 py-2.5 rounded-full text-sm font-medium disabled:opacity-60"
              >
                {isPending ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}

      {activeModal === 'block' ? (
        <ModalShell title="Block This User?" onClose={closeModals}>
          <p className="text-sm text-[#6B5B4F] leading-6">
            Blocking {profileName || 'this user'} hides your profiles from each other in Discover, cancels any ability
            to connect, and stops messaging between you both. You can undo this later from
            {' '}<span className="font-medium text-[#3E2C22]">Account Management → Blocked Users</span>.
          </p>
          <div className="flex justify-end gap-3 pt-5">
            <button
              type="button"
              onClick={closeModals}
              className="px-5 py-2.5 rounded-full text-sm border border-[#E8DFD0] hover:bg-[#FDF8F0]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleBlockConfirm}
              disabled={isPending}
              className="inline-flex items-center justify-center rounded-full bg-[#8D1E31] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#721625] disabled:opacity-60"
            >
              {isPending ? 'Blocking...' : 'Block User'}
            </button>
          </div>
        </ModalShell>
      ) : null}
    </div>
  );
}
