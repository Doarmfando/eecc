import { NodeEnvironment } from '../../config/app-config';

import { publicarDocumentacionDeLaApi } from './api-docs';

describe('publicarDocumentacionDeLaApi', () => {
  it('en producción no publica Swagger', () => {
    expect(publicarDocumentacionDeLaApi(NodeEnvironment.Production)).toBe(false);
  });

  it('en desarrollo y en las pruebas sí lo publica', () => {
    expect(publicarDocumentacionDeLaApi(NodeEnvironment.Development)).toBe(true);
    expect(publicarDocumentacionDeLaApi(NodeEnvironment.Test)).toBe(true);
  });
});
