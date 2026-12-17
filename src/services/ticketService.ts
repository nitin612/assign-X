/* Support tickets. */
import type { SupportTicket } from '../types';
import { apiClient } from './apiClient';
import { mapTicket } from './mappers';
import type { ApiPublicContactPayload, ApiPublicContactResponse, ApiTicket, CreateTicketPayload } from './types';

/** Same limits the backend enforces, checked before sending. */
export const TICKET_LIMITS = { subjectMin: 5, descriptionMin: 10 } as const;

export const ticketService = {
  async list(): Promise<SupportTicket[]> {
    const res = await apiClient.get<ApiTicket[]>('/tickets');
    return Array.isArray(res) ? res.map(mapTicket) : [];
  },

  async create(payload: CreateTicketPayload): Promise<SupportTicket> {
    const res = await apiClient.post<{ ticket: ApiTicket }>('/tickets', payload);
    return mapTicket(res.ticket);
  },

  /** SUP-002 `POST /public/contact` (not built yet). Returns a readable reference such as SUP-000124. */
  async submitPublicContact(payload: ApiPublicContactPayload, attachment?: File | null): Promise<ApiPublicContactResponse> {
    if (!attachment) return apiClient.post<ApiPublicContactResponse>('/public/contact', payload);
    // The ticket accepts multipart with the same field names plus one `attachment` file.
    const form = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (value !== null && value !== undefined) form.append(key, String(value));
    });
    form.append('attachment', attachment);
    return apiClient.post<ApiPublicContactResponse>('/public/contact', form);
  },

  async get(id: string): Promise<SupportTicket> {
    return mapTicket(await apiClient.get<ApiTicket>(`/tickets/${encodeURIComponent(id)}`));
  },
};
