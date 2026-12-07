"""API interna del worker: adaptador delgado sobre los servicios."""

from __future__ import annotations

from asyncio import Semaphore
from dataclasses import replace
from pathlib import Path
from shutil import rmtree
from tempfile import mkdtemp
from typing import Annotated, Any

from fastapi import APIRouter, FastAPI, File, Form, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from starlette.concurrency import run_in_threadpool

from statement_worker.config import WorkerSettings, get_settings
from statement_worker.domain.errors import (
    ArtifactAlreadyExistsError,
    ArtifactNotFoundError,
    DomainError,
    InvalidPdfError,
    PdfPageLimitError,
    PdfPasswordIncorrectError,
    PdfPasswordRequiredError,
    PdfSizeLimitError,
    UnsupportedDocumentError,
)
from statement_worker.extractors.registry import (
    available_strategy_ids,
    resolve_best_strategy,
    resolve_strategy,
    specialised_strategy_ids,
)
from statement_worker.services.page_limit import (
    MAX_PAGE_LIMIT,
    count_pdf_pages,
    enforce_page_limit,
)
from statement_worker.services.pdf_unlock import unlock_pdf
from statement_worker.services.source_file_name import normalize_source_file_name
from statement_worker.services.statement_job import (
    StatementJobOptions,
    StatementJobResult,
    discard_published_job,
    resolve_published_artifact,
    run_statement_job,
)

# Códigos numéricos explícitos: los nombres de Starlette cambian entre versiones.
HTTP_OK = 200
HTTP_NO_CONTENT = 204
HTTP_BAD_REQUEST = 400
HTTP_CONFLICT = 409
HTTP_CONTENT_TOO_LARGE = 413
HTTP_NOT_FOUND = 404
HTTP_UNPROCESSABLE_CONTENT = 422

API_TITLE = "EECC statement worker (internal)"
API_VERSION = "0.1.0"
_UPLOAD_CHUNK_BYTES = 1024 * 1024
# Holgado para cualquier contraseña de apertura real; corta lo que no lo es.
_MAX_PDF_PASSWORD_LENGTH = 128
# El mismo tope que acepta la API antes de recortar la etiqueta a 255 caracteres.
_MAX_SOURCE_FILE_NAME_LENGTH = 1024
_MEDIA_TYPES = {
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".csv": "text/csv; charset=utf-8",
    ".json": "application/json",
}

_STATUS_BY_ERROR: dict[type[DomainError], int] = {
    InvalidPdfError: HTTP_UNPROCESSABLE_CONTENT,
    PdfPasswordRequiredError: HTTP_UNPROCESSABLE_CONTENT,
    PdfPasswordIncorrectError: HTTP_UNPROCESSABLE_CONTENT,
    PdfSizeLimitError: HTTP_CONTENT_TOO_LARGE,
    PdfPageLimitError: HTTP_UNPROCESSABLE_CONTENT,
    UnsupportedDocumentError: HTTP_UNPROCESSABLE_CONTENT,
    ArtifactAlreadyExistsError: HTTP_CONFLICT,
    ArtifactNotFoundError: HTTP_NOT_FOUND,
}


_TRUE_FLAGS = frozenset({"true", "1", "on", "yes"})
_FALSE_FLAGS = frozenset({"false", "0", "off", "no"})


def _form_flag(value: str | None, *, default: bool) -> bool:
    """Bandera de formulario leída como texto, con el valor por defecto del código.

    No se declara como `bool`: desde FastAPI 0.15x un `bool` de formulario ausente
    vale `False` (semántica de casilla HTML sin marcar), sin importar su valor por
    defecto. La API no envía `export_xlsx` ni `export_csv`, así que ambos llegaban
    falsos y todo trabajo se rechazaba con `INVALID_JOB_OPTIONS`.
    """

    if value is None:
        return default
    normalized = value.strip().lower()
    if normalized in _TRUE_FLAGS:
        return True
    if normalized in _FALSE_FLAGS:
        return False
    raise ValueError("form flag must be true or false")


