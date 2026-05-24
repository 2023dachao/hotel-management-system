import { NextResponse } from "next/server";

export type ApiErrorField = {
  field: string;
  message: string;
};

export type ApiErrorInput = {
  status: number;
  code: string;
  message: string;
  details?: string;
  fields?: ApiErrorField[];
};

function getRequestId(request: Request) {
  return request.headers.get("x-request-id") ?? crypto.randomUUID();
}

function getTimestamp() {
  return new Date().toISOString();
}

export function apiSuccess<TData>(
  request: Request,
  data: TData,
  init?: ResponseInit
) {
  const status = init?.status ?? 200;

  return NextResponse.json(
    {
      success: true,
      data,
      meta: {
        requestId: getRequestId(request),
        timestamp: getTimestamp()
      }
    },
    {
      ...init,
      status
    }
  );
}

export function apiError(request: Request, error: ApiErrorInput) {
  return NextResponse.json(
    {
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
        fields: error.fields ?? []
      },
      meta: {
        requestId: getRequestId(request),
        timestamp: getTimestamp()
      }
    },
    {
      status: error.status
    }
  );
}
