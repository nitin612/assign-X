/* Work requests: create flow, drafts and request detail (legacy /work/* routes, the only ones today). */
import type { Category, Project, ProjectAttachment } from '../types';
import { apiClient } from './apiClient';
import { rupeesToPaise, type BudgetFields } from '../lib/budget';
import { FALLBACK_CATEGORIES, mapCategory, mapProject, mapProjectAttachment } from './mappers';
import type {
  ApiCategoryCard,
  ApiProject,
  ApiPromptTemplate,
  ApiUploadedFile,
  ApiWorkCategory,
  AttachmentInput,
  CreateWorkRequestPayload,
  UpdateDraftPayload,
} from './types';

export interface PromptTemplate {
  icon: string;
  title: string;
  category: string;
  prompt: string;
  details: string;
  /** Typical budget in paise, if the backend gave one. */
  budgetMinor?: number;
}

/** Body of POST /work/requests/quick for a signed-in client (the guest password path is not used). */
export interface QuickCreatePayload extends Partial<BudgetFields> {
  outcomeDescription: string;
  category?: ApiWorkCategory;
  timelineType?: 'asap' | 'deadline' | 'flexible';
  deadlineDate?: string;
}

/** Same limit the chat upload uses; the work upload has none server-side yet. */
export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;

export const workService = {
  async getTemplates(): Promise<PromptTemplate[]> {
    const res = await apiClient.get<ApiPromptTemplate[]>('/work/templates', { auth: false });
    return (Array.isArray(res) ? res : []).map(({ icon, title, category, prompt, details, budget }) => ({
      icon,
      title,
      category,
      prompt,
      details,
      budgetMinor: typeof budget === 'number' && budget > 0 ? rupeesToPaise(budget) : undefined,
    }));
  },

  /** Category labels from the backend. Falls back to the built-in list if the call fails. */
  async getCategories(): Promise<Category[]> {
    try {
      const res = await apiClient.get<ApiCategoryCard[]>('/work/categories', { auth: false });
      const mapped = (Array.isArray(res) ? res : []).map(mapCategory).filter((c): c is Category => c !== null);
      return mapped.length ? mapped : FALLBACK_CATEGORIES;
    } catch {
      return FALLBACK_CATEGORIES;
    }
  },

  /** Uploads one file. `input` is what POST /work/requests expects back, with the server's own fileUrl. */
  async uploadAttachment(file: File): Promise<{ attachment: ProjectAttachment; input: AttachmentInput }> {
    const res = await apiClient.upload<ApiUploadedFile>('/work/attachments/upload', file);
    return {
      attachment: mapProjectAttachment(res),
      input: { fileName: res.fileName, fileUrl: res.fileUrl, fileType: res.fileType, fileSize: res.fileSize },
    };
  },

  async createWorkRequest(payload: CreateWorkRequestPayload): Promise<Project> {
    return mapProject(await apiClient.post<ApiProject>('/work/requests', payload));
  },

  async quickCreate(payload: QuickCreatePayload): Promise<Project> {
    const res = await apiClient.post<{ project: ApiProject }>('/work/requests/quick', payload);
    return mapProject(res.project);
  },

  /** Request or project by id. Only the owner (or staff) can read it. Lookup by project code fails on the backend today (BACKEND-GAPS 4.10). */
  async getWorkRequest(idOrCode: string): Promise<Project> {
    return mapProject(await apiClient.get<ApiProject>(`/work/requests/${encodeURIComponent(idOrCode)}`));
  },

  async getDrafts(): Promise<Project[]> {
    const res = await apiClient.get<ApiProject[]>('/work/drafts');
    return (Array.isArray(res) ? res : []).map(mapProject);
  },

  async updateDraft(id: string, payload: UpdateDraftPayload): Promise<Project> {
    return mapProject(await apiClient.put<ApiProject>(`/work/drafts/${encodeURIComponent(id)}`, payload));
  },

  async deleteDraft(id: string): Promise<void> {
    await apiClient.delete(`/work/drafts/${encodeURIComponent(id)}`);
  },
};
