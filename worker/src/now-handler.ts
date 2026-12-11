import type { z } from 'zod';
import type { EngagementFailureSchema } from './contracts/engagement';
import {
  CreateNowEntryInputSchema,
  NowIdSchema,
  NowListStatusSchema,
  ReorderNowEntriesInputSchema,
  UpdateNowEntryInputSchema,
  type CreateNowEntryInput,
  type NowEntry,
  type NowList,
  type NowListStatus,
  type ReorderNowEntriesInput,
  type UpdateNowEntryInput,
} from './contracts/now';

export interface NowReaderRepository {
  listNowEntries(status: NowListStatus, limit?: number): Promise<NowList>;
}

export interface NowRepository extends NowReaderRepository {
  createNowEntry(input: CreateNowEntryInput): Promise<NowEntry>;
  updateNowEntry(id: number, input: UpdateNowEntryInput): Promise<NowEntry | null>;
  reorderNowEntries(input: ReorderNowEntriesInput): Promise<NowEntry[] | null>;
  deleteNowEntry(id: number): Promise<boolean>;
}

type NowErrorCode = z.infer<typeof EngagementFailureSchema>['error']['code'];
const errorStatuses = { VALIDATION_ERROR: 400, NOT_FOUND: 404 } satisfies Partial<Record<NowErrorCode, number>>;

function failure(code: keyof typeof errorStatuses, message: string): Response {
  return Response.json({
    success: false, error: { code, message, recoverable: code === 'VALIDATION_ERROR' },
  }, { status: errorStatuses[code] });
}

function success(data: object, status = 200): Response {
  return Response.json({ success: true, data }, { status, headers: { 'Cache-Control': 'no-store' } });
}

function readJson(request: Request): Promise<unknown> {
  return request.json().catch(() => undefined);
}

export class NowHandler {
  constructor(private readonly repository: NowReaderRepository) {}

  async listPublic(): Promise<Response> {
    return success(await this.repository.listNowEntries('live', 50));
  }
}

export class AdminNowHandler {
  constructor(private readonly repository: NowRepository) {}

  async list(url: URL): Promise<Response> {
    const status = NowListStatusSchema.safeParse(url.searchParams.get('status') ?? 'live');
    if (!status.success) return failure('VALIDATION_ERROR', '近况状态无效。');
    return success(await this.repository.listNowEntries(status.data));
  }

  async create(request: Request): Promise<Response> {
    const input = CreateNowEntryInputSchema.safeParse(await readJson(request));
    if (!input.success) return failure('VALIDATION_ERROR', '近况内容或字段格式无效。');
    return success({ entry: await this.repository.createNowEntry(input.data) }, 201);
  }

  async update(request: Request, rawId: string): Promise<Response> {
    const id = NowIdSchema.safeParse(Number(rawId));
    const input = UpdateNowEntryInputSchema.safeParse(await readJson(request));
    if (!id.success || !input.success) return failure('VALIDATION_ERROR', '近况编号或更新内容无效。');
    const entry = await this.repository.updateNowEntry(id.data, input.data);
    return entry ? success({ entry }) : failure('NOT_FOUND', '近况不存在。');
  }

  async reorder(request: Request): Promise<Response> {
    const input = ReorderNowEntriesInputSchema.safeParse(await readJson(request));
    if (!input.success) return failure('VALIDATION_ERROR', '排序请求格式无效。');
    const entries = await this.repository.reorderNowEntries(input.data);
    return entries ? success({ entries }) : failure('VALIDATION_ERROR', '部分近况不存在或状态已变化，请刷新列表后重试。');
  }

  async delete(rawId: string): Promise<Response> {
    const id = NowIdSchema.safeParse(Number(rawId));
    if (!id.success) return failure('VALIDATION_ERROR', '近况编号无效。');
    return await this.repository.deleteNowEntry(id.data)
      ? success({ deleted: true }) : failure('NOT_FOUND', '近况不存在。');
  }
}
