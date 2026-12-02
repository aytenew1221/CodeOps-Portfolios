import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp(); const req = ctx.getRequest<Request & { requestId?: string }>(); const res = ctx.getResponse<Response>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const response = exception instanceof HttpException ? exception.getResponse() : 'Internal server error';
    if (status >= 500) this.logger.error(`${req.requestId ?? 'no-request-id'} ${exception instanceof Error ? exception.stack : String(exception)}`);
    const message = typeof response === 'string' ? response : (response as any).message ?? 'Request failed';
    res.status(status).json({ statusCode: status, message, requestId: req.requestId ?? null, timestamp: new Date().toISOString() });
  }
}
