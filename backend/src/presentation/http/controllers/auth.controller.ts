import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../../config/env';
import { UnauthorizedError } from '../../../domain/errors/domain-error';
import type { LoginUseCase } from '../../../application/use-cases/auth/login.use-case';
import type { RefreshSessionUseCase } from '../../../application/use-cases/auth/refresh-session.use-case';
import type { LogoutUseCase } from '../../../application/use-cases/auth/logout.use-case';
import type { GetMeUseCase } from '../../../application/use-cases/auth/get-me.use-case';
import type { LoginBody } from '../schemas/auth.schema';

const REFRESH_COOKIE = 'orbe_refresh';

function refreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    // Em produção o front e o back costumam ficar em domínios diferentes
    // (ex.: *.vercel.app), então o cookie precisa ser SameSite=None para ser
    // enviado no fetch cross-site de /auth/refresh.
    sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/api/auth',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export class AuthController {
  constructor(
    private readonly loginUseCase: LoginUseCase,
    private readonly refreshSessionUseCase: RefreshSessionUseCase,
    private readonly logoutUseCase: LogoutUseCase,
    private readonly getMeUseCase: GetMeUseCase,
  ) {}

  private setRefreshCookie(res: Response, token: string, expiresAt: Date): void {
    res.cookie(REFRESH_COOKIE, token, {
      ...refreshCookieOptions(),
      maxAge: Math.max(0, expiresAt.getTime() - Date.now()),
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
  }

  login = async (req: Request, res: Response): Promise<void> => {
    const body = req.validated?.body as LoginBody;
    const result = await this.loginUseCase.execute({ ...body, ip: req.ip });
    this.setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
    res.status(200).json({ accessToken: result.accessToken, user: result.user });
  };

  refresh = async (req: Request, res: Response): Promise<void> => {
    const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!token) throw new UnauthorizedError('Sessão não encontrada.');
    try {
      const result = await this.refreshSessionUseCase.execute(token);
      this.setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
      res.status(200).json({ accessToken: result.accessToken, user: result.user });
    } catch (error) {
      this.clearRefreshCookie(res);
      throw error;
    }
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    await this.logoutUseCase.execute(token, req.auth, req.ip);
    this.clearRefreshCookie(res);
    res.status(204).send();
  };

  me = async (req: Request, res: Response): Promise<void> => {
    const user = await this.getMeUseCase.execute(req.auth!.userId);
    res.status(200).json({ user });
  };
}
