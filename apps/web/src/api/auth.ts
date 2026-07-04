import { apiClient } from './client';
import type { AuthSession, User } from '../types';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload extends LoginPayload {
  name?: string;
  organizationName: string;
}

export async function login(payload: LoginPayload): Promise<AuthSession> {
  const response = await apiClient.post<{ data: AuthSession }>('/auth/login', payload);
  return response.data.data;
}

export async function register(payload: RegisterPayload): Promise<AuthSession> {
  const response = await apiClient.post<{ data: AuthSession }>('/auth/register', payload);
  return response.data.data;
}

export async function getProfile(): Promise<User> {
  const response = await apiClient.get<{ data: { user: User } }>('/auth/me');
  return response.data.data.user;
}