def _error_response(error: DomainError) -> JSONResponse:
    """Solo códigos de dominio y números públicos; nunca contenido ni trazas."""

    http_status = _STATUS_BY_ERROR.get(type(error), HTTP_BAD_REQUEST)
    return JSONResponse(
        status_code=http_status,
        content={"code": error.code, **error.public_details()},
    )


async def _store_upload(upload: UploadFile, destination: Path, *, max_bytes: int) -> None:
    written = 0
    with destination.open("wb") as handle:
        while True:
            chunk = await upload.read(_UPLOAD_CHUNK_BYTES)
            if not chunk:
                break
            written += len(chunk)
            if written > max_bytes:
                raise PdfSizeLimitError("The upload exceeds the configured size limit")
            handle.write(chunk)
    if written == 0:
        raise InvalidPdfError("The upload is empty")


def _process_document(
    stored: Path,
    *,
    requested: str | None,
    settings: WorkerSettings,
    options: StatementJobOptions,
    password: str | None,
    max_pages: int | None = None,
    watermark_above_pages: int | None = None,
) -> StatementJobResult:
    """Todo el trabajo bloqueante de un documento, aislado del bucle de eventos."""

    # La copia descifrada queda junto a la subida, así que se borra con ella.
    readable = unlock_pdf(stored, stored.with_name("unlocked.pdf"), password=password)
    # Antes de detectar y extraer: rechazar 400 páginas no debe costar leerlas.
    enforce_page_limit(readable, max_pages)
    if watermark_above_pages is not None:
        # La API manda las páginas gratis que le quedan a un Gratuito: si el
        # documento trae más, se convierte igual, pero con el Excel cubierto por la
        # marca de agua y sin CSV (el texto no puede llevarla). Va antes de calcular
        # la identidad del trabajo, que incluye la marca. Si pdfium no puede contar,
        # se marca por seguridad.
        page_count = count_pdf_pages(readable)
        if page_count is None or page_count > watermark_above_pages:
            options = replace(options, watermark=True, export_xlsx=True, export_csv=False)

    # Sin estrategia pedida, el documento decide: primero las plantillas
    # conocidas y solo después el respaldo genérico.
    strategy = (
        resolve_strategy(requested)
        if requested
        else resolve_best_strategy(readable, temporary_parent=settings.temporary_root)
    )
    return run_statement_job(
        readable,
        strategy=strategy,
        artifact_root=settings.artifact_root,
        options=options,
        temporary_root=settings.temporary_root,
        identity_source=stored,
    )


def create_app(settings: WorkerSettings | None = None) -> FastAPI:
    """Construye la aplicación con la configuración inyectada."""

    resolved_settings = settings or get_settings()
    resolved_settings.ensure_directories()

    application = FastAPI(title=API_TITLE, version=API_VERSION)
    application.state.settings = resolved_settings
    application.state.document_slots = Semaphore(resolved_settings.max_concurrent_documents)
    application.include_router(_build_router())

    @application.exception_handler(DomainError)
    async def _domain_error_handler(_request: Request, error: Exception) -> JSONResponse:
        assert isinstance(error, DomainError)
        return _error_response(error)

    return application


