'use client';

import { Trash2 } from 'lucide-react';

export default function PermanentDeleteProfileForm({ profileId, profileName, deleteProfileAction }) {
  const handleSubmit = (event) => {
    const confirmed = window.confirm(
      `Permanently delete ${profileName || 'this'}'s account?\n\nThis cannot be undone. Their profile, connections, messages, and login access will be removed immediately.`
    );
    if (!confirmed) {
      event.preventDefault();
    }
  };

  return (
    <form action={deleteProfileAction} onSubmit={handleSubmit}>
      <input type="hidden" name="profileId" value={profileId} />
      <button
        type="submit"
        className="w-full inline-flex items-center justify-center gap-2 rounded-full border border-[#8D1E31] px-5 py-3 text-sm font-medium text-[#8D1E31] transition-colors hover:bg-[#FFF1F0]"
      >
        <Trash2 size={16} /> Permanent Delete
      </button>
    </form>
  );
}
