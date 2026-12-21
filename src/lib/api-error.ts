export type ApiErrorKind =
  | "validation"
  | "authentication"
  | "forbidden"
  | "network"
  | "timeout"
  | "cancelled"
  | "server"
  | "unknown";
export interface NormalizedApiError {
  kind: ApiErrorKind;
  message: string;
  status?: number;
  code?: string;
  fieldErrors: Record<string, string>;
}
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};
const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";
const safeMessage = (value: unknown): string => {
  const message = text(value);
  if (
    !message ||
    message.length > 500 ||
    /(?:Mongo(?:Server|Network|Selection)?Error|CastError|E11000|stack trace|ECONNREFUSED|password\s*[=:]|Bearer\s+|mongodb(?:\+srv)?:|\bat\s+\S+\s*\([^)]*:\d+)/i.test(
      message,
    )
  )
    return "";
  return message;
};

export const normalizeApiError = (
  error: unknown,
  fallback = "Unable to complete the request. Please try again.",
): NormalizedApiError => {
  const source = record(error);
  const response = record(source.response);
  const body = record(response.data ?? source.data);
  const statusValue = response.status ?? source.status;
  const status = typeof statusValue === "number" ? statusValue : undefined;
  const code = text(source.code || body.code);
  const fieldErrors: Record<string, string> = {};
  const backendErrors = body.fieldErrors ?? body.errors;
  if (Array.isArray(backendErrors)) {
    for (const entry of backendErrors) {
      const item = record(entry);
      const field = text(item.field || item.path || item.param);
      const message = safeMessage(item.message || item.msg);
      if (field && message) fieldErrors[field] = message;
    }
  } else {
    for (const [field, value] of Object.entries(record(backendErrors))) {
      const message = safeMessage(
        typeof value === "string" ? value : record(value).message,
      );
      if (message) fieldErrors[field] = message;
    }
  }
  const backendMessage =
    safeMessage(body.message) ||
    safeMessage(
      typeof body.error === "string" ? body.error : record(body.error).message,
    );
  const message = backendMessage || safeMessage(source.message);
  let kind: ApiErrorKind = "unknown";
  let result = message || fallback;
  if (code === "ERR_CANCELED" || source.name === "AbortError") {
    kind = "cancelled";
    result = "Request cancelled.";
  } else if (
    code === "ECONNABORTED" ||
    code === "ETIMEDOUT" ||
    /timeout|timed out/i.test(text(source.message))
  ) {
    kind = "timeout";
    result = "The request timed out. Please try again.";
  } else if (
    code === "ERR_NETWORK" ||
    (!status &&
      (source.request ||
        /network error|failed to fetch/i.test(text(source.message))))
  ) {
    kind = "network";
    result =
      "Unable to connect to the server. Please check your connection and try again.";
  } else if (status === 401 || source.message === "NO_TOKEN") {
    kind = "authentication";
    result =
      backendMessage || "Your session has expired. Please sign in again.";
  } else if (status === 403) {
    kind = "forbidden";
    result =
      backendMessage || "You do not have permission to perform this action.";
  } else if (status && status >= 500) {
    kind = "server";
    result =
      backendMessage &&
      !/^(internal server error|something went wrong)$/i.test(backendMessage)
        ? backendMessage
        : fallback;
  } else if (
    status === 400 ||
    status === 409 ||
    status === 422 ||
    body.success === false ||
    Object.keys(fieldErrors).length
  )
    kind = "validation";
  if (body.code === "FST_ERR_VALIDATION") {
    const match = text(body.message).match(
      /^(?:body|querystring|params)\/([\w]+)\s+(.+)$/,
    );
    if (match) {
      fieldErrors[match[1]] = `${match[1]} ${match[2]}`;
      result = fieldErrors[match[1]];
    }
  }
  return {
    kind,
    message: result,
    status,
    code: code || undefined,
    fieldErrors,
  };
};

export const getApiErrorMessage = (error: unknown, fallback?: string) =>
  normalizeApiError(error, fallback).message;
export const getApiFieldErrors = (error: unknown, fields: string[]) => {
  const normalized = normalizeApiError(error);
  const result: Record<string, string> = {};
  for (const [key, message] of Object.entries(normalized.fieldErrors)) {
    const match = fields.find(
      (field) => field.toLowerCase() === key.toLowerCase(),
    );
    if (match) result[match] = message;
  }
  if (!Object.keys(result).length && normalized.kind === "validation") {
    const aliases: Record<string, string[]> = {
      email: ["email", "adminEmail"],
      mobile: ["mobile", "phone", "adminMobile"],
      password: ["password", "newPassword", "adminPassword"],
      roomnumber: ["roomNumber"],
      gstin: ["gstin", "gstNumber"],
    };
    const lower = normalized.message.toLowerCase();
    for (const [word, candidates] of Object.entries(aliases)) {
      if (lower.includes(word)) {
        const match = candidates.find((field) => fields.includes(field));
        if (match) result[match] = normalized.message;
      }
    }
  }
  return result;
};

export const logClientError = (context: string, error: unknown) => {
  const { kind, status, code } = normalizeApiError(error);
  if (kind !== "cancelled") console.error(context, { kind, status, code });
};
