import { PrismaClient } from '@prisma/client';

/**
 * The one database client for the whole server. Each PrismaClient keeps its own connection pool, and
 * Supabase's pooler allows only 15 connections in total (shared with the hosted server), so separate
 * clients per file ran out of connections ("max clients reached") and requests failed.
 * The pool size comes from DATABASE_URL (connection_limit).
 */
export const prisma = new PrismaClient();
