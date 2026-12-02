import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');
  use(req: Request & { requestId?: string }, res: Response, next: NextFunction) {
    req.requestId = randomUUID();
    res.setHeader('X-Request-ID', req.requestId);
    this.logger.log(`${req.requestId} ${req.method} ${req.originalUrl}`);
    next();
  }
}
