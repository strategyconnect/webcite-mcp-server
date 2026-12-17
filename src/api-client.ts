/**
 * Webcite API Client - Public API endpoints
 */

import { creditUsage, withCreditHeaders } from './credit-usage.js';
import * as path from 'node:path';
import type {
  AccuracyReport,
  AnalyzeResult,
  BatchItem,
  BatchResultItem,
  ChangeImpactOptions,
  ChangeImpactResponse,
  Citation,
  CitationRecord,
  ClassifyOptions,
  ClassifyResult,
  CompareAssertionsOptions,
  CompareAssertionsResponse,
  ResolveFragmentUsesOptions,
  ResolveFragmentUsesResponse,
  ContextQueryResponse,
  CreateEvidencePacketOptions,
  CreateEvidencePacketResponse,
  AssessSupportOptions,
  AssessSupportResponse,
  AssessMeaningOptions,
  AssessMeaningResponse,
  FindContradictionsOptions,
  FindContradictionsResponse,
  NumberInventoryOptions,
  NumberInventoryResponse,
  FormalEligibilityOptions,
  FormalEligibilityResponse,
  FormalCheckOptions,
  FormalCheckResponse,
  CreateClaimRelationOptions,
  CreateClaimRelationResponse,
  ListClaimRelationsOptions,
  ListClaimRelationsResponse,
  CreateMetricDefinitionOptions,
  CreateMetricDefinitionResponse,
  ListMetricDefinitionsOptions,
  ListMetricDefinitionsResponse,
  CreateResearchRunOptions,
  CreateResearchRunResponse,
  GetResearchRunOptions,
  GetResearchRunResponse,
  ListResearchRunsOptions,
  ListResearchRunsResponse,
  CheckpointResearchRunOptions,
  CheckpointResearchRunResponse,
  ResolveSeedsOptions,
  ResolveSeedsResponse,
  ExpandSeedsOptions,
  ExpandSeedsResponse,
  LearningJudgeOptions,
  LearningJudgeResponse,
  LearningApplyOptions,
  LearningApplyResponse,
  LearningPlaceholderOptions,
  LearningPlaceholderResponse,
  FormatCertifyOptions,
  FormatCertifyResponse,
  ReserveResearchBudgetOptions,
  ReserveResearchBudgetResponse,
  OpenOperationRootOptions,
  OpenOperationRootResponse,
  ReserveOperationOptions,
  ReserveOperationResponse,
  GetOperationOptions,
  GetOperationResponse,
  GetOperationAvailabilityOptions,
  GetOperationAvailabilityResponse,
  SettleOperationOptions,
  SettleOperationResponse,
  ReleaseOperationOptions,
  ReleaseOperationResponse,
  RecordOperationAttemptOptions,
  RecordOperationAttemptResponse,
  ResolveOperationAttemptOptions,
  ResolveOperationAttemptResponse,
  LinkOperationConsumerOptions,
  LinkOperationConsumerResponse,
  GetConsumerUsageOptions,
  GetConsumerUsageResponse,
  GetProviderCostOptions,
  GetProviderCostResponse,
  ProofsAppliesOptions,
  ProofsAppliesResponse,
  FormalResolutionStateOptions,
  FormalResolutionStateResponse,
  FormalRevenueBridgeOptions,
  FormalRevenueBridgeResponse,
  ClaimStructureTierOptions,
  ClaimStructureTierResponse,
  ClaimStructureResolveDefinitionOptions,
  ClaimStructureResolveDefinitionResponse,
  FormalizeClaimRelationOptions,
  FormalizeClaimRelationResponse,
  DocumentAnalysisResponse,
  EvalCatalogResponse,
  CertifyPrivateUploadResponse,
  CertifyRetrieveFlagResponse,
  EvaluationCaseResponse,
  EvaluationCompareResponse,
  EvaluationDescribeResponse,
  ExtractedDoc,
  ExtractDocumentOptions,
  ExtractModeOptions,
  VisualRendition,
  ReviewVisualReference,
  ExtractedFigure,
  AssetRefOptions,
  FeedbackVerdict,
  FiguresResponse,
  GapsOptions,
  GapsResponse,
  ListCitationsOptions,
  ListCitationsResponse,
  QueryContextOptions,
  ResolvedAnswerResponse,
  ResolvedPacketResponse,
  SavedWorkflowPayload,
  SearchSourcesOptions,
  SourcePreviewOptions,
  SourcePreviewResponse,
  SSEEvent,
  ReviewDocumentOptions,
  UploadResponse,
  UploadUrlOptions,
  VerifyClaimOptions,
  VerifyClaimResponse,
  WorkflowExecutionResponse,
} from './types.js';
import { ApiClientError } from './errors.js';
import { apiDispatcher, apiFetch, assertSecureApiBaseUrl } from './api-dispatcher.js';
import { readUploadFile } from './upload-root.js';

