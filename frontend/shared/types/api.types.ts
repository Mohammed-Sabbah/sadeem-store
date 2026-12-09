export interface ServiceResult<T> {
  success: boolean;
  message?: string;
  data?: T;
  details?: Record<string, unknown> | null;
  errors?: Record<string, string[]> | Array<unknown> | null;
  statusCode?: number;
}
