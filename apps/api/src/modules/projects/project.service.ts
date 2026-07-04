import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { ApiError } from '../../common/errors/api-error.js';
import type { CreateProjectInput, ProjectListQuery, UpdateProjectInput } from './project.validation.js';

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

function makeUniqueSlug(name: string): string {
  const baseSlug = toSlug(name) || 'project';
  return `${baseSlug}-${Date.now().toString(36)}`;
}

function logEvent(event: string, details: Record<string, unknown>): void {
  console.info(JSON.stringify({ level: 'info', scope: 'project', event, ...details }));
}

function isPrismaKnownError(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === code;
}

function normalizeName(name: string): string {
  return name.trim();
}

export interface ProjectListResult {
  data: unknown[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export async function createProject(userId: string, input: CreateProjectInput) {
  const name = normalizeName(input.name);
  const slug = makeUniqueSlug(name);

  try {
    const project = await getPrisma().$transaction(async (tx) => {
      const organization = await tx.organization.findUnique({
        where: { id: input.organizationId },
        select: { id: true, ownerUserId: true }
      });

      if (!organization) {
        throw new ApiError(404, 'Organization not found', 'organization_not_found');
      }

      if (organization.ownerUserId !== userId) {
        throw new ApiError(403, 'You do not have access to this organization', 'forbidden');
      }

      const duplicate = await tx.project.findFirst({
        where: {
          organizationId: input.organizationId,
          name: {
            equals: name,
            mode: 'insensitive'
          }
        },
        select: { id: true }
      });

      if (duplicate) {
        throw new ApiError(409, 'A project with this name already exists in the organization', 'duplicate_project_name');
      }

      return tx.project.create({
        data: {
          organizationId: input.organizationId,
          createdByUserId: userId,
          name,
          slug,
          description: input.description ?? null
        },
        include: {
          organization: true,
          createdByUser: {
            select: {
              id: true,
              email: true,
              name: true
            }
          }
        }
      });
    });

    logEvent('project.created', { projectId: project.id, organizationId: project.organizationId, userId });

    return project;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (isPrismaKnownError(error, 'P2002')) {
      throw new ApiError(409, 'Project conflict detected', 'project_conflict');
    }

    console.error(JSON.stringify({ level: 'error', scope: 'project', event: 'project.create_failed', userId, organizationId: input.organizationId, error: error instanceof Error ? error.message : String(error) }));
    throw error;
  }
}

export async function getProjects(userId: string, query: ProjectListQuery) {
  const prismaClient = getPrisma();
  const skip = (query.page - 1) * query.limit;

  const where: Prisma.ProjectWhereInput = {
    createdByUserId: userId,
    ...(query.organizationId ? { organizationId: query.organizationId } : {}),
    ...(query.search
      ? {
          name: {
            contains: query.search,
            mode: 'insensitive'
          }
        }
      : {})
  };

  const [total, data] = await prismaClient.$transaction([
    prismaClient.project.count({ where }),
    prismaClient.project.findMany({
      where,
      skip,
      take: query.limit,
      orderBy: { createdAt: 'desc' },
      include: {
        organization: true,
        createdByUser: {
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

export async function getProjectById(userId: string, projectId: string) {
  const project = await getPrisma().project.findFirst({
    where: {
      id: projectId,
      createdByUserId: userId
    },
    include: {
      organization: true,
      createdByUser: {
        select: {
          id: true,
          email: true,
          name: true
        }
      }
    }
  });

  if (!project) {
    throw new ApiError(404, 'Project not found', 'project_not_found');
  }

  return project;
}

export async function updateProject(userId: string, projectId: string, input: UpdateProjectInput) {
  const prismaClient = getPrisma();

  return prismaClient.$transaction(async (tx) => {
    const existing = await tx.project.findFirst({
      where: {
        id: projectId,
        createdByUserId: userId
      }
    });

    if (!existing) {
      throw new ApiError(404, 'Project not found', 'project_not_found');
    }

    if (input.name) {
      const duplicate = await tx.project.findFirst({
        where: {
          id: { not: projectId },
          organizationId: existing.organizationId,
          name: {
            equals: input.name,
            mode: 'insensitive'
          }
        },
        select: { id: true }
      });

      if (duplicate) {
        throw new ApiError(409, 'A project with this name already exists in the organization', 'duplicate_project_name');
      }
    }

    const updated = await tx.project.update({
      where: { id: projectId },
      data: {
        ...(input.name ? { name: normalizeName(input.name) } : {}),
        ...(Object.prototype.hasOwnProperty.call(input, 'description') ? { description: input.description ?? null } : {})
      },
      include: {
        organization: true,
        createdByUser: {
          select: {
            id: true,
            email: true,
            name: true
          }
        }
      }
    });

    logEvent('project.updated', { projectId, userId });

    return updated;
  });
}

export async function deleteProject(userId: string, projectId: string) {
  const prismaClient = getPrisma();

  return prismaClient.$transaction(async (tx) => {
    const existing = await tx.project.findFirst({
      where: {
        id: projectId,
        createdByUserId: userId
      },
      select: { id: true }
    });

    if (!existing) {
      throw new ApiError(404, 'Project not found', 'project_not_found');
    }

    await tx.project.delete({
      where: { id: projectId }
    });

    logEvent('project.deleted', { projectId, userId });

    return { deleted: true };
  });
}

export const projectService = {
  createProject,
  getProjects,
  getProjectById,
  updateProject,
  deleteProject
};
