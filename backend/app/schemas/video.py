from typing import Optional, Dict, Any, List
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict

class SmartAutoplaySettings(BaseModel):
    model_config = ConfigDict(extra="allow")
    enabled: bool = False
    mode: Optional[str] = "smart"  # 'smart' (chamada para desmutar) ou 'direct' (autoplay direto com som)
    text: str = "Seu vídeo já começou!"
    subtext: str = "Clique no botão abaixo para ativar o som"
    button_color: str = "#ef4444"
    button_text: str = "CLIQUE PARA OUVIR"
    restart_on_unmute: bool = True
    size: Optional[str] = "medium"

class FloatingPlayerSettings(BaseModel):
    model_config = ConfigDict(extra="allow")
    enabled: bool = False
    position: str = "bottom-right"
    width: int = 320
    closeable: bool = True

class PitchDelaySettings(BaseModel):
    model_config = ConfigDict(extra="allow")
    enabled: bool = False
    time: int = 60
    target_css_selector: str = ".delay-pitch"
    auto_scroll: bool = True
    scroll_offset: int = 50
    persistence: bool = True

class PixelEventConfig(BaseModel):
    model_config = ConfigDict(extra="allow")
    trigger: str
    event_name: str
    enabled: bool = True

class TrackingPixelsSettings(BaseModel):
    model_config = ConfigDict(extra="allow")
    enabled: bool = False
    facebook_pixel_id: Optional[str] = None
    google_analytics_id: Optional[str] = None
    tiktok_pixel_id: Optional[str] = None
    events: Optional[List[PixelEventConfig]] = None

class DomainProtectionSettings(BaseModel):
    model_config = ConfigDict(extra="allow")
    enabled: bool = False
    allowed_domains: List[str] = Field(default_factory=list)
    anti_download: bool = True

class PlayerControlsConfig(BaseModel):
    model_config = ConfigDict(extra="allow")
    rewind_10s: bool = True
    forward_10s: bool = True
    volume: bool = True
    fullscreen: bool = True
    speed_control: bool = True
    progress_bar: bool = True
    video_time: bool = True

