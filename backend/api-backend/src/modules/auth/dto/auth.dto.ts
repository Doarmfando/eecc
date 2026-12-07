import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../password-hash';

export class LoginDto {
  @ApiProperty({ example: 'persona@empresa.pe' })
  @IsEmail()
  @MaxLength(320)
  email!: string;

  // No se exige longitud mínima al entrar: hacerlo delataría el formato aceptado y
  // convertiría un error de validación en información útil para quien lo intente.
  @ApiProperty()
  @IsString()
  @MaxLength(MAX_PASSWORD_LENGTH)
  password!: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MaxLength(MAX_PASSWORD_LENGTH)
  currentPassword!: string;

  @ApiProperty({ minLength: MIN_PASSWORD_LENGTH })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  newPassword!: string;
}

/** La membresía de quien tiene la sesión: lo que la interfaz necesita para decidir. */
export class SessionPlanDto {
  @ApiProperty({ example: 'BASICA' }) code!: string;
  @ApiProperty({ example: 'Básica' }) name!: string;
  @ApiProperty({
    nullable: true,
    type: Number,
    description: 'Tope técnico de seguridad por PDF; nulo es sin tope',
  })
  maxPagesPerDocument!: number | null;
  @ApiProperty({
    nullable: true,
    type: Number,
    description: 'Páginas acumuladas al mes que decide el cobro; nulo es sin tope fijo, se cotiza',
  })
  monthlyPageQuota!: number | null;
  @ApiProperty({ description: 'La prueba se consume una sola vez y no se renueva cada mes' })
  trialOneTime!: boolean;
  @ApiProperty({ description: 'Si todavía puede consumir esa prueba única' })
  trialAvailable!: boolean;
  @ApiProperty({ type: [String], example: ['HISTORY'] }) features!: string[];

  @ApiProperty({
    nullable: true,
    type: String,
    example: '2026-11-20',
    description: 'Último día de vigencia en la zona del negocio; nulo si no vence',
  })
  expiresOn!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    format: 'date-time',
    description: 'Fin exclusivo de las funciones de Personal',
  })
  accessEndsAt!: string | null;

  @ApiProperty({ description: 'Ya venció: no puede convertir hasta que la renueven' })
  expired!: boolean;
}

export class SessionUserDto {
  @ApiProperty() userId!: string;
  @ApiProperty() email!: string;
  @ApiProperty() displayName!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() organizationName!: string;
  @ApiProperty({ example: 'MEMBER', description: 'Código del rol en el catálogo' })
  role!: string;
  @ApiProperty({ example: 'Usuario' }) roleName!: string;
  @ApiProperty({ description: 'Rango del rol en la jerarquía' }) roleRank!: number;

  /** Lo que el rol permite administrar. La interfaz decide con esto, no con el rol. */
  @ApiProperty({ type: [String], example: ['STATEMENTS_CONVERT'] })
  permissions!: string[];

  /** Membresía: vistas habilitadas y límites de documentos y páginas. */
  @ApiProperty({ type: () => SessionPlanDto })
  plan!: SessionPlanDto;

  /**
   * Documentos que conserva esta persona: el mismo cupo para cualquiera, sin
   * importar su membresía (ADR-0007). Va aquí, y no en una ruta aparte, para que
   * la interfaz pueda advertirlo sin una petición más: si no lo supiera, alguien
   * perdería un documento sin haber sido avisado.
   */
  @ApiProperty({ description: 'Documentos que conserva antes de reemplazar uno' })
  retainedStatementsPerUser!: number;

  /**
   * Plan Gratuito: páginas que convierte con marca de agua cuando el archivo pasa
   * sus páginas gratis (ADR-0023). La interfaz lo avisa antes de subir.
   */
  @ApiProperty({ description: 'Páginas que el Gratuito convierte con marca de agua' })
  freeWatermarkMaxPages!: number;

  /**
   * Teléfono de soporte para los avisos de error. Va en la sesión para no pedirlo
   * aparte; sin sesión está en `GET /v1/support`.
   */
  @ApiProperty({ nullable: true, type: String }) supportPhone!: string | null;

  /** Dominios de correo admitidos en las altas. Vacío: cualquiera. */
  @ApiProperty({ type: [String], example: ['hotmail.com', 'empresa.pe', 'eecc.local'] })
  allowedEmailDomains!: string[];
}
