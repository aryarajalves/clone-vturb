export interface AuditIssue {
  severity: 'error' | 'warning'
  category: string
  section: string
  video_id?: string
  video_title?: string
  message: string
  recommendation: string
}

export interface AuditVideoPerf {
  video_id: string
  title: string
  analytics_count: number
  leads_count: number
  db_ms: number
  sql_queries: number
  status: 'fast' | 'attention' | 'slow'
}

export interface AuditIntegrationStatus {
  name: string
  status: 'ok' | 'warning' | 'error'
  detail: string
}

export interface AuditChecklistItem {
  key: string
  title: string
  status: 'ok' | 'warning' | 'error'
  detail: string
}

export interface UiAuditSectionResult {
  id: string
  label: string
  buttons_tested: number
  duration_ms: number
  status: 'ok' | 'error'
  errors: string[]
}

export interface UiAuditReport {
  duration_ms: number
  total_sections: number
  ok_sections: number
  total_buttons_tested: number
  sections: UiAuditSectionResult[]
}

export interface AuditPerfMetrics {
  vitrine_ms?: number
  avg_ttfb_ms?: number
  simulation?: {
    ok: boolean
    duration_ms: number
    detail: string
  }
  video_perf?: AuditVideoPerf[]
  integrations?: AuditIntegrationStatus[]
  checklist?: AuditChecklistItem[]
  ui_audit?: UiAuditReport | null
}

export interface SystemHealthAuditRecord {
  id: number
  trigger_type: 'manual' | 'scheduled' | string
  scope_label: string
  status: 'ok' | 'warning' | 'critical'
  triggered_by_user_id?: string | null
  duration_ms: number
  videos_checked: number
  videos_healthy: number
  error_count: number
  warning_count: number
  avg_db_query_ms: number
  max_db_query_ms: number
  total_sql_queries: number
  issues: AuditIssue[]
  perf_metrics: AuditPerfMetrics
  created_at?: string | null
  created_at_brt?: string | null
}

export interface PaginatedAuditHistory {
  items: SystemHealthAuditRecord[]
  total: number
  page: number
  limit: number
  total_pages: number
}
