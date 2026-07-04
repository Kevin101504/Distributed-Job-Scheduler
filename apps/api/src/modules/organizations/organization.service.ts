import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { ApiError } from '../../common/errors/api-error.js';
import type { CreateOrganizationInput, OrganizationListQuery } from './organization.validation.js';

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

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function makeUniqueSlug(name: string, ownerUserId: string): string {
  const baseSlug = toSlug(name) || 'organization';
  return `${baseSlug}-${ownerUserId.slice(0, 8)}-${Date.now().toString(36)}`;
}

function logEvent(event: string, details: Record<string, unknown>): void {
  console.info(JSON.stringify({ level: 'info', scope: 'organization', event, ...details }));
}

function normalizeName(name: string): string {
  return name.trim();
}

export async function createOrganization(userId: string, input: CreateOrganizationInput) {
  const name = normalizeName(input.name);
  const slug = makeUniqueSlug(name, userId);

  const organization = await getPrisma().organization.create({
    data: {
      name,
      slug,
      ownerUserId: userId
    },
    include: {
      ownerUser: {
        select: {
          id: true,
          email: true,
          name: true
        }
      }
    }
  });

  logEvent('organization.created', { organizationId: organization.id, userId });

  return organization;
}

export async function getOrganizations(userId: string, query: OrganizationListQuery) {
  const prismaClient = getPrisma();
  const skip = (query.page - 1) * query.limit;

  const where = {
    ownerUserId: userId,
    ...(query.search
      ? {
          name: {
            contains: query.search,
            mode: 'insensitive' as const
          }
        }
      : {})
  };

  const [total, data] = await prismaClient.$transaction([
    prismaClient.organization.count({ where }),
    prismaClient.organization.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        ownerUser: {
          select: {
            id: true,
            email: true,
            name: true
          }
        }
      }
    })
  ]);

  return {
    data,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit))
    }
  };
}

export async function getOrganizationById(userId: string, organizationId: string) {
  const organization = await getPrisma().organization.findFirst({
    where: {
      id: organizationId,
      ownerUserId: userId
    },
    include: {
      ownerUser: {
        select: {
          id: true,
          email: true,
          name: true
        }
      }
    }
  });

  if (!organization) {
    throw new ApiError(404, 'Organization not found', 'organization_not_found');
  }

  return organization;
}

export const organizationService = {
  createOrganization,
  getOrganizations,
  getOrganizationById
};
