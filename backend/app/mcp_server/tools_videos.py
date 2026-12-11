import html
from typing import Any, Dict, Optional

from fastapi import HTTPException
from mcp.server.mcpserver import Context, MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp_types import ToolAnnotations
from pydantic import ValidationError

from app.api import videos as videos_api
from app.core.config import settings
from app.mcp_server.context import require_scope, run_with_db
from app.models.video import Video
from app.schemas.video import (
    PlayerSettings,
    PresignedUploadRequest,
    VideoCreate,
    VideoResponse,
    VideoUpdate,
)

READ_ONLY = ToolAnnotations(read_only_hint=True, destructive_hint=False)
WRITE = ToolAnnotations(read_only_hint=False, destructive_hint=False)
DESTRUCTIVE = ToolAnnotations(read_only_hint=False, destructive_hint=True)
VALID_PERIODS = ("today", "yesterday", "7d", "30d", "1y", "all", "custom")


def _call(fn, *args, **kwargs):
    """Executa uma função de rota existente convertendo HTTPException em erro legível para a IA."""
    try:
        return fn(*args, **kwargs)
    except HTTPException as exc:
        raise ToolError(str(exc.detail))


def _serialize_video(db, video: Video) -> Dict[str, Any]:
    payload = VideoResponse(
        id=video.id,
        title=video.title,
        video_url=video.video_url,
        thumbnail_url=video.thumbnail_url,
        duration=video.duration or 0.0,
        plays_count=videos_api.get_single_plays_count(db, video.id),
        player_settings=video.player_settings or {},
        created_at=video.created_at,
        updated_at=video.updated_at,
    )
    return payload.model_dump(mode="json")


def _get_video_or_error(db, video_id: str) -> Video:
    video = db.query(Video).filter(Video.id == video_id).first()
    if not video:
        raise ToolError(f"Vídeo '{video_id}' não encontrado.")
    return video


def _deep_merge(base: Dict[str, Any], changes: Dict[str, Any]) -> Dict[str, Any]:
    merged = dict(base)
    for key, value in changes.items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key] = _deep_merge(merged[key], value)
        else:
            merged[key] = value
    return merged


def _validate_period(periodo: str) -> str:
    clean = (periodo or "all").strip().lower()
    if clean not in VALID_PERIODS:
        raise ToolError(f"Período inválido: {periodo}. Use um de: {', '.join(VALID_PERIODS)}.")
    return clean


def build_iframe_embed(video_id: str, app_url: str, aspect_ratio: str, max_width: str) -> str:
    """Código de incorporação iframe responsivo (versão simplificada do gerador da aba Embed do painel)."""
    ratio_map = {"16:9": "56.25%", "9:16": "177.78%", "4:3": "75%", "1:1": "100%"}
    padding = ratio_map.get(aspect_ratio or "16:9", "56.25%")
    src = html.escape(f"{app_url}/embed/{video_id}", quote=True)
    width = html.escape(max_width or "100%", quote=True)
    return (
        f'<div id="vturb-wrapper-{video_id}" style="max-width:{width};width:100%;margin:0 auto;">\n'
        f'  <div style="position:relative;width:100%;padding-top:{padding};">\n'
        f'    <iframe src="{src}" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;" '
        f'allow="autoplay *; fullscreen *; encrypted-media *" allowfullscreen></iframe>\n'
        f"  </div>\n"
        f"</div>"
    )


