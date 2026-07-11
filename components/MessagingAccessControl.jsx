'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { MessageSquareOff, MessageSquare, X } from 'lucide-react';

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

export default function MessagingAccessControl({
  profileId,
  profileName,
  messagingDisabled,
  messagingDisabledReason,
  messagingDisabledAt,
  setMessagingEnabledAction,
}) {
  const [disabled, setDisabled] = useState(messagingDisabled);
  const [reasonOnRecord, setReasonOnRecord] = useState(messagingDisabledReason);
  const [dateOnRecord, setDateOnRecord] = useState(messagingDisabledAt);
  const [modalOpen, setModalOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const closeModal = () => {
    setModalOpen(false);
    setReason('');
  };

  const handleDisableSubmit = (event) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await setMessagingEnabledAction(profileId, false, reason);
      if (result && result.success) {
        setDisabled(true);
        setReasonOnRecord(reason.trim() || null);
        setDateOnRecord(new Date().toISOString());
        toast.success(`Messaging disabled for ${profileName || 'this profile'}.`);
        closeModal();
        router.refresh();
      } else {
        toast.error((result && result.error) || 'Could not disable messaging.');
      }
    });
  };

  const handleEnable = () => {
    startTransition(async () => {
      const result = await setMessagingEnabledAction(profileId, true);
      if (result && result.success) {
        setDisabled(false);
        setReasonOnRecord(null);
        setDateOnRecord(null);
        toast.success(`Messaging re-enabled for ${profileName || 'this profile'}.`);
        router.refresh();
      } else {
        toast.error((result && result.error) || 'Could not re-enable messaging.');
      }
    });
  };

  return (
    <div>
      <div className="mb-2 text-xs">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold uppercase tracking-[1.2px] ${disabled ? 'bg-[#FFF1F0] text-[#8D1E31]' : 'bg-emerald-50 text-emerald-900'}`}>
          {disabled ? <MessageSquareOff size={12} /> : <MessageSquare size={12} />}
          Messaging {disabled ? 'Disabled' : 'Enabled'}
        </span>
        {disabled && reasonOnRecord ? (
          <p className="mt-1.5 text-[#6B5B4F]">Reason: {reasonOnRecord}</p>
        ) : null}
        {disabled && dateOnRecord ? (
          <p className="text-[#6B5B4F]/70">
            Since {new Date(dateOnRecord).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </p>
        ) : null}
      </div>

      {disabled ? (
        <button
          type="button"
          onClick={handleEnable}
          disabled={isPending}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-emerald-700 px-5 py-3 text-sm font-medium text-emerald-900 transition-colors hover:bg-emerald-50 disabled:opacity-60"
        >
          <MessageSquare size={16} /> {isPending ? 'Enabling...' : 'Enable Messaging'}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#8D1E31] px-5 py-3 text-sm font-medium text-[#8D1E31] transition-colors hover:bg-[#FFF1F0]"
        >
          <MessageSquareOff size={16} /> Disable Messaging
        </button>
      )}

      {modalOpen ? (
        <ModalShell title="Disable Messaging?" onClose={closeModal}>
          <p className="text-sm text-[#6B5B4F] leading-6 mb-4">
            {profileName || 'This user'} will no longer be able to send or receive messages. Their verification
            status, Discover visibility, and connections are unaffected.
          </p>
          <form onSubmit={handleDisableSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1.5">Reason (optional, for internal records)</label>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={500}
                rows={3}
                placeholder="e.g. Under investigation for reported behavior"
                className="sacred-input w-full rounded-xl px-3 py-2 text-sm resize-none"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={closeModal}
                className="px-5 py-2.5 rounded-full text-sm border border-[#E8DFD0] hover:bg-[#FDF8F0]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex items-center justify-center rounded-full bg-[#8D1E31] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#721625] disabled:opacity-60"
              >
                {isPending ? 'Disabling...' : 'Disable Messaging'}
              </button>
            </div>
          </form>
        </ModalShell>
      ) : null}
    </div>
  );
}
