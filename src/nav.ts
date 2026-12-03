import { AppUser, Client, ContentItem, FolderColor } from './types.js';
import { canUseEngine } from './leadEngine.js';

export interface NavClient {
  id: string;
  name: string;
  color?: FolderColor;
  /** Items sitting in Review that the client has not yet decided on. */
  attention: number;
}

export interface NavModel {
  clients: NavClient[];
  showTeam: boolean;
  /** Leads are the team's: clients never see the page. */
  showLeads: boolean;
  /** Daily check-ins are the team's too. */
  showTasks: boolean;
  /** The private lead engine: its owner and whoever the owner granted it. */
  showEngine: boolean;
}

// "Needs someone else" is the only count worth putting in navigation: it is the
// one number that tells you where to look without opening anything.
export function awaitingReview(content: ContentItem[]): number {
  return content.filter((i) => i.status === 'review' && i.clientReview === 'pending').length;
}

export function buildNav(clients: Client[], user: AppUser | null): NavModel {
  // Auth resolves asynchronously; rendering an empty tree beats flashing every
  // client at a user whose role has not arrived yet.
  if (!user) return { clients: [], showTeam: false, showLeads: false, showTasks: false, showEngine: false };

  const visible =
    user.role === 'client'
      ? clients.filter((c) => user.assignedClientIds?.includes(c.id))
      : clients;

  return {
    clients: visible.map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color,
      attention: awaitingReview(c.content ?? []),
    })),
    showTeam: user.role === 'admin',
    showLeads: user.role !== 'client',
    showTasks: user.role !== 'client',
    showEngine: canUseEngine(user),
  };
}
