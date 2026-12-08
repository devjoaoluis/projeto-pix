import { Writable } from 'stream';
import { INestApplication, RequestMethod } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Logger, LoggerModule } from 'nestjs-pino';
import * as request from 'supertest';
import { DbModule } from '../db/db.module';
import { DRIZZLE } from '../db/db.provider';
import { HealthModule } from '../health/health.module';
import { createLoggerConfig } from '../observability/logger.config';
import { MetricsMiddleware } from './metrics.middleware';
import { MetricsModule } from './metrics.module';

describe('Metrics Endpoint (HTTP)', () => {
  let app: INestApplication;
  let dbMock: { execute: jest.Mock };

  beforeEach(async () => {
    const silentStream = new Writable({
      write(_chunk, _encoding, callback) {
        callback();
      },
    });

    dbMock = {
      execute: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        DbModule,
        LoggerModule.forRoot(createLoggerConfig(silentStream)),
        HealthModule,
        MetricsModule,
      ],
    })
      .overrideProvider(DRIZZLE)
      .useValue(dbMock)
      .compile();

    app = moduleRef.createNestApplication({ bufferLogs: true });
    app.useLogger(app.get(Logger));
    // Igual ao main.ts: o exclude com path '' já impediu o middleware de rodar.
    const metrics = app.get(MetricsMiddleware);
    app.use(metrics.use.bind(metrics));
    app.setGlobalPrefix('api/v1', {
      exclude: [
        { path: '', method: RequestMethod.GET },
        { path: 'health', method: RequestMethod.GET },
        { path: 'metrics', method: RequestMethod.GET },
      ],
    });
    await app.init();
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  it('GET /metrics deve expor métricas Prometheus e contabilizar requisições HTTP feitas à API', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
    await request(app.getHttpServer()).get('/api/v1/inexistente').expect(404);

    const response = await request(app.getHttpServer())
      .get('/metrics')
      .expect(200);

    expect(response.headers['content-type']).toContain('text/plain');
    expect(response.text).toContain('pix_api_http_requests_total');
    expect(response.text).toContain(
      'pix_api_http_requests_total{method="GET",route="/health",status_code="200"} 1',
    );
    expect(response.text).toMatch(
      /pix_api_http_requests_total\{method="GET",route="[^"]*",status_code="404"\} 1/,
    );
    expect(response.text).toContain('pix_api_http_request_duration_seconds');
    expect(response.text).toContain('pix_api_process_resident_memory_bytes');
    // O próprio scrape de /metrics não deve ser contabilizado como requisição de negócio
    expect(response.text).not.toContain('route="/metrics"');
  });
});
