import os
import io
import re
import shutil
import uuid
import mimetypes
import logging
from pathlib import Path
from typing import Optional, BinaryIO
import boto3
from botocore.config import Config
from app.core.config import settings

logger = logging.getLogger("projetovturb")

# Diretório local padrão para fallback de desenvolvimento e testes
LOCAL_UPLOAD_DIR = Path(__file__).resolve().parent.parent.parent / "static" / "uploads"
LOCAL_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_UPLOAD_EXTENSIONS = {
    ".mp4", ".webm", ".mov", ".m4v",
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg",
}


class StorageService:
    def __init__(self):
        self._s3_client = None
        self._cors_configured = False

    def resolve_content_type(
        self, original_filename: str, content_type: Optional[str] = None
    ) -> str:
        """Resolve o Content-Type do arquivo usando o informado ou inferindo pela extensão."""
        if content_type:
            return content_type
        guessed_type, _ = mimetypes.guess_type(original_filename)
        return guessed_type or "application/octet-stream"

    def ensure_bucket_cors(self) -> None:
        """Configura regra CORS no bucket S3/Backblaze B2 (best-effort, uma vez por processo)."""
        if self._cors_configured:
            return
        try:
            s3 = self.get_s3_client()
            s3.put_bucket_cors(
                Bucket=settings.BACKBLAZE_BUCKET_NAME.strip(),
                CORSConfiguration={
                    "CORSRules": [
                        {
                            "AllowedHeaders": ["*"],
                            "AllowedMethods": ["PUT", "GET", "HEAD"],
                            "AllowedOrigins": ["*"],
                            "ExposeHeaders": ["ETag"],
                            "MaxAgeSeconds": 3600,
                        }
                    ]
                },
            )
            logger.info(
                f"CORS configurado no bucket Backblaze B2: bucket={settings.BACKBLAZE_BUCKET_NAME.strip()}"
            )
        except Exception as exc:
            logger.warning(
                f"Não foi possível configurar CORS automaticamente no bucket B2: {exc}"
            )
        finally:
            self._cors_configured = True

    def create_presigned_upload(
        self,
        original_filename: str,
        content_type: Optional[str] = None,
        expires_in: int = 900,
    ) -> Optional[dict]:
        """Gera URL pré-assinada (PUT) para upload direto do navegador ao Backblaze B2."""
        if not self.is_backblaze_configured():
            return None

        ext = Path(original_filename).suffix.lower()
        unique_key = f"{uuid.uuid4()}{ext}"
        resolved_ct = self.resolve_content_type(original_filename, content_type)
        bucket = settings.BACKBLAZE_BUCKET_NAME.strip()

        self.ensure_bucket_cors()

        try:
            s3 = self.get_s3_client()
            upload_url = s3.generate_presigned_url(
                "put_object",
                Params={
                    "Bucket": bucket,
                    "Key": unique_key,
                    "ContentType": resolved_ct,
                },
                ExpiresIn=expires_in,
                HttpMethod="PUT",
            )
            public_url = self.build_public_url(unique_key)
            logger.info(
                f"Presigned URL gerada para upload direto: bucket={bucket}, key={unique_key}"
            )
            return {
                "upload_url": upload_url,
                "public_url": public_url,
                "key": unique_key,
                "content_type": resolved_ct,
                "expires_in": expires_in,
            }
        except Exception as exc:
            logger.error(f"Erro ao gerar presigned URL para Backblaze B2: {exc}")
            return None

    def is_backblaze_configured(self) -> bool:
        """Verifica se todas as variáveis necessárias para o Backblaze B2 estão presentes."""
        return bool(
            settings.BACKBLAZE_KEY_ID
            and settings.BACKBLAZE_APPLICATION_KEY
            and settings.BACKBLAZE_BUCKET_NAME
            and settings.BACKBLAZE_ENDPOINT_URL
        )

    def get_s3_client(self):
        """Inicializa e retorna o cliente S3 configurado para o Backblaze B2."""
        if self._s3_client is None:
            endpoint = settings.BACKBLAZE_ENDPOINT_URL.strip()
            if not endpoint.startswith("http"):
                endpoint = f"https://{endpoint}"

            self._s3_client = boto3.client(
                "s3",
                endpoint_url=endpoint,
                aws_access_key_id=settings.BACKBLAZE_KEY_ID.strip(),
                aws_secret_access_key=settings.BACKBLAZE_APPLICATION_KEY.strip(),
                config=Config(
                    signature_version="s3v4",
                    s3={"addressing_style": "path"}
                ),
            )
        return self._s3_client

    def build_public_url(self, unique_key: str) -> str:
        """
        Monta a URL pública acessível para um arquivo armazenado no Backblaze B2.
        Garante conformidade com o formato de Friendly URLs exigido pelo Backblaze B2
        ao entregar através de CDN/Cloudflare (/file/<bucket>/<arquivo>).
        """
        bucket = settings.BACKBLAZE_BUCKET_NAME.strip()
        if settings.BACKBLAZE_CDN_URL:
            base_url = settings.BACKBLAZE_CDN_URL.strip().rstrip("/")
            # Se for endpoint S3 oficial (s3.*.backblazeb2.com), a API S3 não utiliza o segmento /file/
            if re.match(r"https?://s3\.[^/]+\.backblazeb2\.com", base_url):
                base_url = re.sub(r"(https?://s3\.[^/]+\.backblazeb2\.com)/file", r"\1", base_url)
                if not base_url.endswith(f"/{bucket}"):
                    base_url = f"{base_url}/{bucket}"
            else:
                # É um domínio customizado ou CDN Cloudflare (ex: midia.aryaraj.shop)
                # O Backblaze B2 exige obrigatoriamente o prefixo /file/<bucket>/ para Friendly URLs
                if f"/file/{bucket}" in base_url:
                    pass
                elif base_url.endswith(f"/{bucket}"):
                    base_url = re.sub(rf"/{re.escape(bucket)}$", f"/file/{bucket}", base_url)
                else:
                    base_url = f"{base_url}/file/{bucket}"
            return f"{base_url}/{unique_key}"

        endpoint = settings.BACKBLAZE_ENDPOINT_URL.strip().rstrip("/")
        if not endpoint.startswith("http"):
            endpoint = f"https://{endpoint}"
        return f"{endpoint}/{bucket}/{unique_key}"

    def upload_file(
        self,
        file_obj: BinaryIO,
        original_filename: str,
        content_type: Optional[str] = None
    ) -> str:
        """
        Realiza o upload de um arquivo para o Backblaze B2 (se configurado)
        ou faz o fallback automático para o armazenamento local em static/uploads/.
        Retorna a URL pública acessível do arquivo.
        """
        ext = Path(original_filename).suffix.lower()
        unique_key = f"{uuid.uuid4()}{ext}"
        content_type = self.resolve_content_type(original_filename, content_type)

        if self.is_backblaze_configured():
            try:
                if hasattr(file_obj, "seek"):
                    try:
                        file_obj.seek(0)
                    except Exception:
                        pass

                s3 = self.get_s3_client()
                logger.info(
                    f"Iniciando upload via streaming para Backblaze B2: bucket={settings.BACKBLAZE_BUCKET_NAME}, key={unique_key}"
                )

                s3.upload_fileobj(
                    file_obj,
                    settings.BACKBLAZE_BUCKET_NAME,
                    unique_key,
                    ExtraArgs={"ContentType": content_type},
                )

                public_url = self.build_public_url(unique_key)
                logger.info(f"Upload concluído com sucesso no Backblaze B2: {public_url}")
                return public_url

            except Exception as exc:
                logger.error(
                    f"Erro no upload para Backblaze B2: {exc}. Realizando fallback para armazenamento local."
                )

        # Fallback para armazenamento local em chunks de 1 MB (sem carregar arquivo inteiro na RAM)
        if hasattr(file_obj, "seek"):
            try:
                file_obj.seek(0)
            except Exception:
                pass

        destination = LOCAL_UPLOAD_DIR / unique_key
        with open(destination, "wb") as buffer:
            shutil.copyfileobj(file_obj, buffer, length=1024 * 1024)

        local_url = f"/static/uploads/{unique_key}"
        logger.info(f"Arquivo salvo com sucesso no storage local: {local_url}")
        return local_url


storage_service = StorageService()
