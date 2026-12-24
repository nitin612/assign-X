/* Work requests, PRD submission, drafts, and project lifecycle actions. */
import type { Category, Project, ProjectAttachment } from '../types';
import { ApiError, apiClient } from './apiClient';
import { ATTACHMENT_LIMITS } from '../lib/attachments';
import {
  FALLBACK_CATEGORIES,
  mapClientProject,
  mapProject,
  mapProjectAttachment,
  mapProjectListItem,
} from './mappers';
import { mapCategoryCatalog, mapPaymentIntentResponse, toPaymentIntentRequest } from './backendAdapters';
import { env } from '../lib/env';
import type {
  ApiApproveResponse,
  ApiCancelResponse,
  ApiChangeRequestResponse,
  ApiClientProject,
  ApiFlagReason,
  ApiFlagResponse,
  ApiInvoiceResponse,
  ApiPaymentIntentBody,
  ApiPaymentIntentResponse,
  ApiPaymentStatusResponse,
  ApiProject,
  ApiProjectFiles,
  ApiProjectListFilter,
  ApiProjectListResponse,
  ApiPromptTemplate,
  ApiRatingBody,
  ApiRevisionResponse,
  ApiSignedUrl,
  ApiUploadedFile,
  ApiViewerResponse,
  ApiWorkCategory,
  AttachmentInput,
  CreateWorkRequestPayload,
  UpdateDraftPayload,
} from './types';

export interface ProjectListPage {
  items: Project[];
  /** Rows the app could not read. They are left out instead of breaking the list. */
  skipped: number;
  attention: { quotesAwaitingPayment: number; deliveriesAwaitingApproval: number };
  total: number;
  page: number;
  pageSize: number;
}

