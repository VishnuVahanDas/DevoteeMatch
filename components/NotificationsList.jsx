'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Bell, ArrowRight } from 'lucide-react';

function formatDate(date) {
  const d = new Date(date);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function NotificationRow({ notification, markNotificationReadAction }) {
  const [isRead, setIsRead] = useState(notification.isRead);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  const handleInteract = () => {
    if (isRead) return;
    startTransition(async () => {
      const result = await markNotificationReadAction(notification.id);
      if (result && result.success) {
        setIsRead(true);
        router.refresh();
      }
    });
  };

  const body = (
    <div
      onClick={handleInteract}
      className={`sacred-card p-5 rounded-2xl flex items-start gap-4 transition-colors ${
        notification.href ? 'cursor-pointer hover:bg-[#FDF8F0]' : ''
      } ${isRead ? '' : 'border-[#C9A961]/50 bg-[#FFFBF2]'}`}
    >
      <div
        className={`mt-0.5 flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center ${
          isRead ? 'bg-[#F3ECE0] text-[#6B5B4F]' : 'bg-[#FFF0F1] text-[#9B2335]'
        }`}
      >
        <Bell size={15} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="font-medium text-sm truncate">{notification.title}</div>
          {!isRead ? <span className="w-2 h-2 rounded-full bg-[#9B2335] flex-shrink-0" aria-label="Unread" /> : null}
        </div>
        <p className="text-sm text-[#6B5B4F] mt-1 leading-relaxed">{notification.body}</p>
        <div className="text-xs text-[#6B5B4F]/70 mt-2">{formatDate(notification.createdAt)}</div>
      </div>
      {notification.href ? <ArrowRight size={16} className="text-[#9B2335] mt-2 flex-shrink-0" /> : null}
    </div>
  );

  if (notification.href) {
    return (
      <Link href={notification.href} onClick={handleInteract} className="block" aria-disabled={isPending}>
        {body}
      </Link>
    );
  }

  return body;
}

export default function NotificationsList({ notifications = [], markNotificationReadAction }) {
  if (notifications.length === 0) {
    return (
      <div className="sacred-card p-8 rounded-2xl text-center flex flex-col items-center gap-2">
        <Bell size={20} className="text-[#9B2335]" />
        <p className="text-[#6B5B4F]">No notifications yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {notifications.map((notification) => (
        <NotificationRow
          key={notification.id}
          notification={notification}
          markNotificationReadAction={markNotificationReadAction}
        />
      ))}
    </div>
  );
}
