from hashlib import sha256
from importlib import import_module, reload
from pathlib import Path
from shutil import rmtree
from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient
from tests.support.synthetic_bbva_pdf import create_synthetic_bbva_pdf
from tests.support.synthetic_bcp_pdf import create_synthetic_bcp_pdf
from tests.support.synthetic_other_bank_pdf import create_synthetic_other_bank_pdf

from statement_worker.api import API_TITLE, API_VERSION, create_app
from statement_worker.config import WorkerSettings, get_settings
from statement_worker.extractors.registry import DEFAULT_STRATEGY_ID


class InternalApiTests(TestCase):
    def setUp(self) -> None:
        self.directory = Path.cwd() / f".test_api_{uuid4().hex}"
        self.directory.mkdir()
        self.addCleanup(rmtree, self.directory, True)
        self.settings = WorkerSettings(
            artifact_root=self.directory / "artifacts",
            temporary_root=self.directory / "tmp",
            max_pdf_bytes=2 * 1024 * 1024,
        )
        self.client = TestClient(create_app(self.settings))
        self.addCleanup(self.client.close)
        self.pdf_path = self.directory / "statement.pdf"
        create_synthetic_bcp_pdf(self.pdf_path)

    def _upload(self, content: bytes | None = None, **fields: object) -> object:
        payload = content if content is not None else self.pdf_path.read_bytes()
        return self.client.post(
            "/internal/statements",
            files={"document": ("statement.pdf", payload, "application/pdf")},
            data=fields,
        )

    def test_health_and_extractor_listing(self) -> None:
        health = self.client.get("/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json(), {"status": "ok", "version": API_VERSION})

        extractors = self.client.get("/internal/extractors")
        self.assertEqual(extractors.status_code, 200)
        self.assertIn(DEFAULT_STRATEGY_ID, extractors.json()["extractors"])

    def test_processing_a_statement_returns_a_safe_payload(self) -> None:
        response = self._upload()

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["status"], "SUCCEEDED")
        self.assertEqual(payload["extractor_id"], DEFAULT_STRATEGY_ID)
        self.assertEqual(payload["movement_count"], 1)
        self.assertEqual(payload["page_count"], 1)
        self.assertFalse(payload["reused"])
        self.assertEqual(len(payload["artifacts"]), 5)
        self.assertTrue(all(check["status"] == "PASSED" for check in payload["checks"]))

        serialized = response.text
        for forbidden in ("SALDO ANTERIOR", "OPERACION SINTETICA", str(self.directory)):
            with self.subTest(forbidden=forbidden):
                self.assertNotIn(forbidden, serialized)

        job_directory = self.settings.artifact_root / payload["job_id"]
        self.assertTrue((job_directory / "statement.xlsx").is_file())
        self.assertTrue((job_directory / "statement_Movimientos.csv").is_file())

    def test_discarding_a_job_removes_everything_it_published(self) -> None:
        payload = self._upload().json()
        job_id = payload["job_id"]
        job_directory = self.settings.artifact_root / job_id
        self.assertTrue(job_directory.is_dir())

        discarded = self.client.delete(f"/internal/statements/{job_id}")

        self.assertEqual(discarded.status_code, 204)
        self.assertFalse(job_directory.exists())
        artifact = self.client.get(f"/internal/statements/{job_id}/artifacts/statement.xlsx")
        self.assertEqual(artifact.status_code, 404)

    def test_discarding_is_idempotent_and_rejects_a_malformed_identifier(self) -> None:
        job_id = self._upload().json()["job_id"]
        self.assertEqual(self.client.delete(f"/internal/statements/{job_id}").status_code, 204)
        # Descartar dos veces responde igual: quien limpia no necesita saber si llegó tarde.
        self.assertEqual(self.client.delete(f"/internal/statements/{job_id}").status_code, 204)

        rejected = self.client.delete("/internal/statements/no-es-un-identificador")
        self.assertEqual(rejected.status_code, 404)
        self.assertEqual(rejected.json()["code"], "ARTIFACT_NOT_FOUND")

    def test_repeating_the_same_upload_reuses_the_job(self) -> None:
        first = self._upload().json()
        second = self._upload().json()

        self.assertEqual(second["job_id"], first["job_id"])
        self.assertFalse(first["reused"])
        self.assertTrue(second["reused"])

    def test_without_export_flags_both_formats_are_published(self) -> None:
        # Regresión de producción: la API no envía las banderas y FastAPI 0.15x lee
        # un `bool` de formulario ausente como `False`. Sin banderas, ambos formatos.
        payload = self._upload().json()

        self.assertEqual(
            sorted({artifact["kind"] for artifact in payload["artifacts"]}), ["CSV", "XLSX"]
        )

    def test_export_flags_accept_usual_spellings_and_reject_the_rest(self) -> None:
        for value in ("0", "off", "no", "False"):
            with self.subTest(value=value):
                payload = self._upload(export_csv=value).json()
                self.assertEqual([artifact["kind"] for artifact in payload["artifacts"]], ["XLSX"])
        rejected = self._upload(export_csv="tal vez")
        self.assertEqual(rejected.status_code, 422)
        self.assertEqual(rejected.json(), {"code": "INVALID_JOB_OPTIONS"})

    def test_only_requested_formats_are_published(self) -> None:
        payload = self._upload(export_csv="false").json()

        self.assertEqual([artifact["kind"] for artifact in payload["artifacts"]], ["XLSX"])

    def test_temporary_uploads_are_always_removed(self) -> None:
        self._upload()

        self.assertEqual(list((self.directory / "tmp").glob("eecc_upload_*")), [])
        self.assertEqual(list((self.directory / "tmp").glob("eecc_job_*")), [])

    def test_rejects_documents_that_are_not_supported_statements(self) -> None:
        response = self._upload(b"%PDF-1.7 contenido que no es un estado de cuenta\n%%EOF")

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {"code": "INVALID_PDF"})

    def test_a_protected_statement_asks_for_its_password(self) -> None:
        protected = self.directory / "protegido.pdf"
        create_synthetic_bcp_pdf(protected, password="12345678")

        response = self._upload(protected.read_bytes())

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {"code": "PDF_PASSWORD_REQUIRED"})

    def test_a_wrong_password_has_its_own_code(self) -> None:
        protected = self.directory / "protegido.pdf"
        create_synthetic_bcp_pdf(protected, password="12345678")

        response = self._upload(protected.read_bytes(), pdf_password="87654321")

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {"code": "PDF_PASSWORD_INCORRECT"})

    def test_a_protected_statement_is_processed_with_its_password(self) -> None:
        protected = self.directory / "protegido.pdf"
        create_synthetic_bcp_pdf(protected, password="12345678")

        first = self._upload(protected.read_bytes(), pdf_password="12345678")
        second = self._upload(protected.read_bytes(), pdf_password="12345678")

        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json()["status"], "SUCCEEDED")
        self.assertEqual(first.json()["extractor_id"], DEFAULT_STRATEGY_ID)
        self.assertNotIn("12345678", first.text)
        # La copia descifrada cambia en cada descifrado; el trabajo se reconoce
        # igual porque su identidad sale del documento tal como llegó.
        self.assertEqual(second.json()["job_id"], first.json()["job_id"])
        self.assertTrue(second.json()["reused"])
        self.assertEqual(list((self.directory / "tmp").glob("eecc_upload_*")), [])

    def test_a_password_for_an_unprotected_statement_is_ignored(self) -> None:
        with_password = self._upload(pdf_password="12345678").json()
        without_password = self._upload().json()

        self.assertEqual(with_password["status"], "SUCCEEDED")
        self.assertEqual(without_password["job_id"], with_password["job_id"])

    def test_a_statement_over_the_page_limit_is_rejected_before_extraction(self) -> None:
        long_statement = self.directory / "tres-paginas.pdf"
        create_synthetic_bcp_pdf(long_statement, page_count=3)

        with patch("statement_worker.api.app.run_statement_job") as run:
            response = self._upload(long_statement.read_bytes(), max_pages="2")

        self.assertEqual(response.status_code, 422)
        self.assertEqual(
            response.json(),
            {"code": "PDF_PAGE_LIMIT_EXCEEDED", "page_count": 3, "max_pages": 2},
        )
        # No se lee ni una página: rechazar un documento largo no cuesta extraerlo.
        run.assert_not_called()
        self.assertEqual(list(self.settings.artifact_root.iterdir()), [])
        self.assertEqual(list((self.directory / "tmp").glob("eecc_upload_*")), [])

    def test_an_incomplete_page_is_reported_with_its_number(self) -> None:
        gaps = self.directory / "con-huecos.pdf"
        create_synthetic_bcp_pdf(gaps, page_count=5, pages_with_gaps=(3,))

        payload = self._upload(gaps.read_bytes()).json()

        self.assertEqual(payload["status"], "NEEDS_REVIEW")
        self.assertIn("BCP_PAGE_INCOMPLETE", payload["warning_codes"])
        # Solo código y página: nada del contenido del documento.
        self.assertEqual(payload["warning_pages"], [{"code": "BCP_PAGE_INCOMPLETE", "page": 3}])
        clean = self._upload().json()
        self.assertEqual(clean["warning_pages"], [])

    def test_the_page_limit_does_not_change_the_job_identity(self) -> None:
        # Idempotencia: el límite decide si se procesa, no qué se publica. El mismo
        # documento da el mismo trabajo con cualquier membresía que lo admita.
        limited = self._upload(max_pages="15").json()
        unlimited = self._upload().json()

        self.assertEqual(limited["status"], "SUCCEEDED")
        self.assertEqual(unlimited["job_id"], limited["job_id"])
        self.assertTrue(unlimited["reused"])

    def test_counts_the_pages_of_a_protected_statement_after_opening_it(self) -> None:
        protected = self.directory / "protegido-largo.pdf"
        create_synthetic_bcp_pdf(protected, password="12345678", page_count=2)

        response = self._upload(protected.read_bytes(), pdf_password="12345678", max_pages="1")

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json()["page_count"], 2)

    def test_a_document_over_the_free_pages_comes_watermarked_and_without_csv(self) -> None:
        long_statement = self.directory / "tres-paginas-gratis.pdf"
        create_synthetic_bcp_pdf(long_statement, page_count=3)

        response = self._upload(long_statement.read_bytes(), watermark_above_pages="2")

        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertTrue(payload["watermarked"])
        self.assertEqual([artifact["kind"] for artifact in payload["artifacts"]], ["XLSX"])
        job_directory = self.settings.artifact_root / payload["job_id"]
        self.assertEqual(list(job_directory.glob("*.csv")), [])

    def test_a_document_within_the_free_pages_comes_clean(self) -> None:
        response = self._upload(watermark_above_pages="1")

        payload = response.json()
        self.assertFalse(payload["watermarked"])
        self.assertIn("CSV", [artifact["kind"] for artifact in payload["artifacts"]])

    def test_with_no_free_pages_left_any_document_is_watermarked(self) -> None:
        marked = self._upload(watermark_above_pages="0").json()
        clean = self._upload().json()

        self.assertTrue(marked["watermarked"])
        self.assertFalse(clean["watermarked"])
        # Nunca se comparten: el limpio no reutiliza el marcado ni al revés.
        self.assertNotEqual(marked["job_id"], clean["job_id"])

    def test_a_document_pdfium_cannot_count_is_watermarked(self) -> None:
        with patch("statement_worker.api.app.count_pdf_pages", return_value=None):
            payload = self._upload(watermark_above_pages="5").json()

        self.assertTrue(payload["watermarked"])

    def test_rejects_an_implausible_free_page_threshold(self) -> None:
        for value in ("-1", "100001"):
            with self.subTest(value=value):
                response = self._upload(watermark_above_pages=value)
                self.assertEqual(response.status_code, 422)
                self.assertEqual(response.json(), {"code": "INVALID_JOB_OPTIONS"})
        # Lo que ni siquiera es un número lo rechaza la validación del formulario.
        self.assertEqual(self._upload(watermark_above_pages="muchas").status_code, 422)

    def test_rejects_an_implausible_page_limit(self) -> None:
        for value in ("0", "-3", "100001"):
            with self.subTest(value=value):
                response = self._upload(max_pages=value)
                self.assertEqual(response.status_code, 422)
                self.assertEqual(response.json(), {"code": "INVALID_JOB_OPTIONS"})

    def test_rejects_an_implausibly_long_password(self) -> None:
        response = self._upload(pdf_password="x" * 129)

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {"code": "INVALID_JOB_OPTIONS"})

    def test_the_pdf_name_reaches_the_summary_and_not_the_payload(self) -> None:
        bbva = self.directory / "bbva.pdf"
        create_synthetic_bbva_pdf(bbva)

        response = self._upload(
            bbva.read_bytes(), source_file_name="C:\\fakepath\\Cuenta sintética.pdf"
        )

        self.assertEqual(response.status_code, 200)
        self.assertNotIn("sintética", response.text)
        summary = self.client.get(
            f"/internal/statements/{response.json()['job_id']}/artifacts/statement_Resumen.csv"
        )
        self.assertIn("Cuenta sintética.pdf", summary.content.decode("utf-8-sig"))

    def test_rejects_an_implausibly_long_pdf_name(self) -> None:
        response = self._upload(source_file_name="x" * 1025)

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {"code": "INVALID_JOB_OPTIONS"})

    def test_rejects_an_empty_upload(self) -> None:
        response = self._upload(b"")

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {"code": "INVALID_PDF"})

    def test_rejects_a_document_over_the_configured_limit(self) -> None:
        small_client = TestClient(
            create_app(
                WorkerSettings(
                    artifact_root=self.directory / "artifacts",
                    temporary_root=self.directory / "tmp",
                    max_pdf_bytes=1024,
                )
            )
        )
        self.addCleanup(small_client.close)

        response = small_client.post(
            "/internal/statements",
            files={
                "document": (
                    "statement.pdf",
                    self.pdf_path.read_bytes(),
                    "application/pdf",
                )
            },
        )

        self.assertEqual(response.status_code, 413)
        self.assertEqual(response.json(), {"code": "PDF_SIZE_LIMIT_EXCEEDED"})

    def test_rejects_an_unknown_extractor(self) -> None:
        response = self._upload(extractor_id="banco-inexistente-v9")

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {"code": "UNSUPPORTED_DOCUMENT"})

    def test_rejects_a_request_without_any_output_format(self) -> None:
        response = self._upload(export_xlsx="false", export_csv="false")

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {"code": "INVALID_JOB_OPTIONS"})