export * from './types.js';
export { ApiClientError, ToolFailure } from './errors.js';
export { DEFAULT_API_TIMEOUT_MS, resolveApiTimeoutMs } from './api-dispatcher.js';

/**
 * Sent on every call this server makes to the Webcite API, so usage reports can tell MCP calls from
 * direct REST calls made with the same key. The API stores it as a label only: it carries no
 * authority and changes no access, limit or price.
 */
export const SURFACE_HEADER = { 'x-webcite-surface': 'mcp' } as const;

export class WebCiteApiClient {
  private baseUrl: string;
  private apiKey: string;

  constructor(apiKey: string, baseUrl: string = 'https://api.webcite.co') {
    this.apiKey = apiKey;
    this.baseUrl = assertSecureApiBaseUrl(baseUrl).replace(/\/$/, '');
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
    extras: { idempotencyKey?: string } = {},
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'x-api-key': this.apiKey,
      ...SURFACE_HEADER,
      ...(options.headers as Record<string, string> | undefined),
    };
    if (extras.idempotencyKey) {
      headers['Idempotency-Key'] = extras.idempotencyKey;
    }

    const response = await apiFetch(url, {
      ...options,
      headers,
      dispatcher: apiDispatcher(),
    } as RequestInit);

    if (!response.ok) {
      throw await this.responseError(response);
    }