def register_video_tools(mcp: MCPServer) -> None:
    @mcp.tool(title="Listar vídeos", annotations=READ_ONLY)
    def listar_videos(ctx: Context, busca: Optional[str] = None, limite: int = 50) -> Dict[str, Any]:
        """Lista os vídeos (VSLs) cadastrados, do mais recente ao mais antigo, com id, título e total de plays.

        Args:
            busca: Filtro opcional por parte do título.
            limite: Quantidade máxima de vídeos (1 a 200).
        """
        auth = require_scope(ctx, "videos:read")
        limit = max(1, min(int(limite or 50), 200))

        def _run(db, _actor):
            query = db.query(Video).order_by(Video.created_at.desc())
            if busca and busca.strip():
                query = query.filter(Video.title.ilike(f"%{busca.strip()}%"))
            items = query.limit(limit).all()
            plays_map = videos_api.get_plays_count_map(db)
            return {
                "total": len(items),
                "videos": [
                    {
                        "id": v.id,
                        "titulo": v.title,
                        "duracao_segundos": v.duration or 0.0,
                        "plays": plays_map.get(v.id, 0),
                        "criado_em": v.created_at.isoformat() if v.created_at else None,
                    }
                    for v in items
                ],
            }

        return run_with_db(auth, _run)

    @mcp.tool(title="Ver vídeo", annotations=READ_ONLY)
    def ver_video(ctx: Context, video_id: str) -> Dict[str, Any]:
        """Retorna os dados completos de um vídeo, incluindo todas as configurações do player
        (CTA, turbo, smart autoplay, pixels, domínios permitidos, capítulos e partes da VSL)."""
        auth = require_scope(ctx, "videos:read")
        return run_with_db(auth, lambda db, _a: _serialize_video(db, _get_video_or_error(db, video_id)))

    @mcp.tool(title="Criar vídeo por URL", annotations=WRITE)
    def criar_video(
        ctx: Context, titulo: str, video_url: str, thumbnail_url: Optional[str] = None
    ) -> Dict[str, Any]:
        """Cadastra um novo vídeo a partir de uma URL pública (MP4, CDN/Backblaze ou HLS).
        Para enviar um arquivo do computador, use antes gerar_link_upload."""
        auth = require_scope(ctx, "videos:write")

        def _run(db, actor):
            try:
                payload = VideoCreate(title=titulo, video_url=video_url, thumbnail_url=thumbnail_url)
            except ValidationError as exc:
                raise ToolError(f"Dados inválidos: {exc.errors()[0].get('msg')}")
            video = _call(videos_api.create_video, payload=payload, db=db, current_user=actor)
            return _serialize_video(db, video)

        return run_with_db(auth, _run)

    @mcp.tool(title="Atualizar vídeo", annotations=WRITE)
    def atualizar_video(
        ctx: Context,
        video_id: str,
        titulo: Optional[str] = None,
        video_url: Optional[str] = None,
        thumbnail_url: Optional[str] = None,
        configuracoes_player: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Atualiza título, URLs e/ou configurações do player de um vídeo.

        configuracoes_player é mesclado com as configurações atuais, então envie só o que muda.
        Exemplos: {"cta_enabled": true, "cta_time": 135, "cta_text": "Quero agora", "cta_link": "https://..."},
        {"turbo_enabled": true, "playback_rate": 1.25}, {"smart_autoplay": {"enabled": true}},
        {"domain_protection": {"enabled": true, "allowed_domains": ["meusite.com"]}}.
        Use ver_video para conhecer todos os campos disponíveis.
        """
        auth = require_scope(ctx, "videos:write")

        def _run(db, actor):
            video = _get_video_or_error(db, video_id)
            new_settings = None
            if configuracoes_player:
                merged = _deep_merge(video.player_settings or {}, configuracoes_player)
                try:
                    new_settings = PlayerSettings.model_validate(merged)
                except ValidationError as exc:
                    first = exc.errors()[0]
                    raise ToolError(f"Configuração inválida em {'.'.join(map(str, first['loc']))}: {first['msg']}")
            payload = VideoUpdate(
                title=titulo, video_url=video_url, thumbnail_url=thumbnail_url, player_settings=new_settings
            )
            updated = _call(videos_api.update_video, video_id=video_id, payload=payload, db=db, current_user=actor)
            return _serialize_video(db, updated)

        return run_with_db(auth, _run)

    @mcp.tool(title="Gerar link de upload", annotations=WRITE)
    def gerar_link_upload(ctx: Context, nome_arquivo: str, content_type: Optional[str] = None) -> Dict[str, Any]:
        """Gera uma URL pré-assinada (PUT, válida por 15 minutos) para enviar um arquivo de vídeo ou capa
        direto ao Backblaze B2. Depois do upload, use a public_url retornada em criar_video."""
        auth = require_scope(ctx, "videos:write")

        def _run(_db, actor):
            try:
                payload = PresignedUploadRequest(filename=nome_arquivo, content_type=content_type)
            except ValidationError as exc:
                raise ToolError(f"Dados inválidos: {exc.errors()[0].get('msg')}")
            result = _call(videos_api.create_presigned_upload_url, payload=payload, current_user=actor)
            if not result.direct_upload:
                raise ToolError("Upload direto indisponível: o Backblaze B2 não está configurado no servidor.")
            return result.model_dump(mode="json")

        return run_with_db(auth, _run)

    @mcp.tool(title="Gerar código de incorporação", annotations=READ_ONLY)
    def gerar_codigo_embed(ctx: Context, video_id: str, largura_maxima: str = "100%") -> Dict[str, Any]:
        """Gera o código iframe responsivo para colar a VSL em uma landing page.
        É uma versão simplificada: a aba Embed do painel continua gerando o código completo com scripts extras."""
        auth = require_scope(ctx, "videos:write")
        if not settings.PUBLIC_APP_URL:
            raise ToolError("PUBLIC_APP_URL não está configurada no servidor; não é possível montar a URL do player.")

        def _run(db, _actor):
            video = _get_video_or_error(db, video_id)
            aspect = (video.player_settings or {}).get("aspect_ratio") or "16:9"
            return {
                "video_id": video.id,
                "embed_url": f"{settings.PUBLIC_APP_URL}/embed/{video.id}",
                "codigo_iframe": build_iframe_embed(video.id, settings.PUBLIC_APP_URL, aspect, largura_maxima),
            }

        return run_with_db(auth, _run)

    @mcp.tool(title="Excluir vídeo", annotations=DESTRUCTIVE)
    def excluir_video(ctx: Context, video_id: str) -> Dict[str, Any]:
        """Exclui um vídeo permanentemente, junto com suas métricas e contatos. Não pode ser desfeito.
        Confirme com o usuário antes de usar."""
        auth = require_scope(ctx, "videos:delete")

        def _run(db, actor):
            video = _get_video_or_error(db, video_id)
            title = video.title
            _call(videos_api.delete_video, video_id=video_id, db=db, current_user=actor)
            return {"excluido": True, "video_id": video_id, "titulo": title}

        return run_with_db(auth, _run)

    @mcp.tool(title="Métricas do vídeo", annotations=READ_ONLY)
    def metricas_do_video(
        ctx: Context,
        video_id: str,
        periodo: str = "7d",
        data_inicio: Optional[str] = None,
        data_fim: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Métricas de uma VSL: impressões, plays, play rate, cliques/CTR, funil de retenção (25/50/75/100%),
        alcance da oferta (CTA), retenção por parte da VSL e horários de pico.

        Args:
            periodo: today, yesterday, 7d, 30d, 1y, all ou custom (horário de Brasília).
            data_inicio: YYYY-MM-DD, obrigatório quando periodo=custom.
            data_fim: YYYY-MM-DD, obrigatório quando periodo=custom.
        """
        auth = require_scope(ctx, "metrics:read")
        period = _validate_period(periodo)

        def _run(db, actor):
            result = _call(
                videos_api.get_video_metrics,
                video_id=video_id,
                period=period,
                start_date=data_inicio,
                end_date=data_fim,
                db=db,
                current_user=actor,
            )
            return result.model_dump(mode="json") if hasattr(result, "model_dump") else result

        return run_with_db(auth, _run)

    @mcp.tool(title="Listar contatos da VSL", annotations=READ_ONLY)
    def listar_contatos_da_vsl(
        ctx: Context,
        video_id: str,
        periodo: str = "all",
        busca: Optional[str] = None,
        pagina: int = 1,
        por_pagina: int = 50,
    ) -> Dict[str, Any]:
        """Lista os contatos (leads) que deram play na VSL: nome, telefone, lead_id, tempo assistido,
        % de retenção e se chegaram na oferta. Contém dados pessoais.

        Args:
            periodo: today, yesterday, 7d, 30d, 1y ou all.
            busca: Filtro por nome, telefone ou lead_id.
            pagina: Página (começa em 1).
            por_pagina: Itens por página (1 a 200).
        """
        auth = require_scope(ctx, "leads:read")
        period = _validate_period(periodo)

        def _run(db, actor):
            result = _call(
                videos_api.get_video_leads,
                video_id=video_id,
                period=period,
                start_date=None,
                end_date=None,
                page=max(1, int(pagina or 1)),
                page_size=max(1, min(int(por_pagina or 50), 200)),
                search=busca,
                db=db,
                current_user=actor,
            )
            return result.model_dump(mode="json") if hasattr(result, "model_dump") else result

        return run_with_db(auth, _run)
