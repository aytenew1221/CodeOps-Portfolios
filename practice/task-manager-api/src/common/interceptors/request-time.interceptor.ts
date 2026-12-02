import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Observable, tap } from 'rxjs';
@Injectable()
export class RequestTimeInterceptor implements NestInterceptor {
  private readonly logger = new Logger('RequestTiming');
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest(); const started = Date.now();
    return next.handle().pipe(tap({ next: () => this.logger.log(`${req.requestId ?? '-'} ${req.method} ${req.originalUrl} ${Date.now() - started}ms`), error: () => this.logger.warn(`${req.requestId ?? '-'} ${req.method} ${req.originalUrl} failed after ${Date.now() - started}ms`) }));
  }
}
