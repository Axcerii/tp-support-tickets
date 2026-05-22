export interface UserPermissions {
  id: string;
  role: string; // USER | AGENT | ADMIN
}

export interface TicketPermissions {
  authorId: string;
  assigneeId?: string | null;
}

export function canEditTicket(user: UserPermissions, ticket: TicketPermissions): boolean {
  if (user.role === 'ADMIN' || user.role === 'AGENT') {
    return true;
  }
  return ticket.authorId === user.id;
}

export function canDeleteTicket(user: UserPermissions): boolean {
  return user.role === 'ADMIN';
}