def _build_router() -> APIRouter:
    router = APIRouter()

    @router.get("/health")
    def health() -> dict[str, Any]:
        return {"status": "ok", "version": API_VERSION}

    @router.get("/internal/extractors")
    def extractors() -> dict[str, Any]:
        return {
            "extractors": list(available_strategy_ids()),
            "specialised": list(specialised_strategy_ids()),
        }

    @router.post("/internal/statements", status_code=HTTP_OK)
    async def process_statement(
        request: Request,
        document: Annotated[UploadFile, File(description="Estado de cuenta en PDF")],
        extractor_id: Annotated[str | None, Form()] = None,
        default_year: Annotated[int | None, Form()] = None,
        # Texto y no `bool`: ver `_form_flag`. Sin valor, se publican ambos formatos.
        export_xlsx: Annotated[str | None, Form()] = None,
        export_csv: Annotated[str | None, Form()] = None,
        # Solo abre el documento en memoria de este proceso: no se guarda, no se
        # registra y no entra en la identidad del trabajo.
        pdf_password: Annotated[str | None, Form()] = None,
        # Campo de texto y no el `filename` del multipart, que puede llegar leído
        # como Latin-1. Solo se escribe en la columna `Archivo` del Excel.
        source_file_name: Annotated[str | None, Form()] = None,
        # Páginas que admite la membresía de quien sube. Lo decide la API; el worker
        # solo cuenta y rechaza. Sin valor, no hay límite.
        max_pages: Annotated[int | None, Form()] = None,
        # Páginas gratis que le quedan a un Gratuito. Un documento más largo sale con
        # marca de agua y sin CSV. Lo decide la API; sin valor, nunca hay marca.
        watermark_above_pages: Annotated[int | None, Form()] = None,
    ) -> JSONResponse:
        settings: WorkerSettings = request.app.state.settings
        if (
            (pdf_password is not None and len(pdf_password) > _MAX_PDF_PASSWORD_LENGTH)
            or (
                source_file_name is not None
                and len(source_file_name) > _MAX_SOURCE_FILE_NAME_LENGTH
            )
            or (max_pages is not None and not 1 <= max_pages <= MAX_PAGE_LIMIT)
            or (
                watermark_above_pages is not None
                and not 0 <= watermark_above_pages <= MAX_PAGE_LIMIT
            )
        ):
            return JSONResponse(
                status_code=HTTP_UNPROCESSABLE_CONTENT,
                content={"code": "INVALID_JOB_OPTIONS"},
            )
        try:
            options = StatementJobOptions(
                default_year=default_year,
                export_xlsx=_form_flag(export_xlsx, default=True),
                export_csv=_form_flag(export_csv, default=True),
                max_bytes=settings.max_pdf_bytes,
                source_file_name=(
                    normalize_source_file_name(source_file_name) if source_file_name else None
                ),
            )
        except ValueError:
            return JSONResponse(
                status_code=HTTP_UNPROCESSABLE_CONTENT,
                content={"code": "INVALID_JOB_OPTIONS"},
            )

        requested = extractor_id or settings.default_extractor_id
        upload_directory = Path(mkdtemp(prefix="eecc_upload_", dir=settings.temporary_root))
        slots: Semaphore = request.app.state.document_slots
        try:
            stored = upload_directory / "upload.pdf"
            await _store_upload(document, stored, max_bytes=settings.max_pdf_bytes)
            # Un estado de cuenta real ocupa la CPU durante segundos. Fuera del bucle
            # de eventos, para que el servicio siga respondiendo mientras trabaja.
            async with slots:
                result = await run_in_threadpool(
                    _process_document,
                    stored,
                    requested=requested,
                    settings=settings,
                    options=options,
                    password=pdf_password or None,
                    max_pages=max_pages,
                    watermark_above_pages=watermark_above_pages,
                )
        finally:
            rmtree(upload_directory, ignore_errors=True)

        return JSONResponse(status_code=HTTP_OK, content=result.as_payload())

    @router.get("/internal/statements/{job_id}/artifacts/{name}")
    def download_artifact(request: Request, job_id: str, name: str) -> FileResponse:
        """Sirve un archivo ya publicado; el manifiesto decide qué es servible."""

        settings: WorkerSettings = request.app.state.settings
        path = resolve_published_artifact(settings.artifact_root, job_id, name)
        media_type = _MEDIA_TYPES.get(path.suffix, "application/octet-stream")
        return FileResponse(path, media_type=media_type, filename=path.name)

    @router.delete("/internal/statements/{job_id}", status_code=HTTP_NO_CONTENT)
    def discard_statement(request: Request, job_id: str) -> Response:
        """Borra los artefactos del trabajo. Para quien ya se los llevó y no quiere copia.

        Idempotente a propósito: descartar dos veces responde igual que descartar una.
        """

        settings: WorkerSettings = request.app.state.settings
        discard_published_job(settings.artifact_root, job_id)
        return Response(status_code=HTTP_NO_CONTENT)

    return router
