-- Plan Gratuito (ADR-0023): el intento salió con marca de agua, sin CSV y sin consumir.
ALTER TABLE "job_attempts" ADD COLUMN "watermarked" BOOLEAN NOT NULL DEFAULT false;
