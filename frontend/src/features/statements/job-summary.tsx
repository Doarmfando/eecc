import { Download, FileStack, Layers, ListChecks, Loader2, TriangleAlert } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import { Link } from 'react-router-dom';

import excelIcon from '@/assets/files/excel.svg';
import { ArtifactList } from '@/components/shared/artifact-list';
import { describeArtifact, savedFileName, shownFileName } from '@/components/shared/artifact-label';
import { StatusBadge } from '@/components/shared/status-badge';
import { CheckList, WarningList } from '@/components/shared/warning-list';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useDownloadArtifact } from '@/features/statements/queries';
import { describeError } from '@/lib/api-error';
import { formatBytes, formatCount } from '@/lib/format';
import { saveBlob } from '@/lib/save-file';
import { requiresReview, type Artifact, type Job } from '@/types/job';

import { formatProcessedAt } from './format-processed-at';

function Metric({
  label,
  value,
  Icon,
}: {
  label: string;
  value: string;
  Icon: ComponentType<{ 'aria-hidden'?: boolean; className?: string }>;
}): ReactNode {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border/60 bg-muted/40 p-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon aria-hidden className="size-[18px]" />
      </span>
      <div>
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="text-xl leading-tight font-semibold text-foreground">{value}</dd>
      </div>
    </div>
  );
}

function PrimaryDownloadButton({
  jobId,
  artifact,
  sourceFileName,
}: {
  jobId: string;
  artifact: Artifact;
  sourceFileName: string | null | undefined;
}): ReactNode {
  const download = useDownloadArtifact();
  const label = describeArtifact(artifact.kind, artifact.name);
  const name = shownFileName(artifact, sourceFileName);
  return (
    <>
      <div className="flex flex-col gap-3 rounded-lg border border-primary/20 bg-primary/10 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <img src={excelIcon} alt="" aria-hidden className="size-10 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-semibold break-words text-foreground [overflow-wrap:anywhere]">
              {name ?? label}
            </p>
            <p className="text-xs text-muted-foreground">
              {name ? `${label} · ` : ''}
              {formatBytes(artifact.byteSize)}
            </p>
          </div>
        </div>
        <Button
          type="button"
          size="lg"
          className="w-full sm:w-auto"
          disabled={download.isPending}
          onClick={() => {
            download.mutate(
              { jobId, artifactId: artifact.id },
              {
                onSuccess: (result) => {
                  // Se guarda con el nombre del PDF de origen: `Agosto BBVA.xlsx`.
                  saveBlob(result.blob, savedFileName(artifact, sourceFileName, result.fileName));
                },
              },
            );
          }}
        >
          {download.isPending ? (
            <Loader2 aria-hidden className="animate-spin" />
          ) : (
            <Download aria-hidden />
          )}
          Descargar Excel (.xlsx)
        </Button>
      </div>
      {download.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {describeError(download.error)}
        </p>
      ) : null}
    </>
  );
}

