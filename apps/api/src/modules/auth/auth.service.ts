import bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { PrismaClient, type User } from '@prisma/client';
import { fileURLToPath } from 'node:url';
import { ApiError } from '../../common/errors/api-error.js';

dotenv.config({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  override: true
});

let prisma: PrismaClient | null = null;

function getPrisma(): PrismaClient {
  if (prisma) {
    return prisma;
  }

  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new ApiError(500, 'DATABASE_URL is not configured', 'config_error');
  }

  prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: databaseUrl })
  });

  return prisma;
}

const DEFAULT_BCRYPT_ROUNDS = 12;
const DEFAULT_ACCESS_TOKEN_EXPIRES_IN = '15m';
const DEFAULT_REFRESH_TOKEN_EXPIRES_IN = '30d';
type JwtExpiry = NonNullable<jwt.SignOptions['expiresIn']>;

export interface RegisterInput {
  email: string;
  password: string;
  name?: string | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthTokenPayload {
  userId: string;
  email: string;
  name: string | null;
  tokenType: 'access' | 'refresh';
}

export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthSession {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: string;
  refreshTokenExpiresIn: string;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function getRequiredSecret(tokenType: 'access' | 'refresh'): string {
  const secret =
    tokenType === 'access'
      ? process.env.JWT_ACCESS_TOKEN_SECRET ?? process.env.JWT_SECRET
      : process.env.JWT_REFRESH_TOKEN_SECRET ?? process.env.JWT_SECRET;

  if (!secret) {
    throw new ApiError(500, 'JWT secret is not configured', 'config_error');
  }

  return secret;
}

function getTokenExpiry(tokenType: 'access' | 'refresh'): JwtExpiry {
  if (tokenType === 'access') {
    return (process.env.JWT_ACCESS_TOKEN_EXPIRES_IN ?? DEFAULT_ACCESS_TOKEN_EXPIRES_IN) as JwtExpiry;
  }

  return (process.env.JWT_REFRESH_TOKEN_EXPIRES_IN ?? DEFAULT_REFRESH_TOKEN_EXPIRES_IN) as JwtExpiry;
}

function isPrismaUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002';
}

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
  };
}

function signToken(user: User, tokenType: 'access' | 'refresh'): string {
  const payload: AuthTokenPayload = {
    userId: user.id,
    email: user.email,
    name: user.name ?? null,
    tokenType
  };

  return jwt.sign(payload, getRequiredSecret(tokenType), {
    expiresIn: getTokenExpiry(tokenType)
  });
}

function createSession(user: User): AuthSession {
  return {
    user: toPublicUser(user),
    accessToken: signToken(user, 'access'),
    refreshToken: signToken(user, 'refresh'),
    accessTokenExpiresIn: String(getTokenExpiry('access')),
    refreshTokenExpiresIn: String(getTokenExpiry('refresh'))
  };
}

export function verifyAuthToken(value: string, tokenType: 'access' | 'refresh'): AuthTokenPayload {
  const decoded = jwt.verify(value, getRequiredSecret(tokenType));

  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof decoded.userId !== 'string' ||
    typeof decoded.email !== 'string' ||
    typeof decoded.tokenType !== 'string' ||
    (decoded.tokenType !== 'access' && decoded.tokenType !== 'refresh')
  ) {
    throw new ApiError(401, 'Invalid authentication token', 'invalid_token');
  }

  if (decoded.tokenType !== tokenType) {
    throw new ApiError(401, 'Invalid authentication token', 'invalid_token');
  }

  return {
    userId: decoded.userId,
    email: decoded.email,
    name: typeof decoded.name === 'string' ? decoded.name : null,
    tokenType: decoded.tokenType
  };
}

export async function register(input: RegisterInput): Promise<AuthSession> {
  const email = normalizeEmail(input.email);
  const name = typeof input.name === 'string' && input.name.trim().length > 0 ? input.name.trim() : null;

  try {
    const passwordHash = await bcrypt.hash(input.password, Number(process.env.BCRYPT_SALT_ROUNDS ?? DEFAULT_BCRYPT_ROUNDS));

    const user = await getPrisma().user.create({
      data: {
        email,
        passwordHash,
        name
      }
    });

    return createSession(user);
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      throw new ApiError(409, 'An account with this email already exists', 'email_conflict');
    }

    throw error;
  }
}

export async function login(input: LoginInput): Promise<AuthSession> {
  const email = normalizeEmail(input.email);

  const user = await getPrisma().user.findUnique({
    where: {
      email
    }
  });

  if (!user) {
    throw new ApiError(401, 'Invalid email or password', 'invalid_credentials');
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);

  if (!passwordMatches) {
    throw new ApiError(401, 'Invalid email or password', 'invalid_credentials');
  }

  return createSession(user);
}

export async function refresh(refreshToken: string): Promise<AuthSession> {
  const payload = verifyAuthToken(refreshToken, 'refresh');

  const user = await getPrisma().user.findUnique({
    where: {
      id: payload.userId
    }
  });

  if (!user) {
    throw new ApiError(401, 'Invalid refresh token', 'invalid_token');
  }

  return createSession(user);
}

export async function getCurrentUser(userId: string): Promise<PublicUser> {
  const user = await getPrisma().user.findUnique({
    where: {
      id: userId
    }
  });

  if (!user) {
    throw new ApiError(404, 'User not found', 'user_not_found');
  }

  return toPublicUser(user);
}

export const authService = {
  register,
  login,
  refresh,
  getCurrentUser,
  verifyAuthToken
};