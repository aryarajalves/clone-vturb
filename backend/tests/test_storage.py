import io
from unittest.mock import patch, MagicMock
from app.services.storage import StorageService
from app.core.config import settings


def test_storage_service_fallback_to_local(tmp_path):
    # Garante que as configurações estejam vazias para testar o fallback
    with patch.object(settings, "BACKBLAZE_KEY_ID", ""), \
         patch.object(settings, "BACKBLAZE_APPLICATION_KEY", ""), \
         patch.object(settings, "BACKBLAZE_BUCKET_NAME", ""), \
         patch.object(settings, "BACKBLAZE_ENDPOINT_URL", ""):

        service = StorageService()
        assert not service.is_backblaze_configured()

        dummy_file = io.BytesIO(b"conteudo de teste de video")
        result_url = service.upload_file(
            file_obj=dummy_file,
            original_filename="teste_video.mp4",
            content_type="video/mp4"
        )

        assert result_url.startswith("/static/uploads/")
        assert result_url.endswith(".mp4")


def test_storage_service_upload_to_backblaze_with_cdn():
    mock_s3 = MagicMock()

    with patch.object(settings, "BACKBLAZE_KEY_ID", "key123"), \
         patch.object(settings, "BACKBLAZE_APPLICATION_KEY", "secret123"), \
         patch.object(settings, "BACKBLAZE_BUCKET_NAME", "meu-bucket-vturb"), \
         patch.object(settings, "BACKBLAZE_ENDPOINT_URL", "https://s3.us-east-005.backblazeb2.com"), \
         patch.object(settings, "BACKBLAZE_CDN_URL", "https://videos.meudominio.com"):

        service = StorageService()
        assert service.is_backblaze_configured()

        # Injeta o mock do cliente S3
        service._s3_client = mock_s3

        dummy_file = io.BytesIO(b"video mp4 bytes")
        result_url = service.upload_file(
            file_obj=dummy_file,
            original_filename="vsl_alta_conversao.mp4",
            content_type="video/mp4"
        )

        # Verifica se o método upload_fileobj do S3 foi chamado corretamente
        mock_s3.upload_fileobj.assert_called_once()
        args, kwargs = mock_s3.upload_fileobj.call_args
        assert args[1] == "meu-bucket-vturb"  # Bucket
        assert args[2].endswith(".mp4")        # Chave do arquivo
        assert kwargs["ExtraArgs"]["ContentType"] == "video/mp4"

        # Verifica a URL retornada com o domínio de CDN no formato amigável exigido pelo Backblaze B2
        assert result_url.startswith("https://videos.meudominio.com/file/meu-bucket-vturb/")
        assert result_url.endswith(".mp4")


def test_storage_service_upload_to_backblaze_with_cdn_missing_file_prefix():
    """Valida que uma CDN configurada como https://midia.dominio.com/bucket ganha /file/ automaticamente."""
    mock_s3 = MagicMock()

    with patch.object(settings, "BACKBLAZE_KEY_ID", "key123"), \
         patch.object(settings, "BACKBLAZE_APPLICATION_KEY", "secret123"), \
         patch.object(settings, "BACKBLAZE_BUCKET_NAME", "zap-voice"), \
         patch.object(settings, "BACKBLAZE_ENDPOINT_URL", "https://s3.us-west-004.backblazeb2.com"), \
         patch.object(settings, "BACKBLAZE_CDN_URL", "https://midia.aryaraj.shop/zap-voice"):

        service = StorageService()
        service._s3_client = mock_s3

        dummy_file = io.BytesIO(b"video bytes")
        result_url = service.upload_file(
            file_obj=dummy_file,
            original_filename="vsl.mp4",
            content_type="video/mp4"
        )

        assert result_url.startswith("https://midia.aryaraj.shop/file/zap-voice/")
        assert result_url.endswith(".mp4")


