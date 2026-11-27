/**
 * Security Rule Verification Matrix for 마음 연결소 (Maeum Link)
 * Covers the Dirty Dozen attack payloads against firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  targetPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Post Create',
    targetPath: '/posts/post_unauth_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects creating a worry post when request.auth is null.',
  },
  {
    id: 2,
    name: 'Identity Spoofing on Post',
    targetPath: '/posts/post_spoof_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects authorUid != request.auth.uid.',
  },
  {
    id: 3,
    name: 'Ghost Field Injection',
    targetPath: '/posts/post_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects undeclared shadow keys like isFeatured: true via hasOnly().',
  },
  {
    id: 4,
    name: 'Document ID Poisoning',
    targetPath: '/posts/invalid$id..slash',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects IDs violating ^[a-zA-Z0-9_\\-]+$ or >128 chars.',
  },
  {
    id: 5,
    name: 'Tag Array Overflow & Unknown Tag',
    targetPath: '/posts/post_tag_overflow',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects >4 tags or tags outside the curated worry tag allowlist.',
  },
  {
    id: 6,
    name: 'Cross-User Profile Read',
    targetPath: '/users/victim_uid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects reading another user profile document.',
  },
  {
    id: 7,
    name: 'Unpaired Empathy Counter Tampering',
    targetPath: '/posts/post_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects empathyCount increment without atomic empathy marker creation.',
  },
  {
    id: 8,
    name: 'Orphaned Reply Write',
    targetPath: '/posts/missing_post/replies/reply_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects creating a reply when parent post does not exist.',
  },
  {
    id: 9,
    name: 'Chat Room Scraping',
    targetPath: '/chatRooms',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects listing chatRooms where request.auth.uid is not in participantUids.',
  },
  {
    id: 10,
    name: 'Closed Chat Room Message Injection',
    targetPath: '/chatRooms/room_closed/messages/msg_1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects creating messages after room status reaches closed.',
  },
  {
    id: 11,
    name: 'Client Timestamp Forgery',
    targetPath: '/posts/post_time_forge',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects createdAt != request.time.',
  },
  {
    id: 12,
    name: 'Unverified Email Bypass',
    targetPath: '/posts/post_unverified',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects writes when email_verified != true.',
  },
];
