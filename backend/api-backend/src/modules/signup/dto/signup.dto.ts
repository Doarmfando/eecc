import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../../auth/password-hash';

export class SignupOptionsDto {
  @ApiProperty({ description: 'Si se puede crear una cuenta ahora mismo' }) enabled!: boolean;
  @ApiProperty({
    nullable: true,
    type: Number,
    description: 'Páginas de la prueba gratuita con la que nace la cuenta',
  })
  freePages!: number | null;
}

export class SignupRequestDto {
  @ApiProperty({ example: 'persona@gmail.com' })
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @ApiProperty({ example: 'Ana Pérez' })
  @IsString()
  @Matches(/\S.*\S|\S/, { message: 'displayName no puede quedar vacío' })
  @MaxLength(160)
  displayName!: string;

  @ApiProperty({ minLength: MIN_PASSWORD_LENGTH })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH)
  @MaxLength(MAX_PASSWORD_LENGTH)
  password!: string;
}

export class SignupCodeSentDto {
  @ApiProperty() expiresInSeconds!: number;
  @ApiProperty() resendAfterSeconds!: number;
}

export class SignupVerifyDto {
  @ApiProperty({ example: 'persona@gmail.com' })
  @IsEmail()
  @MaxLength(320)
  email!: string;

  @ApiProperty({ example: '048213' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'code son 6 dígitos' })
  code!: string;
}
