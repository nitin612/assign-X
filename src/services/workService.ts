/* Work requests, PRD submission, drafts, and project lifecycle actions. */
import type { Category, Project, ProjectAttachment } from '../types';
import { apiClient } from './apiClient';
import { ATTACHMENT_LIMITS } from '../lib/attachments';
import { FALLBACK_CATEGORIES, mapCategory, mapProject, mapProjectAttachment } from './mappers';
import type {
  ApiCategoryCard,
  ApiPaymentIntentResponse,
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
}

export interface QuickCreatePayload {
  outcomeDescription: string;
  category?: ApiWorkCategory;
  timelineType?: 'asap' | 'deadline' | 'flexible';
  deadlineDate?: string;
}

export const MAX_ATTACHMENT_BYTES = ATTACHMENT_LIMITS.maxFileBytes;

export const workService = {
  async getTemplates(): Promise<PromptTemplate[]> {
    const res = await apiClient.get<ApiPromptTemplate[]>('/work/templates', { auth: false });
    return (Array.isArray(res) ? res : []).map(({ icon, title, category, prompt, details }) => ({
      icon,
      title,
      category,
      prompt,
      details,
    }));
  },

  /** Category labels from the backend or PRD config fallback. */
  async getCategories(): Promise<Category[]> {
    try {
      const res = await apiClient.get<ApiCategoryCard[]>('/work/categories', { auth: false });
      const mapped = (Array.isArray(res) ? res : []).map(mapCategory).filter((c): c is Category => c !== null);
      return mapped.length ? FALLBACK_CATEGORIES : FALLBACK_CATEGORIES;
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

  async createWorkRequest(payload: CreateWorkRequestPayload, idempotencyKey?: string): Promise<Project> {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;
    return mapProject(await apiClient.post<ApiProject>('/work/requests', payload, { headers }));
  },

  async quickCreate(payload: QuickCreatePayload, idempotencyKey?: string): Promise<Project> {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;
    const res = await apiClient.post<{ project: ApiProject }>('/work/requests/quick', payload, { headers });
    return mapProject(res.project);
  },

  /** Request or project by id. */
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

  /* ---------- PRD Project Lifecycle Endpoints (blocked until backend tickets land) ---------- */

  async listProjects(params?: { status?: string; search?: string; page?: number; limit?: number }): Promise<{
    projects: Project[];
    total: number;
    page: number;
    limit: number;
  }> {
    const q = new URLSearchParams();
    if (params?.status && params.status !== 'all') q.set('status', params.status);
    if (params?.search) q.set('search', params.search);
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const suffix = q.toString() ? `?${q.toString()}` : '';
    const res = await apiClient.get<{ projects: ApiProject[]; total?: number; page?: number; limit?: number }>(`/projects${suffix}`);
    const list = Array.isArray(res?.projects) ? res.projects.map(mapProject) : [];
    return {
      projects: list,
      total: typeof res?.total === 'number' ? res.total : list.length,
      page: typeof res?.page === 'number' ? res.page : params?.page ?? 1,
      limit: typeof res?.limit === 'number' ? res.limit : params?.limit ?? 10,
    };
  },

  async cancelProject(projectId: string): Promise<Project> {
    return mapProject(await apiClient.post<ApiProject>(`/projects/${encodeURIComponent(projectId)}/cancel`));
  },

  async createPaymentIntent(
    projectId: string,
    opts?: { applyCredits?: boolean; gstin?: string; idempotencyKey?: string },
  ): Promise<ApiPaymentIntentResponse> {
    const headers = opts?.idempotencyKey ? { 'Idempotency-Key': opts.idempotencyKey } : undefined;
    return apiClient.post<ApiPaymentIntentResponse>(
      `/projects/${encodeURIComponent(projectId)}/payment-intent`,
      {
        applyCredits: Boolean(opts?.applyCredits),
        ...(opts?.gstin ? { gstin: opts.gstin } : {}),
      },
      { headers },
    );
  },

  async approveDelivery(projectId: string): Promise<Project> {
    return mapProject(await apiClient.post<ApiProject>(`/projects/${encodeURIComponent(projectId)}/approve`));
  },

  async requestRevision(projectId: string, body: string, attachmentIds: string[] = []): Promise<Project> {
    return mapProject(
      await apiClient.post<ApiProject>(`/projects/${encodeURIComponent(projectId)}/revision`, {
        body,
        attachmentIds,
      }),
    );
  },

  async raiseFlag(projectId: string, reason: string, detail: string): Promise<{ flagCount: number }> {
    return apiClient.post<{ flagCount: number }>(`/projects/${encodeURIComponent(projectId)}/flag`, {
      reason,
      detail,
    });
  },

  async rateProject(
    projectId: string,
    payload: { coordinatorStars?: number; expertRatings?: { expertLabel: string; stars: number }[] },
  ): Promise<void> {
    await apiClient.post(`/projects/${encodeURIComponent(projectId)}/rate`, payload);
  },
};
