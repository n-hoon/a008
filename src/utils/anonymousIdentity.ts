import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { AnonymousIdentity, AvatarId, AvatarTone, WorryTag } from '../types';

const ADJECTIVES = [
  '따뜻한',
  '푸른',
  '조용한',
  '은은한',
  '포근한',
  '잔잔한',
  '다정한',
  '맑은',
  '고요한',
  '부드러운',
  '담담한',
  '선선한',
  '느긋한',
  '포실한',
] as const;

const NOUN_AVATAR_PAIRS: { noun: string; avatarId: AvatarId }[] = [
  { noun: '구름', avatarId: 'cloud' },
  { noun: '숲', avatarId: 'forest' },
  { noun: '파도', avatarId: 'wave' },
  { noun: '달빛', avatarId: 'moon' },
  { noun: '나뭇잎', avatarId: 'leaf' },
  { noun: '별빛', avatarId: 'star' },
  { noun: '새벽', avatarId: 'dawn' },
  { noun: '조약돌', avatarId: 'pebble' },
];

const AVATAR_TONES: AvatarTone[] = ['sage', 'mist', 'sand', 'dusk', 'clay', 'moss'];

const GUEST_STORAGE_KEY = 'maeum_anonymous_persona_v1';

export function generateRandomPersona(): {
  nickname: string;
  avatarId: AvatarId;
  avatarTone: AvatarTone;
} {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const pair = NOUN_AVATAR_PAIRS[Math.floor(Math.random() * NOUN_AVATAR_PAIRS.length)];
  const tone = AVATAR_TONES[Math.floor(Math.random() * AVATAR_TONES.length)];
  const code = Math.floor(100 + Math.random() * 900);
  return {
    nickname: `${adj} ${pair.noun} #${code}`,
    avatarId: pair.avatarId,
    avatarTone: tone,
  };
}

export function loadOrCreateGuestIdentity(): AnonymousIdentity {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AnonymousIdentity>;
      if (parsed.nickname && parsed.avatarId && parsed.avatarTone) {
        return {
          uid: parsed.uid || `guest_${Math.random().toString(36).slice(2, 10)}`,
          nickname: parsed.nickname,
          avatarId: parsed.avatarId,
          avatarTone: parsed.avatarTone,
          isAuthenticated: false,
          preferredTags: Array.isArray(parsed.preferredTags) ? parsed.preferredTags : [],
          completedMissions: Array.isArray(parsed.completedMissions)
            ? parsed.completedMissions
            : [],
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  const generated = generateRandomPersona();
  const guest: AnonymousIdentity = {
    uid: `guest_${Math.random().toString(36).slice(2, 10)}`,
    nickname: generated.nickname,
    avatarId: generated.avatarId,
    avatarTone: generated.avatarTone,
    isAuthenticated: false,
    preferredTags: [],
    completedMissions: [],
  };
  saveGuestIdentity(guest);
  return guest;
}

export function saveGuestIdentity(identity: AnonymousIdentity): void {
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(identity));
  } catch {
    // ignore storage errors
  }
}

export async function ensureFirestoreUserProfile(
  uid: string,
  guestSeed: AnonymousIdentity
): Promise<AnonymousIdentity> {
  const path = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid,
        nickname: String(data.nickname || guestSeed.nickname),
        avatarId: (data.avatarId as AvatarId) || guestSeed.avatarId,
        avatarTone: (data.avatarTone as AvatarTone) || guestSeed.avatarTone,
        isAuthenticated: true,
        preferredTags: Array.isArray(data.preferredTags) ? (data.preferredTags as WorryTag[]) : [],
        completedMissions: Array.isArray(data.completedMissions)
          ? (data.completedMissions as string[])
          : [],
      };
    }

    // Never store email, real name, or Google photoURL — strictly random nickname & default avatar
    const fresh = generateRandomPersona();
    const initialNickname = guestSeed.nickname || fresh.nickname;
    const initialAvatarId = guestSeed.avatarId || fresh.avatarId;
    const initialAvatarTone = guestSeed.avatarTone || fresh.avatarTone;

    await setDoc(userRef, {
      uid,
      nickname: initialNickname,
      avatarId: initialAvatarId,
      avatarTone: initialAvatarTone,
      preferredTags: guestSeed.preferredTags.slice(0, 5),
      completedMissions: guestSeed.completedMissions.slice(0, 30),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      uid,
      nickname: initialNickname,
      avatarId: initialAvatarId,
      avatarTone: initialAvatarTone,
      isAuthenticated: true,
      preferredTags: guestSeed.preferredTags.slice(0, 5),
      completedMissions: guestSeed.completedMissions.slice(0, 30),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateAnonymousProfileInFirestore(
  uid: string,
  updates: Partial<Pick<AnonymousIdentity, 'nickname' | 'avatarId' | 'avatarTone' | 'preferredTags' | 'completedMissions'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