    return this.responseJson<T>(response, options.signal);
  }

  private responseFailure(response: Response, message: string): ApiClientError {
    return new ApiClientError(response.status, message,
      creditUsage(withCreditHeaders({}, response.headers)), { local: true });
  }

  private async responseJson<T>(response: Response, signal?: AbortSignal | null): Promise<T> {
    let body: T;
    try { body = await response.json() as T; } catch (error) {
      if (signal?.aborted || !(error instanceof SyntaxError)) throw error;
      throw this.responseFailure(response, 'API response did not contain valid JSON');
    }
    return withCreditHeaders(body, response.headers);
  }

  private async responseError(response: Response): Promise<ApiClientError> {
    const body = await response.text();
    let data: unknown;
    try { data = JSON.parse(body); } catch { /* Preserve non-JSON failure bodies. */ }
    const usage = creditUsage(withCreditHeaders(
      data && typeof data === 'object' ? data : {}, response.headers));
    return new ApiClientError(response.status, body, usage);
  }

  private verifyBody(options: VerifyClaimOptions): string {
    return JSON.stringify({
      claim: options.claim,
      source_urls: options.source_urls,
      filters: options.filters,
      thread_id: options.thread_id,
      reason: options.reason,
      include_stance: options.include_stance !== false,
      include_verdict: options.include_verdict !== false,
      decompose_claim: options.decompose_claim ?? options.use_claim_decomposition ?? false,
    });
  }

  async verifyClaim(options: VerifyClaimOptions): Promise<VerifyClaimResponse> {
    return this.request('/api/v1/verify', {
      method: 'POST',
      body: this.verifyBody(options),
    }, {idempotencyKey: options.idempotency_key});
  }

  async getCreditBalance(): Promise<Record<string, unknown>> {
    return this.request('/api/v1/payment/credits/balance', { method: 'GET' });
  }

  async getDocumentReview(
    reviewId: string, offset?: number, limit?: number, gapOffset?: number, gapLimit?: number,
    rejectedOffset?: number, rejectedLimit?: number,
    dispositionOffset?: number, dispositionLimit?: number,
    signal?: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const query = new URLSearchParams();
    if (offset !== undefined) query.set('offset', String(offset));
    if (limit !== undefined) query.set('limit', String(limit));
    if (gapOffset !== undefined) query.set('gap_offset', String(gapOffset));
    if (gapLimit !== undefined) query.set('gap_limit', String(gapLimit));
    if (rejectedOffset !== undefined) query.set('rejected_offset', String(rejectedOffset));
    if (rejectedLimit !== undefined) query.set('rejected_limit', String(rejectedLimit));
    if (dispositionOffset !== undefined) query.set('disposition_offset', String(dispositionOffset));
    if (dispositionLimit !== undefined) query.set('disposition_limit', String(dispositionLimit));
    const suffix = query.size ? `?${query}` : '';
    return this.request(`/api/v1/playground/chat/document-reviews/${encodeURIComponent(reviewId)}${suffix}`, { method: 'GET', signal });
  }

  async getDocumentReviewSourceSpan(reviewId: string, assetId: string, start: number, end: number): Promise<Record<string, unknown>> {
    const query = new URLSearchParams({ asset_id: assetId, start: String(start), end: String(end) });
    return this.request(`/api/v1/playground/chat/document-reviews/${encodeURIComponent(reviewId)}/source-span?${query}`, { method: 'GET' });
  }

  async reviseDocumentClaimAnalysis(reviewId: string, claimId: string,
    originalResultHash: string): Promise<Record<string, unknown>> {
    return this.request(`/api/v1/playground/chat/document-reviews/${encodeURIComponent(reviewId)}/claims/${encodeURIComponent(claimId)}/analysis-revisions`, {
      method: 'POST', body: JSON.stringify({ original_result_hash: originalResultHash }),
    });
  }

  async recordDocumentReviewNonclaim(reviewId: string, input: {
    asset_id: string; start: number; end: number; source_quote: string; rationale: string;
    visual_evidence?: ReviewVisualReference;
  }): Promise<Record<string, unknown>> {
    return this.request(`/api/v1/playground/chat/document-reviews/${encodeURIComponent(reviewId)}/nonclaim-dispositions`, {
      method: 'POST', body: JSON.stringify(input),
    });
  }

  async startDocumentReviewJob(options: ReviewDocumentOptions, idempotencyKey: string): Promise<Record<string, unknown>> {
    const { review_scope: _scope, ...body } = options;
    return this.request('/api/v1/playground/chat/document-review-jobs', {
      method: 'POST', body: JSON.stringify({ ...body, idempotency_key: idempotencyKey }),
    });
  }

  async getDocumentReviewJob(jobId: string): Promise<Record<string, unknown>> {
    return this.request(`/api/v1/playground/chat/document-review-jobs/${encodeURIComponent(jobId)}`, { method: 'GET' });
  }

  async *verifyClaimStream(options: VerifyClaimOptions, signal?: AbortSignal): AsyncGenerator<SSEEvent> {
    yield* this.streamRequest('/api/v1/verify/stream', this.verifyBody(options), signal);
  }

  private async *streamRequest(endpoint: string, body: string, signal?: AbortSignal): AsyncGenerator<SSEEvent> {
    const url = `${this.baseUrl}${endpoint}`;
    const response = await apiFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        ...SURFACE_HEADER,
        Accept: 'text/event-stream',
      },
      body,
      signal,
      dispatcher: apiDispatcher(),
    } as RequestInit);

    if (!response.ok) {
      throw await this.responseError(response);
    }

    if (!response.body) {
      throw this.responseFailure(response, 'No response body received from streaming endpoint');
    }

    const receipt = creditUsage(withCreditHeaders({}, response.headers));
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    let currentEvent = 'message';
    let currentData: string[] = [];
    let completed = false;
    let failed = false;
    let emitted = false;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) { completed = true; break; }
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const rawLine of lines) {
          const line = rawLine.replace(/\r$/, '');
          if (line.startsWith('event:')) currentEvent = line.slice(6).trim();
          else if (line.startsWith('data:')) currentData.push(line.slice(5).replace(/^ /, ''));
          else if (line === '' && currentData.length) {
            const raw = currentData.join('\n');
            let data: unknown;
            try { data = JSON.parse(raw); } catch { data = raw; }
            emitted = true;
            yield { event: currentEvent, data, ...(receipt ? { credit_usage: receipt } : {}) };
            currentEvent = 'message';
            currentData = [];
          }
        }
      }
      // An unterminated event is incomplete, including an unterminated done marker.
      if (!emitted) throw this.responseFailure(response, 'Streaming response contained no complete events');

    } catch (error) {
      failed = true;
      throw error;
    } finally {
      try {
        if (!completed) await reader.cancel();
      } catch (error) {
        // Cleanup must not replace the stream's original failure.
        if (!failed) throw error;
      } finally {
        reader.releaseLock();
      }
    }
  }

  async searchSources(options: SearchSourcesOptions): Promise<VerifyClaimResponse> {
    return this.request('/api/v1/sources/search', {
      method: 'POST',
      body: JSON.stringify({
        query: options.query,
        limit: options.limit ?? 10,
        filters: options.filters,
        reason: options.reason,
      }),
    });
  }

  async listCitations(options: ListCitationsOptions = {}): Promise<ListCitationsResponse> {
    const params = new URLSearchParams();
    if (options.page) params.append('page', String(options.page));
    if (options.limit) params.append('limit', String(options.limit));
    if (options.thread_id) params.append('thread_id', options.thread_id);
    const qs = params.toString();
    return this.request(`/api/v1/citations${qs ? `?${qs}` : ''}`, { method: 'GET' });
  }

  async getCitation(citationId: string): Promise<{ data: CitationRecord }> {
    return this.request(`/api/v1/citations/${encodeURIComponent(citationId)}`, { method: 'GET' });
  }

  async sourcePreview(options: SourcePreviewOptions): Promise<SourcePreviewResponse> {
    return this.request('/api/v1/citations/source-preview', {
      method: 'POST',
      body: JSON.stringify(options),
    });
  }

  /** Bind many quotes back to their sources in one call. */
  async verifyBatch(items: BatchItem[]): Promise<BatchResultItem[]> {
    return this.request('/api/v1/verify/batch', {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
  }

  /** Record a human verdict on a batch result, using its feedback_token. */
  async verifyFeedback(
    token: string,
    verdict: FeedbackVerdict,
    note?: string,
  ): Promise<{ recorded: true }> {
    return this.request('/api/v1/verify/feedback', {
      method: 'POST',
      body: JSON.stringify({ token, verdict, note }),
    });
  }

  /** Recompute and cross-check figures you already extracted. */
  async analyzeConflicts(figures: ExtractedFigure[]): Promise<AnalyzeResult> {
    return this.request('/api/v1/analyze/conflicts', {
      method: 'POST',
      body: JSON.stringify({ figures }),
    });
  }

  /** Extract, recompute and cross-check a spreadsheet or PDF in one call. */
  async analyzeDocument(assetId: string): Promise<DocumentAnalysisResponse> {
    return this.request('/api/v1/analyze/document', {
      method: 'POST',
      body: JSON.stringify({ asset_id: assetId }),
    });
  }

  async classifyDocument(options: ClassifyOptions): Promise<ClassifyResult> {
    return this.request('/api/v1/classify', {
      method: 'POST',
      body: JSON.stringify(options),
    });
  }

  async documentGaps(options: GapsOptions): Promise<GapsResponse> {
    return this.request('/api/v1/gaps', {
      method: 'POST',
      body: JSON.stringify(options),
    });
  }

  extractDocument(options: ExtractDocumentOptions & { visual_rendition: true }): Promise<VisualRendition>;
  extractDocument(options: ExtractModeOptions & { visual_rendition?: false }): Promise<ExtractedDoc>;
  extractDocument(options: ExtractDocumentOptions): Promise<ExtractedDoc | VisualRendition>;
  async extractDocument(options: ExtractDocumentOptions): Promise<ExtractedDoc | VisualRendition> {
    const { idempotency_key, ...body } = options;
    return this.request(options.visual_rendition === true ? '/api/v1/extract/visual-rendition' : '/api/v1/extract', {
      method: 'POST',
      body: JSON.stringify(body),
    }, { idempotencyKey: idempotency_key });
  }

  async extractFigures(options: AssetRefOptions): Promise<FiguresResponse> {
    return this.request('/api/v1/extract/figures', {
      method: 'POST',
      body: JSON.stringify(options),
    });
  }

  async askDocument(options: {
    question: string;
    documentText: string;
    documentName?: string;
    hasTextLayer?: boolean;
    topK?: number;
  }): Promise<Record<string, unknown>> {
    return this.request('/api/v1/ask', {
      method: 'POST', body: JSON.stringify(options),
    });
  }

  async getAskResult(id: string): Promise<Record<string, unknown>> {
    return this.request(`/api/v1/ask/${encodeURIComponent(id)}`, { method: 'GET' });
  }

  async publishTextRepresentation(versionId: string): Promise<Record<string, unknown>> {
    return this.request(`/api/v2/sources/${encodeURIComponent(versionId)}/representations/text`, { method: 'POST' });
  }

  async getLatestRepresentation(versionId: string): Promise<Record<string, unknown>> {
    return this.request(`/api/v2/sources/${encodeURIComponent(versionId)}/representations/latest`, { method: 'GET' });
  }

  async readSourceUnit(versionId: string, representationId: string, unitId: string): Promise<Record<string, unknown>> {
    return this.request(`/api/v2/sources/${encodeURIComponent(versionId)}/representations/${encodeURIComponent(representationId)}/units/${encodeURIComponent(unitId)}`, { method: 'GET' });
  }

  async extractPages(options: ExtractModeOptions): Promise<Record<string, unknown>> {
    return this.request('/api/v1/extract/pages', {
      method: 'POST', body: JSON.stringify(options),
    });
  }

  async prepareOcrRescue(versionId: string, representationId: string): Promise<Record<string, unknown>> {
    return this.request(`/api/v2/sources/${encodeURIComponent(versionId)}/representations/${encodeURIComponent(representationId)}/prepare-ocr-rescue`, {
      method: 'POST',
    });
  }

  async verifyNumericClaim(options: {
    claim: string;
    operands: Array<{ source_version_id: string; representation_id: string; source_unit_id: string; figure_index: number }>;
  }): Promise<Record<string, unknown>> {
    return this.request('/api/v2/verify/numeric', {
      method: 'POST', body: JSON.stringify(options),
    });
  }

  async accuracyReport(): Promise<AccuracyReport> {
    return this.request('/api/v1/accuracy', { method: 'GET' });
  }

  async uploadUrl(options: UploadUrlOptions): Promise<UploadResponse> {
    const result = await this.request('/api/v1/upload/url', {
      method: 'POST', body: JSON.stringify(options),
    }) as { successCode?: number; data?: Partial<UploadResponse> };
    const data = result?.data;
    if (result?.successCode !== 200 || typeof data?.asset_id !== 'string' || !data.asset_id.trim() || data.asset_id !== data.asset_id.trim() || data.asset_id.length > 191 ||
        typeof data.source_version_id !== 'string' || !data.source_version_id.trim() || data.source_version_id !== data.source_version_id.trim() || data.source_version_id.length > 191 ||
        typeof data.asset_url !== 'string' || !data.asset_url.trim() || typeof data.filename !== 'string' || !data.filename.trim() || data.filename.length > 255 ||
        !Number.isSafeInteger(data.size) || (data.size as number) <= 0 || (data.size as number) > 100 * 1024 * 1024)
      throw new ApiClientError(502, 'URL upload response did not contain usable stored asset references', creditUsage(result), { local: true });
    return { ...data, ...(creditUsage(result) ? { credit_usage: creditUsage(result) } : {}) } as UploadResponse;
  }

  async uploadFile(filePath: string): Promise<UploadResponse> {
    const fileBuffer = await readUploadFile(filePath);
    return this.uploadBytes(fileBuffer, path.basename(filePath));
  }

  private async postFile(endpoint: string, fileBuffer: Uint8Array, fileName: string, assetId?: string): Promise<unknown> {
    const formData = new FormData();
    formData.append('file', new Blob([fileBuffer]), path.basename(fileName));
    if (assetId) formData.append('assetId', assetId);

    const url = `${this.baseUrl}${endpoint}`;
    const response = await apiFetch(url, {
      method: 'POST',
      headers: {
        'x-api-key': this.apiKey,
        ...SURFACE_HEADER,
      },
      body: formData,
      dispatcher: apiDispatcher(),
    } as RequestInit);

    if (!response.ok) {
      throw await this.responseError(response);
    }

    return this.responseJson(response);
  }

  async uploadBytes(fileBuffer: Uint8Array, fileName: string): Promise<UploadResponse> {
    const result = await this.postFile('/api/v1/upload', fileBuffer, fileName) as {
      successCode?: number;
      data?: { asset_id?: unknown; asset_url?: unknown; source_version_id?: unknown };
    };
    const data = result?.data;
    if (result.successCode !== 200 || typeof data?.asset_id !== 'string' || !data.asset_id) {
      throw new ApiClientError(502, 'Upload response did not contain a usable asset_id', undefined, { local: true });
    }
    const usage = creditUsage(result);
    return {
      asset_id: data.asset_id,
      ...(typeof data.asset_url === 'string' ? { asset_url: data.asset_url } : {}),
      ...(typeof data.source_version_id === 'string' ? { source_version_id: data.source_version_id } : {}),
      filename: path.basename(fileName),
      size: fileBuffer.length,
      ...(usage ? { credit_usage: usage } : {}),
    };
  }

  async registerSourceBytes(assetId: string, fileBuffer: Uint8Array, fileName: string): Promise<Record<string, unknown>> {
    const result = await this.postFile('/api/v2/sources', fileBuffer, fileName, assetId) as Record<string, unknown>;
    if (typeof result?.sourceVersionId !== 'string' || !result.sourceVersionId || result.assetId !== assetId)
      throw new ApiClientError(502, 'Source registration returned no usable sourceVersionId or a mismatched assetId', undefined, { local: true });
    return result;
  }

  /* ---------------------------------------------------------- context graph (v2) */

  async repairFolderGeneration(folderId: string, generationId: string, body: {
    max_tokens?: number; retained_reply_id?: string; original_instruction?: string;
    claim_orders?: number[];
    claim_constraints?: { order: number; source_literal: boolean }[];
    reuse_proof?: { generation_id: string; claim_orders: number[] } }, idempotencyKey: string): Promise<Record<string, unknown>> {
    return this.request(`/api/v2/folders/${encodeURIComponent(folderId)}/generations/${encodeURIComponent(generationId)}/repair`,
      { method: 'POST', body: JSON.stringify(body) }, { idempotencyKey });
  }

  async getAnswer(revisionId: string): Promise<ResolvedAnswerResponse> {
    return this.request(`/api/v2/answers/${encodeURIComponent(revisionId)}`, {
      method: 'GET',
    });
  }

  async getEvidencePacket(packetId: string): Promise<ResolvedPacketResponse> {
    return this.request(`/api/v2/evidence-packets/${encodeURIComponent(packetId)}`, {
      method: 'GET',
    });
  }

  async queryContext(options: QueryContextOptions): Promise<ContextQueryResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/query',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async compareAssertions(
    options: CompareAssertionsOptions,
  ): Promise<CompareAssertionsResponse> {
    const { idempotency_key, left, right } = options;
    return this.request(
      '/api/v2/context/compare-assertions',
      { method: 'POST', body: JSON.stringify({ left, right }) },
      { idempotencyKey: idempotency_key },
    );
  }

  async resolveFragmentUses(
    options: ResolveFragmentUsesOptions,
  ): Promise<ResolveFragmentUsesResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/fragments/resolve-uses',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async getChangeImpact(options: ChangeImpactOptions): Promise<ChangeImpactResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/change-impact',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async createEvidencePacket(
    options: CreateEvidencePacketOptions,
  ): Promise<CreateEvidencePacketResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/evidence-packets',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async assessSupport(options: AssessSupportOptions): Promise<AssessSupportResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/assess-support',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async assessMeaning(options: AssessMeaningOptions): Promise<AssessMeaningResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/assess-meaning',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async findContradictions(
    options: FindContradictionsOptions,
  ): Promise<FindContradictionsResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/contradictions',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async numberInventory(
    options: NumberInventoryOptions,
  ): Promise<NumberInventoryResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/numbers/inventory',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async formalEligibility(
    options: FormalEligibilityOptions,
  ): Promise<FormalEligibilityResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/formal/eligibility',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async formalCheck(options: FormalCheckOptions): Promise<FormalCheckResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/formal/check',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async createClaimRelation(
    options: CreateClaimRelationOptions,
  ): Promise<CreateClaimRelationResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/claim-relations',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async listClaimRelations(
    options: ListClaimRelationsOptions = {},
  ): Promise<ListClaimRelationsResponse> {
    const params = new URLSearchParams();
    if (options.predicate) params.set('predicate', options.predicate);
    if (options.claim_revision_id) params.set('claim_revision_id', options.claim_revision_id);
    const q = params.toString();
    return this.request(
      `/api/v2/context/claim-relations${q ? `?${q}` : ''}`,
      { method: 'GET' },
    );
  }

  async createMetricDefinition(
    options: CreateMetricDefinitionOptions,
  ): Promise<CreateMetricDefinitionResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/metric-definitions',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async listMetricDefinitions(
    options: ListMetricDefinitionsOptions = {},
  ): Promise<ListMetricDefinitionsResponse> {
    const params = new URLSearchParams();
    if (options.metric) params.set('metric', options.metric);
    const q = params.toString();
    return this.request(
      `/api/v2/context/metric-definitions${q ? `?${q}` : ''}`,
      { method: 'GET' },
    );
  }

  async claimStructureTier(
    options: ClaimStructureTierOptions,
  ): Promise<ClaimStructureTierResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/claim-structure/tier',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async claimStructureResolveDefinition(
    options: ClaimStructureResolveDefinitionOptions,
  ): Promise<ClaimStructureResolveDefinitionResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/claim-structure/resolve-definition',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async formalizeClaimRelation(
    options: FormalizeClaimRelationOptions,
  ): Promise<FormalizeClaimRelationResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/claim-relations/formalize',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async createResearchRun(
    options: CreateResearchRunOptions,
  ): Promise<CreateResearchRunResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/research-runs',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async getResearchRun(options: GetResearchRunOptions): Promise<GetResearchRunResponse> {
    return this.request(
      `/api/v2/context/research-runs/${encodeURIComponent(options.run_id)}`,
      { method: 'GET' },
    );
  }

  async listResearchRuns(
    _options: ListResearchRunsOptions = {},
  ): Promise<ListResearchRunsResponse> {
    return this.request('/api/v2/context/research-runs', { method: 'GET' });
  }

  async checkpointResearchRun(
    options: CheckpointResearchRunOptions,
  ): Promise<CheckpointResearchRunResponse> {
    const { run_id, idempotency_key, ...body } = options;
    return this.request(
      `/api/v2/context/research-runs/${encodeURIComponent(run_id)}/checkpoints`,
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async resolveSeeds(options: ResolveSeedsOptions): Promise<ResolveSeedsResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/resolve-seeds',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async expandSeeds(options: ExpandSeedsOptions): Promise<ExpandSeedsResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/expand-seeds',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async learningJudge(options: LearningJudgeOptions): Promise<LearningJudgeResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/learning/judge',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async learningApply(options: LearningApplyOptions): Promise<LearningApplyResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/learning/apply',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async learningPlaceholder(
    options: LearningPlaceholderOptions = {},
  ): Promise<LearningPlaceholderResponse> {
    const params = new URLSearchParams();
    if (options.criterion) params.set('criterion', options.criterion);
    const q = params.toString();
    return this.request(
      `/api/v2/context/learning/placeholder${q ? `?${q}` : ''}`,
      { method: 'GET' },
    );
  }

  async formatCertify(options: FormatCertifyOptions): Promise<FormatCertifyResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/format/certify',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async reserveResearchBudget(
    options: ReserveResearchBudgetOptions,
  ): Promise<ReserveResearchBudgetResponse> {
    const { run_id, ...body } = options;
    return this.request(
      `/api/v2/context/research-runs/${encodeURIComponent(run_id)}/reserve`,
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: body.idempotency_key },
    );
  }

  async openOperationRoot(
    options: OpenOperationRootOptions,
  ): Promise<OpenOperationRootResponse> {
    const { idempotency_key, ...rest } = options;
    return this.request(
      '/api/v2/context/operations/open-root',
      {
        method: 'POST',
        body: JSON.stringify({
          idempotency_key,
          kind: rest.kind,
          max_credits: rest.max_credits,
          max_tokens: rest.max_tokens,
          deadline_ms: rest.deadline_ms,
        }),
      },
      { idempotencyKey: idempotency_key },
    );
  }

  async reserveOperation(
    options: ReserveOperationOptions,
  ): Promise<ReserveOperationResponse> {
    const { idempotency_key, ...rest } = options;
    return this.request(
      '/api/v2/context/operations/reserve',
      {
        method: 'POST',
        body: JSON.stringify({
          idempotency_key,
          kind: rest.kind,
          credits: rest.credits,
          tokens: rest.tokens,
          root_operation_id: rest.root_operation_id ?? null,
        }),
      },
      { idempotencyKey: idempotency_key },
    );
  }

  async getOperation(options: GetOperationOptions): Promise<GetOperationResponse> {
    return this.request(
      `/api/v2/context/operations/${encodeURIComponent(options.operation_id)}`,
      { method: 'GET' },
    );
  }

  async getOperationAvailability(
    options: GetOperationAvailabilityOptions,
  ): Promise<GetOperationAvailabilityResponse> {
    return this.request(
      `/api/v2/context/operations/${encodeURIComponent(options.operation_id)}/availability`,
      { method: 'GET' },
    );
  }

  async settleOperation(
    options: SettleOperationOptions,
  ): Promise<SettleOperationResponse> {
    const { operation_id, idempotency_key, settled_credits } = options;
    return this.request(
      `/api/v2/context/operations/${encodeURIComponent(operation_id)}/settle`,
      {
        method: 'POST',
        body: JSON.stringify({ settled_credits }),
      },
      { idempotencyKey: idempotency_key },
    );
  }

  async releaseOperation(
    options: ReleaseOperationOptions,
  ): Promise<ReleaseOperationResponse> {
    return this.request(
      `/api/v2/context/operations/${encodeURIComponent(options.operation_id)}/release`,
      { method: 'POST', body: JSON.stringify({}) },
    );
  }

  async recordOperationAttempt(
    options: RecordOperationAttemptOptions,
  ): Promise<RecordOperationAttemptResponse> {
    const { operation_id, idempotency_key, ...body } = options;
    return this.request(
      `/api/v2/context/operations/${encodeURIComponent(operation_id)}/attempts`,
      {
        method: 'POST',
        body: JSON.stringify({
          provider: body.provider,
          model: body.model,
          provider_idempotency_key: body.provider_idempotency_key,
        }),
      },
      { idempotencyKey: idempotency_key },
    );
  }

  async resolveOperationAttempt(
    options: ResolveOperationAttemptOptions,
  ): Promise<ResolveOperationAttemptResponse> {
    const { attempt_id, idempotency_key, ...body } = options;
    return this.request(
      `/api/v2/context/attempts/${encodeURIComponent(attempt_id)}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify({
          state: body.state,
          failure_class: body.failure_class,
          measurements: body.measurements,
          price: body.price,
        }),
      },
      { idempotencyKey: idempotency_key },
    );
  }

  async linkOperationConsumer(
    options: LinkOperationConsumerOptions,
  ): Promise<LinkOperationConsumerResponse> {
    const { operation_id, idempotency_key, ...body } = options;
    return this.request(
      `/api/v2/context/operations/${encodeURIComponent(operation_id)}/consumers`,
      {
        method: 'POST',
        body: JSON.stringify({
          consumer_kind: body.consumer_kind,
          consumer_id: body.consumer_id,
        }),
      },
      { idempotencyKey: idempotency_key },
    );
  }

  async getConsumerUsage(
    options: GetConsumerUsageOptions,
  ): Promise<GetConsumerUsageResponse> {
    const params = new URLSearchParams();
    params.set('consumer_kind', options.consumer_kind);
    params.set('consumer_id', options.consumer_id);
    return this.request(
      `/api/v2/context/usage/consumer?${params.toString()}`,
      { method: 'GET' },
    );
  }

  async getProviderCost(
    options: GetProviderCostOptions,
  ): Promise<GetProviderCostResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/usage/provider-cost',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async proofsApplies(options: ProofsAppliesOptions): Promise<ProofsAppliesResponse> {
    const params = new URLSearchParams();
    params.set('status', options.status);
    params.set('bindingHash', options.binding_hash);
    params.set('toolchainVersion', options.toolchain_version);
    params.set('currentBindingHash', options.current_binding_hash);
    if (options.approved_toolchains?.length) {
      params.set('approvedToolchains', options.approved_toolchains.join(','));
    }
    if (options.checker_digest) params.set('checkerDigest', options.checker_digest);
    return this.request(
      `/api/v2/context/proofs/applies?${params.toString()}`,
      { method: 'GET' },
    );
  }

  async formalResolutionState(
    options: FormalResolutionStateOptions,
  ): Promise<FormalResolutionStateResponse> {
    const { idempotency_key, ...rest } = options;
    const body = {
      missingOperands: rest.missing_operands,
      undefinedDefinition: rest.undefined_definition,
      proofSearchFailed: rest.proof_search_failed,
      proofTimedOut: rest.proof_timed_out,
      counterexampleFound: rest.counterexample_found,
      checkedNegation: rest.checked_negation,
    };
    return this.request(
      '/api/v2/context/formal/resolution-state',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async formalRevenueBridge(
    options: FormalRevenueBridgeOptions,
  ): Promise<FormalRevenueBridgeResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/formal/revenue-bridge',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async evalCatalog(): Promise<EvalCatalogResponse> {
    return this.request('/api/v2/context/eval/catalog', { method: 'GET' });
  }

  async certifyPrivateUpload(): Promise<CertifyPrivateUploadResponse> {
    return this.request('/api/v2/context/private-upload/certify', {
      method: 'GET',
    });
  }

  async certifyRetrieveFlag(): Promise<CertifyRetrieveFlagResponse> {
    return this.request('/api/v2/context/retrieve/flag', { method: 'GET' });
  }

  async publishContextWorkflow(
    workflow: SavedWorkflowPayload,
    idempotencyKey?: string,
  ): Promise<{ revision?: string; workflow?: SavedWorkflowPayload } & SavedWorkflowPayload> {
    return this.request(
      '/api/v2/context/workflows',
      { method: 'POST', body: JSON.stringify(workflow) },
      { idempotencyKey },
    );
  }

  async getContextWorkflow(revisionId: string): Promise<SavedWorkflowPayload> {
    return this.request(`/api/v2/context/workflows/${encodeURIComponent(revisionId)}`, {
      method: 'GET',
    });
  }

  async runSavedWorkflow(options: {
    revision_id: string;
    mode: 'preview' | 'propose';
    event_id: string;
    input: Record<string, unknown>;
    idempotency_key?: string;
  }): Promise<WorkflowExecutionResponse> {
    const { revision_id, idempotency_key, ...body } = options;
    return this.request(
      `/api/v2/context/workflows/${encodeURIComponent(revision_id)}/runs`,
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async getWorkflowRun(runId: string): Promise<WorkflowExecutionResponse> {
    return this.request(`/api/v2/context/runs/${encodeURIComponent(runId)}`, {
      method: 'GET',
    });
  }

  async getEvaluation(runId: string): Promise<EvaluationDescribeResponse> {
    return this.request(`/api/v2/context/evaluations/${encodeURIComponent(runId)}`, {
      method: 'GET',
    });
  }

  async compareEvaluations(options: {
    baseline_run_id: string;
    candidate_run_id: string;
    idempotency_key?: string;
  }): Promise<EvaluationCompareResponse> {
    const { idempotency_key, ...body } = options;
    return this.request(
      '/api/v2/context/evaluations/compare',
      { method: 'POST', body: JSON.stringify(body) },
      { idempotencyKey: idempotency_key },
    );
  }

  async getEvaluationCase(
    runId: string,
    caseId: string,
  ): Promise<EvaluationCaseResponse> {
    return this.request(
      `/api/v2/context/evaluations/${encodeURIComponent(runId)}/cases/${encodeURIComponent(caseId)}`,
      { method: 'GET' },
    );
  }
}
