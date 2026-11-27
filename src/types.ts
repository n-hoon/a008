import type { Timestamp } from 'firebase/firestore';

export type AvatarId =
  | 'cloud'
  | 'forest'
  | 'wave'
  | 'moon'
  | 'leaf'
  | 'star'
  | 'dawn'
  | 'pebble';

export type AvatarTone = 'sage' | 'mist' | 'sand' | 'dusk' | 'clay' | 'moss';

export type WorryTag =
  | '대인관계'
  | '취업·진로'
  | '수면·생활리듬'
  | '무기력·우울'
  | '가족·주거'
  | '은둔·외출연습'
  | '자존감'
  | '경제적부담';

export type MoodType = 'heavy' | 'anxious' | 'lonely' | 'hopeful';

export interface AnonymousIdentity {
  uid: string;
  nickname: string;
  avatarId: AvatarId;
  avatarTone: AvatarTone;
  isAuthenticated: boolean;
  preferredTags: WorryTag[];
  completedMissions: string[];
}

export interface WorryPost {
  id: string;
  authorUid: string;
  authorNickname: string;
  authorAvatarId: AvatarId;
  authorAvatarTone: AvatarTone;
  title: string;
  content: string;
  tags: WorryTag[];
  mood: MoodType;
  openToChat: boolean;
  empathyCount: number;
  replyCount: number;
  lastReplyId: string;
  visibility: 'public';
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface WorryReply {
  id: string;
  postId: string;
  authorUid: string;
  authorNickname: string;
  authorAvatarId: AvatarId;
  authorAvatarTone: AvatarTone;
  content: string;
  visibility: 'public';
  createdAt: Timestamp | null;
}

export interface ChatRoom {
  id: string;
  postId: string;
  sharedTags: WorryTag[];
  initiatorUid: string;
  initiatorNickname: string;
  initiatorAvatarId: AvatarId;
  initiatorAvatarTone: AvatarTone;
  peerUid: string;
  peerNickname: string;
  peerAvatarId: AvatarId;
  peerAvatarTone: AvatarTone;
  participantUids: string[];
  status: 'active' | 'closed';
  lastMessage: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderUid: string;
  senderNickname: string;
  senderAvatarId: AvatarId;
  senderAvatarTone: AvatarTone;
  participantUids: string[];
  text: string;
  createdAt: Timestamp | null;
}

export type RegionName =
  | '전체'
  | '전국'
  | '서울'
  | '경기'
  | '인천'
  | '부산'
  | '대구'
  | '광주'
  | '대전·충청';

export type SupportCategory = '전체' | '긴급·심리상담' | '고립·은둔 전담' | '청년정책·생활';

export interface SupportResource {
  id: string;
  name: string;
  region: Exclude<RegionName, '전체'>;
  category: Exclude<SupportCategory, '전체'>;
  phone: string;
  hours: string;
  summary: string;
  target: string;
  url: string;
}

export type MissionCategory = '방 안에서의 첫 걸음' | '감각 깨우기' | '바깥 공기 만나기';

export interface DailyMission {
  id: string;
  title: string;
  category: MissionCategory;
  duration: string;
  difficulty: '매우 쉬움' | '가벼움' | '조금 용기';
  guide: string;
}
