import { describe, it, expect } from 'vitest';
import { canEditTicket, canDeleteTicket } from '@/lib/permissions';

describe('permissions.ts — canEditTicket', () => {
  it('allows ADMIN to edit any ticket', () => {
    const admin = { id: 'admin1', role: 'ADMIN' };
    const ticket = { authorId: 'user1', assigneeId: null };
    expect(canEditTicket(admin, ticket)).toBe(true);
  });

  it('allows AGENT to edit any ticket', () => {
    const agent = { id: 'agent1', role: 'AGENT' };
    const ticket = { authorId: 'user1', assigneeId: null };
    expect(canEditTicket(agent, ticket)).toBe(true);
  });

  it('allows USER to edit their own ticket', () => {
    const user = { id: 'user1', role: 'USER' };
    const ticket = { authorId: 'user1', assigneeId: null };
    expect(canEditTicket(user, ticket)).toBe(true);
  });

  it('denies USER to edit someone else\'s ticket', () => {
    const user = { id: 'user1', role: 'USER' };
    const ticket = { authorId: 'user2', assigneeId: null };
    expect(canEditTicket(user, ticket)).toBe(false);
  });
});

describe('permissions.ts — canDeleteTicket', () => {
  it('allows ADMIN to delete', () => {
    const admin = { id: 'admin1', role: 'ADMIN' };
    expect(canDeleteTicket(admin)).toBe(true);
  });

  it('denies AGENT to delete', () => {
    const agent = { id: 'agent1', role: 'AGENT' };
    expect(canDeleteTicket(agent)).toBe(false);
  });

  it('denies USER to delete', () => {
    const user = { id: 'user1', role: 'USER' };
    expect(canDeleteTicket(user)).toBe(false);
  });
});