class AsgiEntryPointTests(TestCase):
    def test_the_module_level_application_is_built_from_the_environment(self) -> None:
        directory = Path.cwd() / f".test_asgi_{uuid4().hex}"
        directory.mkdir()
        self.addCleanup(rmtree, directory, True)

        with patch.dict(
            "os.environ",
            {"EECC_WORKER_ARTIFACT_ROOT": str(directory / "artifacts")},
            clear=False,
        ):
            get_settings.cache_clear()
            self.addCleanup(get_settings.cache_clear)
            module = import_module("statement_worker.api.main")
            application = reload(module).app

        self.assertEqual(application.title, API_TITLE)
        self.assertTrue((directory / "artifacts").is_dir())


class ArtifactDownloadTests(TestCase):
    def setUp(self) -> None:
        self.directory = Path.cwd() / f".test_download_{uuid4().hex}"
        self.directory.mkdir()
        self.addCleanup(rmtree, self.directory, True)
        self.settings = WorkerSettings(
            artifact_root=self.directory / "artifacts",
            temporary_root=self.directory / "tmp",
        )
        self.client = TestClient(create_app(self.settings))
        self.addCleanup(self.client.close)
        pdf_path = self.directory / "statement.pdf"
        create_synthetic_bcp_pdf(pdf_path)
        response = self.client.post(
            "/internal/statements",
            files={"document": ("statement.pdf", pdf_path.read_bytes(), "application/pdf")},
        )
        self.payload = response.json()

    def test_serves_a_published_artifact_with_its_media_type(self) -> None:
        job_id = self.payload["job_id"]

        workbook = self.client.get(f"/internal/statements/{job_id}/artifacts/statement.xlsx")
        self.assertEqual(workbook.status_code, 200)
        self.assertEqual(
            workbook.headers["content-type"],
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        self.assertEqual(
            sha256(workbook.content).hexdigest(),
            next(
                artifact["checksum"]
                for artifact in self.payload["artifacts"]
                if artifact["name"] == "statement.xlsx"
            ),
        )

        csv_file = self.client.get(
            f"/internal/statements/{job_id}/artifacts/statement_Movimientos.csv"
        )
        self.assertEqual(csv_file.status_code, 200)
        self.assertTrue(csv_file.headers["content-type"].startswith("text/csv"))

    def test_serves_only_what_the_manifest_declares(self) -> None:
        job_id = self.payload["job_id"]

        for name in ("result.json", "inexistente.xlsx", "..%2Fotro.xlsx"):
            with self.subTest(name=name):
                response = self.client.get(f"/internal/statements/{job_id}/artifacts/{name}")
                self.assertEqual(response.status_code, 404)

        unknown_job = self.client.get("/internal/statements/" + "0" * 32 + "/artifacts/x.xlsx")
        self.assertEqual(unknown_job.status_code, 404)
        self.assertEqual(unknown_job.json(), {"code": "ARTIFACT_NOT_FOUND"})

        malformed = self.client.get("/internal/statements/no-es-id/artifacts/statement.xlsx")
        self.assertEqual(malformed.status_code, 404)


class StrategySelectionApiTests(TestCase):
    """La API elige la estrategia según el documento cuando no se pide una."""

    def setUp(self) -> None:
        self.directory = Path.cwd() / f".test_seleccion_{uuid4().hex}"
        self.directory.mkdir()
        self.addCleanup(rmtree, self.directory, True)
        self.client = TestClient(
            create_app(
                WorkerSettings(
                    artifact_root=self.directory / "artifacts",
                    temporary_root=self.directory / "tmp",
                )
            )
        )
        self.addCleanup(self.client.close)

    def _upload(self, path: Path, **fields: object) -> object:
        return self.client.post(
            "/internal/statements",
            files={"document": (path.name, path.read_bytes(), "application/pdf")},
            data=fields,
        )

    def test_lists_which_extractors_are_specialised(self) -> None:
        payload = self.client.get("/internal/extractors").json()

        self.assertIn("bcp-coordinate-v1", payload["specialised"])
        self.assertIn("generic-table-v1", payload["extractors"])
        self.assertNotIn("generic-table-v1", payload["specialised"])

    def test_uses_the_specialised_strategy_for_a_bcp_statement(self) -> None:
        pdf = self.directory / "bcp.pdf"
        create_synthetic_bcp_pdf(pdf)

        payload = self._upload(pdf).json()

        self.assertEqual(payload["extractor_id"], "bcp-coordinate-v1")
        self.assertEqual(payload["status"], "SUCCEEDED")

    def test_falls_back_to_the_generic_strategy_for_another_bank(self) -> None:
        pdf = self.directory / "otro.pdf"
        create_synthetic_other_bank_pdf(pdf)

        payload = self._upload(pdf).json()

        self.assertEqual(payload["extractor_id"], "generic-table-v1")
        self.assertEqual(payload["movement_count"], 7)
        self.assertTrue(any(a["kind"] == "XLSX" for a in payload["artifacts"]))

    def test_still_rejects_a_document_that_is_not_a_statement(self) -> None:
        from reportlab.pdfgen.canvas import Canvas

        pdf = self.directory / "carta.pdf"
        canvas = Canvas(str(pdf), invariant=1)
        canvas.drawString(72, 720, "CARTA DE PRESENTACION")
        canvas.save()

        response = self._upload(pdf)

        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.json(), {"code": "UNSUPPORTED_DOCUMENT"})