export function JobSummary({ job }: { job: Job }): ReactNode {
  const hasFailedChecks = job.checks.some((check) => check.status === 'FAILED');
  const primaryArtifact = job.artifacts.find((artifact) => artifact.kind === 'RESULT_XLSX');
  const supportingArtifacts = job.artifacts.filter((artifact) => artifact.kind !== 'RESULT_XLSX');

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row">
          <CardHeader className="w-full min-w-0 flex-1">
            <CardTitle>Resultado del procesamiento</CardTitle>
            {job.sourceFileName ? (
              <p className="text-lg font-semibold break-words text-foreground [overflow-wrap:anywhere]">
                {job.sourceFileName}
              </p>
            ) : null}
            {job.createdAt ? (
              <CardDescription>Convertido el {formatProcessedAt(job.createdAt)}</CardDescription>
            ) : null}
          </CardHeader>
          <StatusBadge status={job.status} />
        </div>

        {job.status === 'NEEDS_REVIEW' ? (
          <Alert
            variant="warning"
            title={
              hasFailedChecks
                ? 'Hay salida utilizable, pero con discrepancias'
                : 'El resultado requiere revisión'
            }
            className="mt-1"
          >
            {hasFailedChecks
              ? 'El archivo se generó, pero hay verificaciones que no se cumplen. Revisa las invariantes antes de usarlo como definitivo.'
              : 'El archivo se generó, pero hay advertencias o verificaciones pendientes. Revisa el detalle antes de usarlo como definitivo.'}
          </Alert>
        ) : null}

        {job.status === 'FAILED' ? (
          <Alert
            variant="destructive"
            title="La extracción no produjo un resultado utilizable"
            className="mt-1"
          >
            No se publicó ningún archivo. Revisa las invariantes para conocer la causa.
          </Alert>
        ) : null}

        {job.watermarked === true ? (
          <Alert
            variant="warning"
            title="Este Excel tiene marca de agua y no trae CSV"
            className="mt-1"
          >
            El PDF pasaba tus páginas gratis: se convirtió igual, sin descontar páginas, pero con la
            marca de agua de ATLAS y sin CSV. Con páginas compradas, el mismo PDF sale limpio:{' '}
            <Link to="/saldo" className="font-medium underline">
              compra más páginas
            </Link>{' '}
            o mira{' '}
            <Link to="/productos" className="font-medium underline">
              Planes y precios
            </Link>{' '}
            y vuelve a subirlo.
          </Alert>
        ) : null}

        {job.reused ? (
          <p className="-mt-1 text-sm text-muted-foreground">
            Este documento ya se había procesado con las mismas opciones; se reutilizó el resultado
            anterior.
          </p>
        ) : null}

        <div className="border-t border-slate-200 pt-4">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Metric label="Páginas" value={formatCount(job.pageCount)} Icon={FileStack} />
            <Metric label="Filas" value={formatCount(job.rowCount)} Icon={Layers} />
            <Metric label="Movimientos" value={formatCount(job.movementCount)} Icon={ListChecks} />
            <Metric
              label="Advertencias"
              value={formatCount(job.warningCodes.length)}
              Icon={TriangleAlert}
            />
          </dl>
        </div>

        {primaryArtifact ? (
          <PrimaryDownloadButton
            jobId={job.jobId}
            artifact={primaryArtifact}
            sourceFileName={job.sourceFileName}
          />
        ) : null}
      </Card>

      {requiresReview(job) ? (
        <Card>
          <CardHeader>
            <CardTitle>Advertencias</CardTitle>
            <CardDescription>
              Cada código indica qué revisó el extractor y qué no pudo confirmar.
            </CardDescription>
          </CardHeader>
          <WarningList codes={job.warningCodes} pages={job.warningPages ?? []} />
        </Card>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Invariantes verificadas</CardTitle>
            <CardDescription>
              Una extracción no es correcta solo porque produjo filas. Comprobadas por{' '}
              {job.extractorId} {job.extractorVersion}, intento {formatCount(job.attemptNumber)}.
            </CardDescription>
          </CardHeader>
          <CheckList checks={job.checks} />
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Archivos publicados</CardTitle>
            <CardDescription>
              La descarga se autoriza con tu credencial y el archivo llega desde el procesador.
            </CardDescription>
          </CardHeader>
          {supportingArtifacts.length > 0 ? (
            <ArtifactList
              jobId={job.jobId}
              artifacts={supportingArtifacts}
              sourceFileName={job.sourceFileName}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              {primaryArtifact
                ? job.watermarked === true
                  ? 'El Excel con marca de agua se descarga arriba. Con marca de agua no se publican CSV.'
                  : 'El Excel consolidado se descarga arriba. Este trabajo no publicó archivos adicionales.'
                : 'Este trabajo no publicó archivos. Revisa las invariantes para saber por qué.'}
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
