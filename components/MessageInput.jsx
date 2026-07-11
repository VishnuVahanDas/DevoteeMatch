'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { sendMessage } from '@/lib/actions';
import { Button } from '@/components/ui/Button';
import { toast } from 'sonner';

export default function MessageInput({ connectionId, messagingDisabled }) {
  const [content, setContent] = useState('');
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  if (messagingDisabled) {
    return (
      <div className="p-4 border-t border-[#E8DFD0] bg-[#FFF7F5] text-sm text-[#8D1E31] text-center">
        Messaging is currently disabled for your account
      </div>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!content.trim()) return;

    const messageToSend = content.trim();
    setContent(''); // Optimistic clear

    startTransition(async () => {
      const result = await sendMessage(connectionId, messageToSend);
      
      if (!result.success) {
        // If failed, restore the message
        setContent(messageToSend);
        toast.error(result.error || 'Failed to send message');
      }
      // Refresh for sidebar last-message update etc. The WS will push the message to thread in real-time.
      router.refresh();
    });
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 border-t border-[#E8DFD0] bg-white flex gap-2">
      <input 
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="Write a message with sincerity..." 
        data-testid="message-input"
        className="sacred-input flex-1 rounded-full px-4 py-2 text-sm" 
        disabled={isPending}
        required 
      />
      <Button 
        type="submit" 
        variant="primary" 
        data-testid="send-message"
        disabled={isPending || !content.trim()}
        className="px-6 rounded-full text-sm"
      >
        {isPending ? 'Sending...' : 'Send'}
      </Button>
    </form>
  );
}
