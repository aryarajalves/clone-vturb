export type LogLevelFilter = 'all' | 'error' | 'warning' | 'info'

export interface ContainerInfo {
  id: string
  name: string
  service: string
  image: string
  state: string
  status: string
  created_at?: string | null
}

export interface ContainerListResponse {
  docker_available: boolean
  message?: string | null
  containers: ContainerInfo[]
}

export interface LogLineItem {
  timestamp: string
  level: 'error' | 'warning' | 'info' | string
  message: string
  raw: string
}

export interface ContainerLogsResponse {
  docker_available: boolean
  container?: ContainerInfo | null
  lines: LogLineItem[]
  total_lines: number
  message?: string | null
}
