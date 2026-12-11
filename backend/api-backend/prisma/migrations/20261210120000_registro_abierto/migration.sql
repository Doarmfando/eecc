-- Registro abierto con código por correo (ADR-0024). La cuenta nace al verificar
-- el código; hasta entonces solo existe esta solicitud. `updated_at` sin DEFAULT:
-- lo pone Prisma (`@updatedAt`), y un DEFAULT aquí dejaría deriva.
CREATE TABLE "signup_requests" (
    "id" UUID NOT NULL,
    "email_normalized" VARCHAR(320) NOT NULL,
    "email_canonical" VARCHAR(320) NOT NULL,
    "display_name" VARCHAR(160) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "code_hash" VARCHAR(64) NOT NULL,
    "code_expires_at" TIMESTAMPTZ(6) NOT NULL,
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "send_count" INTEGER NOT NULL DEFAULT 1,
    "window_started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_sent_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "client_key" VARCHAR(64) NOT NULL,
    "verified_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "signup_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "signup_requests_email_normalized_key" ON "signup_requests"("email_normalized");
CREATE INDEX "signup_requests_email_canonical_idx" ON "signup_requests"("email_canonical");
CREATE INDEX "signup_requests_client_key_last_sent_at_idx" ON "signup_requests"("client_key", "last_sent_at");
CREATE INDEX "signup_requests_client_key_verified_at_idx" ON "signup_requests"("client_key", "verified_at");
