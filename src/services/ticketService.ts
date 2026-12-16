/* Support tickets. */
import type { SupportTicket } from '../types';
import { apiClient } from './apiClient';
import { mapTicket } from './mappers';
import type { ApiPublicContactPayload, ApiTicket, CreateTicketPayload } from './types';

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

  async submitPublicContact(payload: ApiPublicContactPayload): Promise<{ reference: string }> {
    return apiClient.post<{ reference: string }>('/contact', payload, { auth: false });
  },

  async get(id: string): Promise<SupportTicket> {
    return mapTicket(await apiClient.get<ApiTicket>(`/tickets/${encodeURIComponent(id)}`));
  },
};