/** Set once `GET /projects/:id` answers "route missing", so later loads go straight to today's endpoint. */
let prj003Missing = false;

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

  /**
   * SUB-001 `GET /config/categories` (public). Server order, names and expert labels; icons, colours and
   * the legacy enum come from src/config/prdCategories.ts. Never throws: demo builds, a failed request or
   * an unreadable answer all keep the static PRD list. The old `GET /work/categories` is not called.
   */
  async getCategories(): Promise<Category[]> {
    if (env.demoMode) return FALLBACK_CATEGORIES;
    try {
      const res = await apiClient.get<unknown>('/config/categories', { auth: false, timeoutMs: 10_000 });
      return mapCategoryCatalog(res) ?? FALLBACK_CATEGORIES;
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

  /** Today's `GET /work/requests/:idOrCode` (be work.controller.ts:143). */
  async getWorkRequest(idOrCode: string): Promise<Project> {
    return mapProject(await apiClient.get<ApiProject>(`/work/requests/${encodeURIComponent(idOrCode)}`));
  },

  /**
   * Client project detail. PRJ-003 `GET /projects/:idOrCode` when the backend has it;
   * until then the route is missing (404 "Cannot GET"), and today's `/work/requests/:id` is used.
   */
  async getProject(idOrCode: string): Promise<Project> {
    if (!prj003Missing) {
      try {
        return mapClientProject(await apiClient.get<ApiClientProject>(`/projects/${encodeURIComponent(idOrCode)}`));
      } catch (err) {
        if (!(err instanceof ApiError && err.isNotConnected)) throw err;
        prj003Missing = true;
      }
    }
    return workService.getWorkRequest(idOrCode);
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

  /* ---------- Client project lifecycle (ticket contracts; none of these exist at backend 546768d) ---------- */

  /** PRJ-002 `GET /projects?filter=&q=&page=&pageSize=`. One bad item never breaks the list. */
  async listProjects(params: { filter?: ApiProjectListFilter; q?: string; page?: number; pageSize?: number } = {}): Promise<ProjectListPage> {
    const query = new URLSearchParams();
    if (params.filter && params.filter !== 'all') query.set('filter', params.filter);
    if (params.q) query.set('q', params.q.slice(0, 100));
    query.set('page', String(params.page ?? 1));
    query.set('pageSize', String(params.pageSize ?? 10));
    const res = await apiClient.get<ApiProjectListResponse>(`/projects?${query.toString()}`);
    const items: Project[] = [];
    let skipped = 0;
    for (const raw of Array.isArray(res?.items) ? res.items : []) {
      try {
        if (!raw || typeof raw.id !== 'string') throw new Error('bad row');
        items.push(mapProjectListItem(raw));
      } catch {
        skipped += 1;
      }
    }
    return {
      items,
      skipped,
      attention: {
        quotesAwaitingPayment: Number(res?.attention?.quotesAwaitingPayment) || 0,
        deliveriesAwaitingApproval: Number(res?.attention?.deliveriesAwaitingApproval) || 0,
      },
      total: typeof res?.total === 'number' ? res.total : items.length,
      page: typeof res?.page === 'number' ? res.page : params.page ?? 1,
      pageSize: typeof res?.pageSize === 'number' ? res.pageSize : params.pageSize ?? 10,
    };
  },

  /** PRJ-004. The response is partial (`{ id, status, statusLabel, cancelledAt }`), so callers merge it. */
  async cancelProject(projectId: string): Promise<ApiCancelResponse> {
    return apiClient.post<ApiCancelResponse>(`/projects/${encodeURIComponent(projectId)}/cancel`, {});
  },

  /**
   * PAY-001 / PAY-07. Order values are computed by the server; the body never carries an amount.
   * Sends only `{ applyCredits, businessGstin? }` (anything else is a 400 on the backend) and maps the
   * backend's flat answer to `{ razorpay, breakdown }`. Null when the answer cannot start a checkout.
   */
  async createPaymentIntent(projectId: string, body: ApiPaymentIntentBody, idempotencyKey: string): Promise<ApiPaymentIntentResponse | null> {
    const res = await apiClient.post<unknown>(
      `/projects/${encodeURIComponent(projectId)}/payment-intent`,
      toPaymentIntentRequest(body),
      { headers: { 'Idempotency-Key': idempotencyKey } },
    );
    return mapPaymentIntentResponse(res);
  },

  /** PAY-004 status poll. */
  async getPaymentStatus(projectId: string, orderId: string): Promise<ApiPaymentStatusResponse> {
    return apiClient.get<ApiPaymentStatusResponse>(
      `/projects/${encodeURIComponent(projectId)}/payment-status?orderId=${encodeURIComponent(orderId)}`,
    );
  },

  /** PAY-004 client report of checkout success. Never changes the project status. */
  async reportPaymentSuccess(projectId: string, orderId: string, report: { razorpayPaymentId: string; razorpaySignature: string }): Promise<void> {
    await apiClient.post(
      `/projects/${encodeURIComponent(projectId)}/payment-intent/${encodeURIComponent(orderId)}/client-confirmation`,
      report,
    );
  },

  /** PAY-003. JSON with a short-lived signed PDF URL. */
  async getInvoice(projectId: string): Promise<ApiInvoiceResponse> {
    return apiClient.get<ApiInvoiceResponse>(`/projects/${encodeURIComponent(projectId)}/invoice`);
  },

  /** PRJ-005. `confirm: true` is required by the ticket (400 otherwise). */
  async approveDelivery(projectId: string, idempotencyKey?: string): Promise<ApiApproveResponse> {
    return apiClient.post<ApiApproveResponse>(
      `/projects/${encodeURIComponent(projectId)}/approve`,
      { confirm: true },
      idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined,
    );
  },

  /** PRJ-006 revision attachment (multipart, kind REVISION). */
  async uploadRevisionAttachment(projectId: string, file: File): Promise<{ id: string }> {
    return apiClient.upload<{ id: string }>(`/projects/${encodeURIComponent(projectId)}/revision-attachments`, file);
  },

  /** PRJ-006 free revision. A 422 with code REVISIONS_EXHAUSTED means the next step is a paid change request. */
  async requestRevision(projectId: string, details: string, attachmentIds: string[] = []): Promise<ApiRevisionResponse> {
    return apiClient.post<ApiRevisionResponse>(`/projects/${encodeURIComponent(projectId)}/revision`, {
      details,
      attachmentIds,
    });
  },

  /** PRJ-006 paid change request after the three free revisions. */
  async requestChange(projectId: string, details: string, attachmentIds: string[] = []): Promise<ApiChangeRequestResponse> {
    return apiClient.post<ApiChangeRequestResponse>(`/projects/${encodeURIComponent(projectId)}/change-requests`, {
      details,
      attachmentIds,
    });
  },

  /** PRJ-007. */
  async raiseFlag(projectId: string, reason: ApiFlagReason, detail: string): Promise<ApiFlagResponse> {
    return apiClient.post<ApiFlagResponse>(`/projects/${encodeURIComponent(projectId)}/flag`, { reason, detail });
  },

  /** PRJ-008. */
  async rateProject(projectId: string, body: ApiRatingBody): Promise<void> {
    await apiClient.post(`/projects/${encodeURIComponent(projectId)}/rate`, body);
  },

  /** PRJ-009 file list (deliverables gated until approval). */
  async getProjectFiles(projectId: string): Promise<ApiProjectFiles> {
    return apiClient.get<ApiProjectFiles>(`/projects/${encodeURIComponent(projectId)}/files`);
  },

  /** PRJ-009 signed download URL. */
  async getFileUrl(projectId: string, fileId: string): Promise<ApiSignedUrl> {
    return apiClient.get<ApiSignedUrl>(`/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(fileId)}`);
  },

  /** PRJ-010 sanitised viewer. */
  async getViewer(projectId: string): Promise<ApiViewerResponse> {
    return apiClient.get<ApiViewerResponse>(`/projects/${encodeURIComponent(projectId)}/viewer`);
  },
};
