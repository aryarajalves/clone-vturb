export interface InfraHardwareMetrics {
  ram_used_gb: number
  ram_total_gb: number
  ram_free_gb: number
  ram_percent: number
  api_container_ram_mb: number
  cpu_percent: number
  cpu_cores: number
}

export interface InfraDatabaseMetrics {
  database_name: string
  pool_active: number
  pool_idle: number
  pool_project_open: number
  pool_max_simultaneous: number
  pool_percent: number
  uvicorn_workers: number
  pool_base_total: number
  pool_base_per_worker: number
  overflow_total: number
  overflow_per_worker: number
  global_connections_total: number
  global_connections_active: number
  global_connections_idle: number
  project_size_bytes: number
  project_size_human: string
  cluster_size_bytes: number
  cluster_size_human: string
}

export interface InfraDailyPeaks {
  peak_date: string
  max_ram_percent: number
  max_ram_used_gb: number
  max_ram_at_brt: string | null
  max_cpu_percent: number
  max_cpu_at_brt: string | null
  max_pool_active: number
  max_pool_percent: number
  max_pool_at_brt: string | null
}

export interface InfraAlertConfig {
  webhook_active: boolean
  pool_alert_enabled: boolean
  pool_threshold_percent: number
  ram_alert_enabled: boolean
  ram_threshold_percent: number
  cpu_alert_enabled: boolean
  cpu_threshold_percent: number
  cooldown_minutes: number
  webhook_url: string
}

export interface InfraMetricsSnapshot {
  hardware: InfraHardwareMetrics
  database: InfraDatabaseMetrics
  peaks_today: InfraDailyPeaks
  alerts_summary: InfraAlertConfig
  collected_at_brt: string
}

export interface InfraAlertUpdatePayload {
  pool_alert_enabled: boolean
  pool_threshold_percent: number
  ram_alert_enabled: boolean
  ram_threshold_percent: number
  cpu_alert_enabled: boolean
  cpu_threshold_percent: number
  cooldown_minutes: number
  webhook_url: string
}