def test_storage_service_upload_to_backblaze_with_cdn_already_has_file_prefix():
    """Valida que uma CDN já contendo /file/<bucket> é mantida perfeitamente intacta."""
    mock_s3 = MagicMock()

    with patch.object(settings, "BACKBLAZE_KEY_ID", "key123"), \
         patch.object(settings, "BACKBLAZE_APPLICATION_KEY", "secret123"), \
         patch.object(settings, "BACKBLAZE_BUCKET_NAME", "zap-voice"), \
         patch.object(settings, "BACKBLAZE_ENDPOINT_URL", "https://s3.us-west-004.backblazeb2.com"), \
         patch.object(settings, "BACKBLAZE_CDN_URL", "https://midia.aryaraj.shop/file/zap-voice"):

        service = StorageService()
        service._s3_client = mock_s3

        dummy_file = io.BytesIO(b"imagem bytes")
        result_url = service.upload_file(
            file_obj=dummy_file,
            original_filename="capa.jpg",
            content_type="image/jpeg"
        )

        assert result_url.startswith("https://midia.aryaraj.shop/file/zap-voice/")
        assert result_url.endswith(".jpg")


def test_storage_service_upload_to_backblaze_direct_endpoint():
    mock_s3 = MagicMock()

    with patch.object(settings, "BACKBLAZE_KEY_ID", "key123"), \
         patch.object(settings, "BACKBLAZE_APPLICATION_KEY", "secret123"), \
         patch.object(settings, "BACKBLAZE_BUCKET_NAME", "meu-bucket-vturb"), \
         patch.object(settings, "BACKBLAZE_ENDPOINT_URL", "https://s3.us-east-005.backblazeb2.com"), \
         patch.object(settings, "BACKBLAZE_CDN_URL", ""):

        service = StorageService()
        assert service.is_backblaze_configured()

        service._s3_client = mock_s3

        dummy_file = io.BytesIO(b"thumbnail image bytes")
        result_url = service.upload_file(
            file_obj=dummy_file,
            original_filename="capa.jpg",
            content_type="image/jpeg"
        )

        mock_s3.upload_fileobj.assert_called_once()
        # Sem CDN, usa o endpoint direto: https://s3.us-east-005.backblazeb2.com/meu-bucket-vturb/...
        assert result_url.startswith("https://s3.us-east-005.backblazeb2.com/meu-bucket-vturb/")
        assert result_url.endswith(".jpg")


def test_storage_service_upload_sanitizes_b2_s3_file_segment():
    mock_s3 = MagicMock()

    # Simula configuração errônea com /file/ em endpoint S3 do Backblaze
    with patch.object(settings, "BACKBLAZE_KEY_ID", "key123"), \
         patch.object(settings, "BACKBLAZE_APPLICATION_KEY", "secret123"), \
         patch.object(settings, "BACKBLAZE_BUCKET_NAME", "zap-voice"), \
         patch.object(settings, "BACKBLAZE_ENDPOINT_URL", "https://s3.us-west-004.backblazeb2.com"), \
         patch.object(settings, "BACKBLAZE_CDN_URL", "https://s3.us-west-004.backblazeb2.com/file/zap-voice"):

        service = StorageService()
        assert service.is_backblaze_configured()

        service._s3_client = mock_s3

        dummy_file = io.BytesIO(b"conteudo video")
        result_url = service.upload_file(
            file_obj=dummy_file,
            original_filename="video_teste.mp4",
            content_type="video/mp4"
        )

        mock_s3.upload_fileobj.assert_called_once()
        # Garante que o segmento /file/ foi removido para não quebrar na API S3 do Backblaze
        assert result_url.startswith("https://s3.us-west-004.backblazeb2.com/zap-voice/")
        assert not result_url.startswith("https://s3.us-west-004.backblazeb2.com/file/")
        assert result_url.endswith(".mp4")


def test_create_presigned_upload_returns_none_when_not_configured():
    with patch.object(settings, "BACKBLAZE_KEY_ID", ""), \
         patch.object(settings, "BACKBLAZE_APPLICATION_KEY", ""), \
         patch.object(settings, "BACKBLAZE_BUCKET_NAME", ""), \
         patch.object(settings, "BACKBLAZE_ENDPOINT_URL", ""):

        service = StorageService()
        assert service.create_presigned_upload("video.mp4", "video/mp4") is None


