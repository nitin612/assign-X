/* Project chat over REST. Clients only ever get the client channel. */
import type { ChatAttachment, ChatMessage } from '../types';
import { apiClient } from './apiClient';
import { mapChatMessage } from './mappers';
import type { ApiChatAttachment, ApiChatBlockedReason, ApiChatInbox, ApiChatMessage, ApiChatMeta, ApiMessagePage } from './types';

import { ATTACHMENT_LIMITS } from '../lib/attachments';

export const CHAT_LIMITS = {
  maxBodyLength: 4000,
  maxAttachments: ATTACHMENT_LIMITS.maxFiles,
  maxAttachmentBytes: ATTACHMENT_LIMITS.maxFileBytes,
  maxTotalAttachmentBytes: ATTACHMENT_LIMITS.maxTotalBytes,
  pageSize: 50,
} as const;

export interface ChatMeta {
  projectId: string;
  projectCode: string;
  title: string;
  canSend: boolean;
  readOnly: boolean;
  /** Why sending is off; null when the client can send */
  blockedReason: ApiChatBlockedReason | null;
}

/** Unread messages per project, for the dashboard dots */
export interface ChatInbox {
  unreadByProject: Record<string, number>;
  totalUnread: number;
}

export interface MessagePage {
  messages: ChatMessage[];
  hasMore: boolean;
  nextCursor: string | null;
  canSend: boolean;
}

const base = (projectId: string) => `/projects/${encodeURIComponent(projectId)}`;

/** Letters, digits, _ and - only, 64 max: what the backend accepts for safe retries. */
export function newClientMessageId(): string {
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `cm_${rand.replace(/[^A-Za-z0-9_-]/g, '')}`.slice(0, 64);
}

export const chatService = {
  async getMeta(projectId: string): Promise<ChatMeta> {
    const res = await apiClient.get<ApiChatMeta>(`${base(projectId)}/chat`);
    return {
      projectId: res.projectId,
      projectCode: res.projectCode,
      title: res.title,
      readOnly: res.readOnly,
      canSend: Boolean(res.channels?.client?.canSend) && !res.readOnly,
      blockedReason: res.channels?.client?.blockedReason ?? (res.readOnly ? 'read_only' : null),
    };
  },

  /** Newest page first call; pass `before` (a message id) to load older history. */
  async listMessages(projectId: string, before?: string): Promise<MessagePage> {
    const q = new URLSearchParams({ limit: String(CHAT_LIMITS.pageSize) });
    if (before) q.set('before', before);
    const res = await apiClient.get<ApiMessagePage>(`${base(projectId)}/messages?${q.toString()}`);
    return {
      messages: (res.messages ?? []).map(mapChatMessage),
      hasMore: Boolean(res.hasMore),
      nextCursor: res.nextCursor ?? null,
      canSend: Boolean(res.canSend) && !res.readOnly,
    };
  },

  /** Resending with the same clientMessageId returns the original message instead of a duplicate. */
  async sendMessage(projectId: string, body: string, clientMessageId: string, attachmentIds: string[] = []): Promise<ChatMessage> {
    const payload: { body: string; clientMessageId: string; attachmentIds?: string[] } = { body, clientMessageId };
    if (attachmentIds.length) payload.attachmentIds = attachmentIds;
    return mapChatMessage(await apiClient.post<ApiChatMessage>(`${base(projectId)}/messages`, payload));
  },

  async uploadAttachment(projectId: string, file: File): Promise<ChatAttachment> {
    const res = await apiClient.upload<ApiChatAttachment>(`${base(projectId)}/chat/attachments`, file);
    return { id: res.id, name: res.fileName, type: res.fileType, sizeBytes: res.fileSize };
  },

  /** Unread counts for every project the client can chat in. */
  async getInbox(): Promise<ChatInbox> {
    const res = await apiClient.get<ApiChatInbox>('/chat/inbox');
    const unreadByProject: Record<string, number> = {};
    for (const item of res.items ?? []) {
      if (item.channel !== 'client') continue;
      unreadByProject[item.projectId] = item.unreadCount ?? 0;
    }
    return { unreadByProject, totalUnread: Object.values(unreadByProject).reduce((n, c) => n + c, 0) };
  },

  /** Moves the private read marker forward. Nobody else is told. */
  async markRead(projectId: string, lastReadMessageId: string): Promise<void> {
    await apiClient.post(`${base(projectId)}/chat/read`, { channel: 'client', lastReadMessageId });
  },

  /** Authenticated download; returns a Blob the caller can save. */
  async downloadAttachment(projectId: string, attachmentId: string): Promise<Blob> {
    return apiClient.download(`${base(projectId)}/chat/attachments/${encodeURIComponent(attachmentId)}`);
  },
};