class ChapterItem(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str
    time: str = "00:00"
    seconds: float = 0.0
    title: str = ""

class ChaptersSettings(BaseModel):
    model_config = ConfigDict(extra="allow")
    enabled: bool = False
    items: List[ChapterItem] = Field(default_factory=list)

class VslPartConfig(BaseModel):
    model_config = ConfigDict(extra="allow")
    id: str
    name: str
    start_seconds: int = Field(default=0, ge=0)
    is_offer: bool = False
    color: Optional[str] = None

class PlayerSettings(BaseModel):
    model_config = ConfigDict(extra="allow")
    primary_color: str = "#6366f1"
    autoplay: bool = False
    show_controls: bool = True
    border_radius: Optional[int] = 0
    aspect_ratio: Optional[str] = "16:9"
    cta_enabled: bool = False
    cta_time: int = 0
    cta_text: str = "Comprar Agora"
    cta_link: str = "https://example.com"
    turbo_enabled: Optional[bool] = False
    playback_rate: Optional[float] = 1.0
    smart_autoplay: Optional[SmartAutoplaySettings] = None
    floating_player: Optional[FloatingPlayerSettings] = None
    pitch_delay: Optional[PitchDelaySettings] = None
    tracking_pixels: Optional[TrackingPixelsSettings] = None
    domain_protection: Optional[DomainProtectionSettings] = None
    controls_config: Optional[PlayerControlsConfig] = None
    chapters: Optional[ChaptersSettings] = None
    vsl_parts: Optional[List[VslPartConfig]] = None
    transparent_background: Optional[bool] = False
    remove_black_bars: Optional[bool] = True
    fit_mode: Optional[str] = "cover"



class VideoCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    video_url: str = Field(..., min_length=1, max_length=1024)
    thumbnail_url: Optional[str] = Field(None, max_length=1024)
    duration: Optional[float] = 0.0
    player_settings: Optional[PlayerSettings] = None

class VideoUpdate(BaseModel):
    title: Optional[str] = None
    video_url: Optional[str] = None
    thumbnail_url: Optional[str] = None
    duration: Optional[float] = None
    player_settings: Optional[PlayerSettings] = None

class VideoResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    video_url: str
    thumbnail_url: Optional[str] = None
    duration: float
    plays_count: Optional[int] = 0
    player_settings: Dict[str, Any]
    created_at: datetime
    updated_at: datetime

class AnalyticsEventCreate(BaseModel):
    event_type: str = Field(..., description="impression, play, progress_25, progress_50, progress_75, progress_100, click")
    watch_time_seconds: Optional[float] = 0.0
    session_id: Optional[str] = None
    referer: Optional[str] = None
    lead_id: Optional[str] = None
    name: Optional[str] = None
    phone: Optional[str] = None


class HourlyMetric(BaseModel):
    hour: int
    label: str
    impressions: int
    plays: int
    clicks: int = 0

class PeakHour(BaseModel):
    hour: int
    label: str
    impressions: int
    plays: int
    total_activity: int

class CtaMetric(BaseModel):
    cta_time_seconds: int
    cta_time_formatted: str
    audience_reached: int
    retention_percent: float

class VslPartMetric(BaseModel):
    id: str
    name: str
    start_seconds: int
    end_seconds: Optional[int] = None
    start_formatted: str
    end_formatted: Optional[str] = None
    is_offer: bool = False
    color: Optional[str] = None
    audience_reached: int
    retention_percent: float

class VideoMetricsResponse(BaseModel):
    video_id: str
    period: Optional[str] = "all"
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    timezone: str = "America/Sao_Paulo (Horário de Brasília / UTC-3)"
    total_impressions: int
    unique_impressions: int
    total_plays: int
    unique_plays: int
    play_rate: float
    total_clicks: int
    ctr: float
    avg_watch_time_seconds: float
    retention: Dict[str, int]
    hourly_distribution: List[HourlyMetric] = []
    peak_hour: Optional[PeakHour] = None
    cta_metric: Optional[CtaMetric] = None
    vsl_parts_metrics: List[VslPartMetric] = []


class BulkDeleteRequest(BaseModel):
    video_ids: List[str] = Field(..., min_length=1)


class BulkDeleteResponse(BaseModel):
    deleted_count: int
    deleted_ids: List[str]


class VideoLeadPlayPayload(BaseModel):
    event: str = Field(default="vsl_play", description="Nome do evento (ex: vsl_play)")
    video_id: str = Field(..., description="ID do vídeo")
    name: Optional[str] = Field(None, description="Nome do contato")
    phone: Optional[str] = Field(None, description="Número de telefone / WhatsApp do contato")
    lead_id: Optional[str] = Field(None, description="Identificador único do lead")
    session_id: Optional[str] = Field(None, description="Identificador da sessão do player")
    watch_time_seconds: Optional[float] = Field(default=0.0, description="Tempo assistido em segundos")
    progress_percent: Optional[float] = Field(default=0.0, description="Porcentagem de progresso na VSL")


class VideoLeadItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    video_id: str
    lead_id: Optional[str] = None
    name: Optional[str] = None
    phone: Optional[str] = None
    session_id: Optional[str] = None
    event: str
    watch_time_seconds: float
    max_progress_percent: float
    reached_cta: bool
    play_count: int
    first_play_at: Optional[datetime] = None
    last_seen_at: Optional[datetime] = None
    created_at: datetime


class VideoLeadsListResponse(BaseModel):
    video_id: str
    total_leads: int
    leads_reached_cta: int
    leads: List[VideoLeadItemResponse]
    page: Optional[int] = None
    page_size: Optional[int] = None
    total_pages: Optional[int] = None
    avg_retention_percent: Optional[float] = 0.0


class PresignedUploadRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    content_type: Optional[str] = None


class PresignedUploadResponse(BaseModel):
    direct_upload: bool
    upload_url: Optional[str] = None
    public_url: Optional[str] = None
    key: Optional[str] = None
    content_type: Optional[str] = None
    expires_in: Optional[int] = None



