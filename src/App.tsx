import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { RefreshCw, ShieldCheck, LogOut } from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signInAnonymousSession,
  signOutAnonymousSession,
  testConnection,
} from './firebase';
import {
  ensureFirestoreUserProfile,
  generateRandomPersona,
  loadOrCreateGuestIdentity,
  saveGuestIdentity,
  updateAnonymousProfileInFirestore,
} from './utils/anonymousIdentity';
import { AvatarBadge } from './components/AvatarBadge';
import { WorryBoardSection } from './components/WorryBoardSection';
import { MatchingChatSection } from './components/MatchingChatSection';
import { RegionalSupportSection } from './components/RegionalSupportSection';
import { DailyMissionsSection } from './components/DailyMissionsSection';
import type { AnonymousIdentity, ChatRoom, WorryPost, WorryTag } from './types';

export default function App() {
  const [identity, setIdentity] = useState<AnonymousIdentity>(() =>
    loadOrCreateGuestIdentity()
  );
  const [authLoading, setAuthLoading] = useState(true);
  const [posts, setPosts] = useState<WorryPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(true);
  const [chatRooms, setChatRooms] = useState<ChatRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const showNotice = useCallback((msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => {
      setStatusMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  // Verify Firestore connectivity on startup
  useEffect(() => {
    testConnection();
  }, []);

  // Sync Firebase Auth session with zero-PII random anonymous identity
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const guestSeed = loadOrCreateGuestIdentity();
        try {
          const profile = await ensureFirestoreUserProfile(user.uid, guestSeed);
          setIdentity(profile);
        } catch {
          setAuthLoading(false);
        }
      } else {
        setIdentity(loadOrCreateGuestIdentity());
        setChatRooms([]);
        setActiveRoomId(null);
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Real-time public worry board listener
  useEffect(() => {
    const path = 'posts';
    const q = query(
      collection(db, 'posts'),
      where('visibility', '==', 'public'),
      limit(60)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WorryPost, 'id'>),
        }));
        list.sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setPosts(list);
        setPostsLoading(false);
      },
      (error) => {
        setPostsLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return () => unsub();
  }, []);

  // Real-time 1:1 chat rooms listener for authenticated user
  useEffect(() => {
    if (!identity.isAuthenticated) return;

    const path = 'chatRooms';
    const q = query(
      collection(db, 'chatRooms'),
      where('participantUids', 'array-contains', identity.uid),
      limit(30)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatRoom, 'id'>),
        }));
        list.sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
        setChatRooms(list);
        if (!activeRoomId && list.length > 0) {
          setActiveRoomId(list[0].id);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return () => unsub();
  }, [identity.isAuthenticated, identity.uid, activeRoomId]);

  const handleConnectSession = async () => {
    try {
      await signInAnonymousSession();
      showNotice('익명 보호 세션이 연결되었습니다. 무작위 닉네임으로 안전하게 활동할 수 있어요.');
    } catch {
      showNotice('세션 연결이 취소되었거나 팝업이 차단되었습니다. 브라우저 팝업 설정을 확인해 주세요.');
    }
  };

  const handleDisconnectSession = async () => {
    await signOutAnonymousSession();
    showNotice('익명 보호 세션 연결을 해제했습니다.');
  };

  const handleRerollIdentity = async () => {
    const fresh = generateRandomPersona();
    const updated: AnonymousIdentity = {
      ...identity,
      nickname: fresh.nickname,
      avatarId: fresh.avatarId,
      avatarTone: fresh.avatarTone,
    };
    setIdentity(updated);

    if (identity.isAuthenticated) {
      await updateAnonymousProfileInFirestore(identity.uid, {
        nickname: fresh.nickname,
        avatarId: fresh.avatarId,
        avatarTone: fresh.avatarTone,
      });
    } else {
      saveGuestIdentity(updated);
    }
    showNotice(`새 익명 닉네임 ‘${fresh.nickname}’으로 변경되었습니다.`);
  };

  const handleUpdatePreferredTags = async (tags: WorryTag[]) => {
    const updated: AnonymousIdentity = {
      ...identity,
      preferredTags: tags,
    };
    setIdentity(updated);
    if (identity.isAuthenticated) {
      await updateAnonymousProfileInFirestore(identity.uid, { preferredTags: tags });
    } else {
      saveGuestIdentity(updated);
    }
  };

  const handleToggleMission = async (missionId: string) => {
    const exists = identity.completedMissions.includes(missionId);
    const next = exists
      ? identity.completedMissions.filter((id) => id !== missionId)
      : [...identity.completedMissions, missionId].slice(0, 30);

    const updated: AnonymousIdentity = {
      ...identity,
      completedMissions: next,
    };
    setIdentity(updated);

    if (identity.isAuthenticated) {
      await updateAnonymousProfileInFirestore(identity.uid, { completedMissions: next });
    } else {
      saveGuestIdentity(updated);
    }
  };

  const handleStartChatFromPost = async (post: WorryPost, sharedTags: WorryTag[]) => {
    if (!identity.isAuthenticated) {
      showNotice('1:1 실시간 익명 대화를 시작하려면 아래에서 익명 보호 세션을 연결해 주세요.');
      await handleConnectSession();
      return;
    }

    if (post.authorUid === identity.uid) {
      showNotice('내가 작성한 글과는 대화를 열 수 없습니다.');
      return;
    }

    const existingRoom = chatRooms.find(
      (r) =>
        r.status === 'active' &&
        r.postId === post.id &&
        r.participantUids.includes(identity.uid) &&
        r.participantUids.includes(post.authorUid)
    );

    if (existingRoom) {
      setActiveRoomId(existingRoom.id);
      document.getElementById('matching')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }

    const roomRef = doc(collection(db, 'chatRooms'));
    const path = `chatRooms/${roomRef.id}`;
    const tagsToSave = (sharedTags.length > 0 ? sharedTags : post.tags).slice(0, 4);

    try {
      await setDoc(roomRef, {
        postId: post.id,
        sharedTags: tagsToSave,
        initiatorUid: identity.uid,
        initiatorNickname: identity.nickname,
        initiatorAvatarId: identity.avatarId,
        initiatorAvatarTone: identity.avatarTone,
        peerUid: post.authorUid,
        peerNickname: post.authorNickname,
        peerAvatarId: post.authorAvatarId,
        peerAvatarTone: post.authorAvatarTone,
        participantUids: [identity.uid, post.authorUid],
        status: 'active',
        lastMessage: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActiveRoomId(roomRef.id);
      showNotice(`${post.authorNickname}님과의 1:1 익명 대화방이 열렸습니다.`);
      document.getElementById('matching')?.scrollIntoView({ behavior: 'smooth' });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  return (
    <div id="top" className="min-h-screen bg-[#F8F7F4] text-[#1C1E1C] flex flex-col">
      {/* Strictly 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#F8F7F4]/95 backdrop-blur-sm border-b border-[#E4E1DA]">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-[#1C1E1C] whitespace-nowrap shrink-0 font-editorial"
          >
            마음 연결소
          </a>

          <nav
            aria-label="주요 메뉴"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5A625B]"
          >
            <a
              href="#board"
              className="hover:text-[#1C1E1C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              고민 게시판
            </a>
            <a
              href="#matching"
              className="hover:text-[#1C1E1C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              비슷한 연결
            </a>
            <a
              href="#support"
              className="hover:text-[#1C1E1C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              지역 지원
            </a>
            <a
              href="#missions"
              className="hover:text-[#1C1E1C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              일상 미션
            </a>
          </nav>

          <div className="shrink-0">
            <a
              href="#board"
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#1F5E52] text-white text-xs font-medium hover:bg-[#16463D] transition-colors whitespace-nowrap shrink-0"
            >
              고민 나누기
            </a>
          </div>
        </div>
      </header>

      {/* Non-intrusive Toast Notification */}
      {statusMessage && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#1C1E1C] text-white text-xs px-4 py-3 rounded-xl shadow-lg"
        >
          {statusMessage}
        </div>
      )}

      <main className="flex-1">
        {/* Hero Section */}
        <section className="py-14 md:py-20">
          <div className="max-w-6xl mx-auto px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between gap-8 py-2">
                <div>
                  <p className="text-xs font-medium text-[#1F5E52] mb-4">
                    청년 고립·은둔 마음 안심 연결 공간
                  </p>
                  <h1 className="text-[clamp(2.15rem,3.8vw,3.25rem)] font-bold text-[#1C1E1C] leading-[1.22] mb-5 [text-wrap:balance]">
                    혼자 견디던 밤을, 익명의 온기로 잇는 곳
                  </h1>
                  <p className="text-base text-[#5A625B] leading-relaxed max-w-xl">
                    이름도, 나이도, 지금 어떤 모습인지도 묻지 않습니다. 무작위로 건네받은 익명 닉네임으로 마음속 고민을 나누고, 비슷한 태그를 가진 이웃과 연결되며, 내 지역의 심리·복지 지원과 작은 일상 미션을 만나보세요.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <a
                    href="#board"
                    className="inline-flex items-center justify-center px-6 py-3 rounded-lg bg-[#1F5E52] text-white text-sm font-medium hover:bg-[#16463D] transition-colors whitespace-nowrap shrink-0"
                  >
                    익명 고민 나누기
                  </a>
                  <a
                    href="#support"
                    className="inline-flex items-center justify-center px-4 py-3 text-sm font-medium text-[#1C1E1C] hover:text-[#1F5E52] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
                  >
                    가까운 지역 지원 찾기
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-72 sm:h-80 lg:h-full min-h-[320px] rounded-2xl overflow-hidden bg-[#EFECE6] border border-[#E4E1DA]">
                  {!heroImageFailed ? (
                    <img
                      src="/src/assets/images/hero_dawn_window_1795763414170.jpg"
                      alt="아침 햇살이 스며드는 조용한 창가와 따뜻한 찻잔"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImageFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#EFECE6] to-[#E3ECE8]">
                      <p className="text-lg font-editorial font-bold text-[#1C1E1C]">
                        마음 연결소
                      </p>
                      <p className="text-xs text-[#5A625B] mt-2">
                        당신의 속도로 세상에 닿는 작은 창문
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Full-Width Anonymous Persona Utility Strip Below Hero */}
            <div className="mt-10 bg-white border border-[#E4E1DA] rounded-2xl p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                <AvatarBadge
                  avatarId={identity.avatarId}
                  tone={identity.avatarTone}
                  size="lg"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[#5A625B] mb-0.5">
                    <span>오늘 내게 배정된 무작위 익명 닉네임</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#1F5E52] font-medium">
                      {authLoading
                        ? '세션 확인 중'
                        : identity.isAuthenticated
                        ? '익명 보호 세션 연결됨'
                        : '임시 익명 닉네임'}
                    </span>
                  </div>
                  <p className="text-lg font-bold text-[#1C1E1C] truncate">
                    {identity.nickname}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleRerollIdentity}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E4E1DA] bg-[#F8F7F4] text-xs font-medium text-[#1C1E1C] hover:bg-[#EFECE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>새 닉네임·아바타 뽑기</span>
                </button>

                {identity.isAuthenticated ? (
                  <button
                    type="button"
                    onClick={handleDisconnectSession}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#E4E1DA] text-xs font-medium text-[#5A625B] hover:text-[#1C1E1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>세션 연결 해제</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleConnectSession}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1F5E52] text-white text-xs font-medium hover:bg-[#16463D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>익명 보호 세션 연결 (개인정보 비공개)</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Section 01: Anonymous Worry Board */}
        <WorryBoardSection
          identity={identity}
          posts={posts}
          postsLoading={postsLoading}
          onConnectSession={handleConnectSession}
          onStartChatFromPost={handleStartChatFromPost}
        />

        {/* Section 02: Tag-Based Matching & Real-Time 1:1 Anonymous Chat */}
        <MatchingChatSection
          identity={identity}
          posts={posts}
          chatRooms={chatRooms}
          activeRoomId={activeRoomId}
          onSelectRoom={setActiveRoomId}
          onStartChatFromPost={handleStartChatFromPost}
          onConnectSession={handleConnectSession}
          onUpdatePreferredTags={handleUpdatePreferredTags}
        />

        {/* Section 03: Regional Psychological & Welfare Support Directory */}
        <RegionalSupportSection />

        {/* Section 04: Gentle Daily Small Missions */}
        <DailyMissionsSection
          completedMissions={identity.completedMissions}
          onToggleMission={handleToggleMission}
        />
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#E4E1DA] bg-[#EFECE6]/50 py-12">
        <div className="max-w-6xl mx-auto px-6 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <p className="text-base font-bold font-editorial text-[#1C1E1C]">
              마음 연결소
            </p>
            <p className="text-xs text-[#5A625B] mt-1.5 max-w-md leading-relaxed">
              모든 게시글과 대화는 무작위 익명 닉네임과 기본 아바타로만 표시되며, 개인을 식별할 수 있는 어떠한 정보도 공개되지 않습니다.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 text-xs text-[#5A625B]">
            <a href="#board" className="hover:text-[#1C1E1C] whitespace-nowrap">
              고민 게시판
            </a>
            <a href="#matching" className="hover:text-[#1C1E1C] whitespace-nowrap">
              비슷한 연결
            </a>
            <a href="#support" className="hover:text-[#1C1E1C] whitespace-nowrap">
              지역 지원
            </a>
            <a href="#missions" className="hover:text-[#1C1E1C] whitespace-nowrap">
              일상 미션
            </a>
            <span className="font-mono tabular-nums text-[#1C1E1C]">
              24시간 상담 109 · 1577-0199
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
