/* Unread counts per project from GET /chat/inbox (backend CH-004), kept live over the socket. */
import { useCallback, useEffect, useState } from 'react';
import { chatService, onChatRead, onNotification, type ChatInbox } from '../services';

const EMPTY: ChatInbox = { unreadByProject: {}, totalUnread: 0 };

export function useChatInbox(enabled = true) {
  const [inbox, setInbox] = useState<ChatInbox>(EMPTY);

  const reload = useCallback(() => {
    chatService.getInbox().then(setInbox, () => undefined);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    reload();
    // A new message for this client creates or updates a "messages" notification.
    const stopNotify = onNotification((e) => {
      if (e.category === 'messages') reload();
    });
    // Read on another device (or in this tab's open thread).
    const stopRead = onChatRead((e) => {
      if (e.channel !== 'client') return;
      setInbox((prev) => {
        const unreadByProject = { ...prev.unreadByProject, [e.projectId]: e.unreadCount };
        const totalUnread = Object.values(unreadByProject).reduce((n, c) => n + c, 0);
        return { unreadByProject, totalUnread };
      });
    });
    return () => {
      stopNotify();
      stopRead();
    };
  }, [enabled, reload]);

  return { ...inbox, reload };
}