def test_create_presigned_upload_success_with_cors_and_cdn():
    mock_s3 = MagicMock()
    mock_s3.generate_presigned_url.return_value = "https://s3.us-west-004.backblazeb2.com/zap-voice/uuid.mp4?X-Amz-Signature=abc"

    with patch.object(settings, "BACKBLAZE_KEY_ID", "key123"), \
         patch.object(settings, "BACKBLAZE_APPLICATION_KEY", "secret123"), \
         patch.object(settings, "BACKBLAZE_BUCKET_NAME", "zap-voice"), \
         patch.object(settings, "BACKBLAZE_ENDPOINT_URL", "https://s3.us-west-004.backblazeb2.com"), \
         patch.object(settings, "BACKBLAZE_CDN_URL", "https://midia.aryaraj.shop/file/zap-voice"):

        service = StorageService()
        service._s3_client = mock_s3

        result = service.create_presigned_upload("vsl_teste.mp4", "video/mp4")

        assert result is not None
        assert result["upload_url"].startswith("https://s3.us-west-004.backblazeb2.com/")
        assert result["public_url"].startswith("https://midia.aryaraj.shop/file/zap-voice/")
        assert result["public_url"].endswith(".mp4")
        assert result["key"].endswith(".mp4")
        assert result["content_type"] == "video/mp4"
        assert result["expires_in"] == 900

        mock_s3.put_bucket_cors.assert_called_once()
        mock_s3.generate_presigned_url.assert_called_once_with(
            "put_object",
            Params={
                "Bucket": "zap-voice",
                "Key": result["key"],
                "ContentType": "video/mp4",
            },
            ExpiresIn=900,
            HttpMethod="PUT",
        )


def test_create_presigned_upload_ignores_cors_error_best_effort():
    mock_s3 = MagicMock()
    mock_s3.put_bucket_cors.side_effect = RuntimeError("AccessDenied")
    mock_s3.generate_presigned_url.return_value = "https://s3.us-west-004.backblazeb2.com/zap-voice/uuid.mp4?sig=1"

    with patch.object(settings, "BACKBLAZE_KEY_ID", "key123"), \
         patch.object(settings, "BACKBLAZE_APPLICATION_KEY", "secret123"), \
         patch.object(settings, "BACKBLAZE_BUCKET_NAME", "zap-voice"), \
         patch.object(settings, "BACKBLAZE_ENDPOINT_URL", "https://s3.us-west-004.backblazeb2.com"), \
         patch.object(settings, "BACKBLAZE_CDN_URL", ""):

        service = StorageService()
        service._s3_client = mock_s3

        result = service.create_presigned_upload("vsl.mp4")
        assert result is not None
        assert result["content_type"] == "video/mp4"
        # Não tenta put_bucket_cors novamente após marcar como configurado
        service.create_presigned_upload("vsl2.mp4")
        assert mock_s3.put_bucket_cors.call_count == 1


def test_upload_file_streams_without_reading_entire_file_into_ram():
    mock_s3 = MagicMock()
    stream_mock = MagicMock()
    stream_mock.read.side_effect = AssertionError("Não deve ler o arquivo inteiro na RAM via .read()")

    with patch.object(settings, "BACKBLAZE_KEY_ID", "key123"), \
         patch.object(settings, "BACKBLAZE_APPLICATION_KEY", "secret123"), \
         patch.object(settings, "BACKBLAZE_BUCKET_NAME", "zap-voice"), \
         patch.object(settings, "BACKBLAZE_ENDPOINT_URL", "https://s3.us-west-004.backblazeb2.com"), \
         patch.object(settings, "BACKBLAZE_CDN_URL", ""):

        service = StorageService()
        service._s3_client = mock_s3

        result_url = service.upload_file(
            file_obj=stream_mock,
            original_filename="grande.mp4",
            content_type="video/mp4",
        )

        assert result_url.endswith(".mp4")
        mock_s3.upload_fileobj.assert_called_once()
        assert mock_s3.upload_fileobj.call_args[0][0] is stream_mock


