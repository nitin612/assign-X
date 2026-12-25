/* Work requests, PRD submission, guest drafts, and project lifecycle actions. */
import type { Category, Project, ProjectAttachment } from '../types';
import { apiClient } from './apiClient';
import { ATTACHMENT_LIMITS } from '../lib/attachments';
import {
  FALLBACK_CATEGORIES,
  mapClientProject,
  mapDraftFile,
  mapProjectListItem,
  mapUploadedProjectFile,
} from './mappers';
import { mapCategoryCatalog, mapPaymentIntentResponse, toPaymentIntentRequest } from './backendAdapters';
import { env } from '../lib/env';
import type {
  ApiApproveResponse,
  ApiCancelResponse,
  ApiChangeRequestResponse,
  ApiClientProject,
  ApiCreateProjectBody,
  ApiFlagReason,
  ApiFlagResponse,
  ApiInvoiceResponse,
  ApiPaymentIntentBody,
  ApiPaymentIntentResponse,
  ApiPaymentStatusResponse,
  ApiProjectFiles,
  ApiProjectListFilter,
  ApiProjectListResponse,
  ApiRatingBody,
  ApiRevisionResponse,
  ApiSignedUrl,
  ApiTaskDraft,
  ApiTaskDraftFile,
  ApiTaskDraftPatchBody,
  ApiTaskDraftStartBody,
  ApiUpdateProjectBody,
  ApiUploadedProjectFile,
  ApiViewerResponse,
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

export const MAX_ATTACHMENT_BYTES = ATTACHMENT_LIMITS.maxFileBytes;

function unwrapDraft(res: unknown): ApiTaskDraft {
  if (res && typeof res === 'object' && 'draft' in res) {
    const inner = (res as { draft: ApiTaskDraft | null }).draft;
    if (inner && typeof inner === 'object') return inner;
  }
  return (res && typeof res === 'object' ? res : {}) as ApiTaskDraft;
}

export const workService = {
  /**
   * SUB-001 `GET /config/categories` (public). Server order, names and expert labels; icons, colours and
   * the legacy enum come from src/config/prdCategories.ts. Never throws: demo builds, a failed request or
   * an unreadable answer all keep the static PRD list.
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

  /** Uploads one project file (`POST /projects/files`) and keeps the returned `id`. */
  async uploadAttachment(file: File): Promise<{ id: string; attachment: ProjectAttachment }> {
    const res = await apiClient.upload<ApiUploadedProjectFile>('/projects/files', file);
    return {
      id: res.id,
      attachment: mapUploadedProjectFile(res, file),
    };
  },

  /** Creates a new task (`POST /projects`) and reads the answer with `mapClientProject`. */
  async createWorkRequest(payload: ApiCreateProjectBody, idempotencyKey?: string): Promise<Project> {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;
    return mapClientProject(await apiClient.post<ApiClientProject>('/projects', payload, { headers }));
  },

  /** Edits an editable task (`PATCH /projects/:id`) with changed fields only. `409` means locked. */
  async updateProject(projectId: string, payload: ApiUpdateProjectBody): Promise<Project> {
    return mapClientProject(
      await apiClient.patch<ApiClientProject>(`/projects/${encodeURIComponent(projectId)}`, payload),
    );
  },

  /** Client project detail (`GET /projects/:idOrCode`). */
  async getProject(idOrCode: string): Promise<Project> {
    return mapClientProject(await apiClient.get<ApiClientProject>(`/projects/${encodeURIComponent(idOrCode)}`));
  },

  /* ---------- Guest drafts (`/task-drafts`, recognised by `ax_draft` cookie) ---------- */

  /** Loads the current guest draft (`GET /task-drafts/current`). Returns null when none exists. */
  async getCurrentDraft(): Promise<ApiTaskDraft | null> {
    const res = await apiClient.get<{ draft: ApiTaskDraft | null } | ApiTaskDraft | null>('/task-drafts/current', {
      auth: false,
    });
    if (!res) return null;
    if (typeof res === 'object' && 'draft' in res) return res.draft ?? null;
    return res as ApiTaskDraft;
  },

  /** Starts a guest draft on the first answer (`POST /task-drafts`). */
  async startDraft(body: ApiTaskDraftStartBody): Promise<ApiTaskDraft> {
    const res = await apiClient.post<{ draft?: ApiTaskDraft } | ApiTaskDraft>('/task-drafts', body, { auth: false });
    return unwrapDraft(res);
  },

  /** Saves changed fields on the current guest draft (`PATCH /task-drafts/current`). */
  async patchCurrentDraft(body: ApiTaskDraftPatchBody): Promise<ApiTaskDraft> {
    const res = await apiClient.patch<{ draft?: ApiTaskDraft } | ApiTaskDraft>('/task-drafts/current', body, {
      auth: false,
    });
    return unwrapDraft(res);
  },

  /** Uploads a file to the current guest draft (`POST /task-drafts/current/files`, field `file`). */
  async uploadDraftFile(file: File): Promise<{ id: string; attachment: ProjectAttachment }> {
    const res = await apiClient.upload<{ file?: ApiTaskDraftFile } & Partial<ApiTaskDraftFile>>(
      '/task-drafts/current/files',
      file,
      { auth: false },
    );
    const raw: ApiTaskDraftFile =
      res && typeof res === 'object' && res.file && typeof res.file === 'object'
        ? res.file
        : {
            id: String(res?.id ?? ''),
            fileName: res?.fileName ?? file.name,
            mimeType: res?.mimeType ?? res?.fileType ?? file.type,
            sizeBytes: res?.sizeBytes ?? res?.fileSize ?? file.size,
            createdAt: res?.createdAt,
          };
    return { id: raw.id, attachment: mapDraftFile(raw, file) };
  },

  /** Gets a short-lived link for a guest draft file (`POST /task-drafts/current/files/:fileId/link`). */
  async getDraftFileLink(fileId: string): Promise<ApiSignedUrl> {
    return apiClient.post<ApiSignedUrl>(
      `/task-drafts/current/files/${encodeURIComponent(fileId)}/link`,
      {},
      { auth: false },
    );
  },

  /** Removes a file from the current guest draft (`DELETE /task-drafts/current/files/:fileId`). */
  async deleteDraftFile(fileId: string): Promise<void> {
    await apiClient.delete(`/task-drafts/current/files/${encodeURIComponent(fileId)}`, { auth: false });
  },

  /** Deletes the current guest draft when starting over (`DELETE /task-drafts/current`). */
  async deleteCurrentDraft(): Promise<void> {
    await apiClient.delete('/task-drafts/current', { auth: false });
  },

  /** Submits the guest draft after sign-up (`POST /task-drafts/current/submit`) with the access token. */
  async submitCurrentDraft(timeZone: string, idempotencyKey?: string): Promise<Project> {
    const headers = idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined;
    return mapClientProject(
      await apiClient.post<ApiClientProject>('/task-drafts/current/submit', { timeZone }, { headers }),
    );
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

  /** PRJ-004. Optional cancel reason up to 500 characters. Returns partial project, so callers merge it. */
  async cancelProject(projectId: string, reason?: string): Promise<ApiCancelResponse> {
    const trimmed = reason?.trim().slice(0, 500);
    return apiClient.post<ApiCancelResponse>(
      `/projects/${encodeURIComponent(projectId)}/cancel`,
      trimmed ? { reason: trimmed } : {},
    );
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
