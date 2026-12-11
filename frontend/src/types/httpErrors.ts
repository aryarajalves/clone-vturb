export type HttpErrorStatusGroup = 'all' | '5xx' | '429' | '404' | '4xx'

export interface HttpErrorItem {
  id: number
  method: string
  path: string
  query_string?: string | null
  status_code: number
  detail?: string | null
  client_ip?: string | null
  user_agent?: string | null
  duration_ms: number
  created_at?: string | null
  created_at_brt?: string | null
}

export interface HttpErrorsSummary {
  total_all: number
  count_5xx: number
  count_429: number
  count_4xx: number
}

export interface PaginatedHttpErrorsResponse {
  items: HttpErrorItem[]
  total: number
  page: number
  limit: number
  total_pages: number
  summary: HttpErrorsSummary
}
