/**
 * HTTP 参考单一数据源（lautung/online-toolbox#24）：合并原 ee-utils.ts 的 HTTP_CODES
 * （35 条，本地电子工程版 http-status-codes 工具）与原 expanded-tool-utils.ts 的
 * HTTP_STATUS_REFERENCES（29 条，远程 http-ref 工具）为一张表。
 *
 * 英文短语统一 RFC 9110 现行口径：413 "Content Too Large"、422 "Unprocessable Content"；
 * 中文说明两版冲突时取信息量更高的一方，倾向远程 http-ref 的完整句式。
 * 消费方：src/components/tools/ee-tools.tsx（http-status-codes 工具）与
 * src/components/tools/expanded-text-tools.tsx（HttpReferenceTool）。
 */

export interface HttpStatusReference {
  code: number;
  phrase: string;
  category: string;
  description: string;
}

export interface HttpMethodReference {
  method: string;
  safe: boolean;
  idempotent: boolean;
  description: string;
}

export const HTTP_STATUS_REFERENCES: readonly HttpStatusReference[] = [
  { code: 100, phrase: "Continue", category: "1xx 信息", description: "请求的初始部分已收到，客户端可以继续发送。" },
  { code: 101, phrase: "Switching Protocols", category: "1xx 信息", description: "服务器同意切换协议（如升级 WebSocket）。" },
  { code: 200, phrase: "OK", category: "2xx 成功", description: "请求成功。" },
  { code: 201, phrase: "Created", category: "2xx 成功", description: "请求成功并创建了资源。" },
  { code: 202, phrase: "Accepted", category: "2xx 成功", description: "请求已接受，但处理尚未完成。" },
  { code: 204, phrase: "No Content", category: "2xx 成功", description: "请求成功，但没有响应内容。" },
  { code: 206, phrase: "Partial Content", category: "2xx 成功", description: "服务器返回了范围请求的一部分内容。" },
  { code: 301, phrase: "Moved Permanently", category: "3xx 重定向", description: "资源已永久移动到新的 URL。" },
  { code: 302, phrase: "Found", category: "3xx 重定向", description: "资源暂时位于另一个 URL。" },
  { code: 303, phrase: "See Other", category: "3xx 重定向", description: "使用 GET 方法访问另一个 URI。" },
  { code: 304, phrase: "Not Modified", category: "3xx 重定向", description: "资源未修改，可以使用缓存。" },
  { code: 307, phrase: "Temporary Redirect", category: "3xx 重定向", description: "临时重定向且必须保持原请求方法。" },
  { code: 308, phrase: "Permanent Redirect", category: "3xx 重定向", description: "永久重定向且必须保持原请求方法。" },
  { code: 400, phrase: "Bad Request", category: "4xx 客户端错误", description: "请求语法或参数无效。" },
  { code: 401, phrase: "Unauthorized", category: "4xx 客户端错误", description: "需要有效的身份认证凭据。" },
  { code: 403, phrase: "Forbidden", category: "4xx 客户端错误", description: "服务器理解请求，但拒绝执行。" },
  { code: 404, phrase: "Not Found", category: "4xx 客户端错误", description: "找不到请求的资源。" },
  { code: 405, phrase: "Method Not Allowed", category: "4xx 客户端错误", description: "资源不支持当前请求方法。" },
  { code: 408, phrase: "Request Timeout", category: "4xx 客户端错误", description: "服务器等待请求超时。" },
  { code: 409, phrase: "Conflict", category: "4xx 客户端错误", description: "请求与当前资源状态冲突。" },
  { code: 410, phrase: "Gone", category: "4xx 客户端错误", description: "资源已永久删除。" },
  { code: 413, phrase: "Content Too Large", category: "4xx 客户端错误", description: "请求内容超过服务器允许的大小。" },
  { code: 414, phrase: "URI Too Long", category: "4xx 客户端错误", description: "请求 URI 过长，服务器拒绝处理。" },
  { code: 415, phrase: "Unsupported Media Type", category: "4xx 客户端错误", description: "请求媒体类型不受支持。" },
  { code: 418, phrase: "I'm a teapot", category: "4xx 客户端错误", description: "我是一个茶壶（彩蛋，出自 RFC 2324）。" },
  { code: 422, phrase: "Unprocessable Content", category: "4xx 客户端错误", description: "语法正确，但语义校验失败。" },
  { code: 429, phrase: "Too Many Requests", category: "4xx 客户端错误", description: "请求频率超过限制（限流）。" },
  { code: 431, phrase: "Request Header Fields Too Large", category: "4xx 客户端错误", description: "请求头字段过大，服务器拒绝处理。" },
  { code: 451, phrase: "Unavailable For Legal Reasons", category: "4xx 客户端错误", description: "因法律原因该资源不可用。" },
  { code: 500, phrase: "Internal Server Error", category: "5xx 服务端错误", description: "服务器遇到未预期的错误。" },
  { code: 501, phrase: "Not Implemented", category: "5xx 服务端错误", description: "服务器不支持完成请求所需的能力。" },
  { code: 502, phrase: "Bad Gateway", category: "5xx 服务端错误", description: "网关从上游收到无效响应。" },
  { code: 503, phrase: "Service Unavailable", category: "5xx 服务端错误", description: "服务器暂时无法处理请求（如过载或维护）。" },
  { code: 504, phrase: "Gateway Timeout", category: "5xx 服务端错误", description: "网关等待上游响应超时。" },
  { code: 505, phrase: "HTTP Version Not Supported", category: "5xx 服务端错误", description: "请求使用的 HTTP 版本不受支持。" },
];

export const HTTP_METHOD_REFERENCES: readonly HttpMethodReference[] = [
  { method: "GET", safe: true, idempotent: true, description: "读取资源，不应产生服务端副作用。" },
  { method: "POST", safe: false, idempotent: false, description: "提交数据，常用于创建资源或触发动作。" },
  { method: "PUT", safe: false, idempotent: true, description: "用完整表示替换或创建资源。" },
  { method: "PATCH", safe: false, idempotent: false, description: "对资源进行部分修改。" },
  { method: "DELETE", safe: false, idempotent: true, description: "删除资源。" },
  { method: "HEAD", safe: true, idempotent: true, description: "只请求响应头，不返回响应体。" },
  { method: "OPTIONS", safe: true, idempotent: true, description: "查询目标资源支持的通信选项。" },
  { method: "TRACE", safe: true, idempotent: true, description: "回显请求链路，生产环境通常需要谨慎启用。" },
];

export function lookupHttpStatus(code: number): HttpStatusReference | undefined {
  return HTTP_STATUS_REFERENCES.find((entry) => entry.code === code);
}

export function searchHttpReference(query: string): { statuses: HttpStatusReference[]; methods: HttpMethodReference[] } {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) return { statuses: [...HTTP_STATUS_REFERENCES], methods: [...HTTP_METHOD_REFERENCES] };
  return {
    statuses: HTTP_STATUS_REFERENCES.filter((entry) => `${entry.code} ${entry.phrase} ${entry.category} ${entry.description}`.toLocaleLowerCase().includes(normalized)),
    methods: HTTP_METHOD_REFERENCES.filter((entry) => `${entry.method} ${entry.description}`.toLocaleLowerCase().includes(normalized)),
  };
}

/** 状态码筛选（ee-tools http-status-codes 工具用），口径与 searchHttpReference 的状态码一致。 */
export function filterHttpCodes(query: string): readonly HttpStatusReference[] {
  return searchHttpReference(query).statuses;
}
