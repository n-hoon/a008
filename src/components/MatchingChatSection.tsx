import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { MessagesSquare, Send, XCircle } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { WORRY_TAGS } from '../data/supportAndMissions';
import { AvatarBadge } from './AvatarBadge';
import type { AnonymousIdentity, ChatMessage, ChatRoom, WorryPost, WorryTag } from '../types';

interface MatchingChatSectionProps {
  identity: AnonymousIdentity;
  posts: WorryPost[];
  chatRooms: ChatRoom[];
  activeRoomId: string | null;
  onSelectRoom: (roomId: string | null) => void;
  onStartChatFromPost: (post: WorryPost, sharedTags: WorryTag[]) => Promise<void>;
  onConnectSession: () => Promise<void>;
  onUpdatePreferredTags: (tags: WorryTag[]) => Promise<void>;
}

export function MatchingChatSection({
  identity,
  posts,
  chatRooms,
  activeRoomId,
  onSelectRoom,
  onStartChatFromPost,
  onConnectSession,
  onUpdatePreferredTags,
}: MatchingChatSectionProps) {
  const [matchTags, setMatchTags] = useState<WorryTag[]>(
    identity.preferredTags.length > 0 ? identity.preferredTags : ['대인관계', '은둔·외출연습']
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messageInput, setMessageInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    if (identity.preferredTags.length > 0) {
      setMatchTags(identity.preferredTags);
    }
  }, [identity.preferredTags]);

  const activeRoom = useMemo(
    () => chatRooms.find((r) => r.id === activeRoomId) || null,
    [chatRooms, activeRoomId]
  );

  // Real-time messages listener for the selected chat room
  useEffect(() => {
    if (!activeRoomId || !identity.isAuthenticated) {
      setMessages([]);
      return;
    }

    setMessagesLoading(true);
    const msgPath = `chatRooms/${activeRoomId}/messages`;
    const q = query(
      collection(db, 'chatRooms', activeRoomId, 'messages'),
      where('participantUids', 'array-contains', identity.uid),
      limit(100)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ChatMessage, 'id'>),
        }));
        list.sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
        setMessages(list);
        setMessagesLoading(false);
      },
      (error) => {
        setMessagesLoading(false);
        handleFirestoreError(error, OperationType.LIST, msgPath);
      }
    );

    return () => unsub();
  }, [activeRoomId, identity.isAuthenticated, identity.uid]);

  const matchedPosts = useMemo(() => {
    if (matchTags.length === 0) return [];
    return posts
      .filter((p) => p.openToChat && p.authorUid !== identity.uid)
      .map((p) => {
        const shared = p.tags.filter((t) => matchTags.includes(t));
        return { post: p, shared };
      })
      .filter((item) => item.shared.length > 0)
      .sort((a, b) => b.shared.length - a.shared.length)
      .slice(0, 4);
  }, [posts, matchTags, identity.uid]);

  const handleToggleMatchTag = async (tag: WorryTag) => {
    let next: WorryTag[];
    if (matchTags.includes(tag)) {
      next = matchTags.length > 1 ? matchTags.filter((t) => t !== tag) : matchTags;
    } else if (matchTags.length >= 3) {
      next = [...matchTags.slice(1), tag];
    } else {
      next = [...matchTags, tag];
    }
    setMatchTags(next);
    await onUpdatePreferredTags(next);
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeRoom || activeRoom.status !== 'active' || !identity.isAuthenticated) return;
    const cleanText = messageInput.trim().slice(0, 500);
    if (!cleanText) return;

    setIsSending(true);
    const msgRef = doc(collection(db, 'chatRooms', activeRoom.id, 'messages'));
    const roomRef = doc(db, 'chatRooms', activeRoom.id);
    const path = `chatRooms/${activeRoom.id}/messages/${msgRef.id}`;

    try {
      const batch = writeBatch(db);
      batch.set(msgRef, {
        roomId: activeRoom.id,
        senderUid: identity.uid,
        senderNickname: identity.nickname,
        senderAvatarId: identity.avatarId,
        senderAvatarTone: identity.avatarTone,
        participantUids: activeRoom.participantUids,
        text: cleanText,
        createdAt: serverTimestamp(),
      });
      batch.update(roomRef, {
        lastMessage: cleanText.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setMessageInput('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setIsSending(false);
    }
  };

  const handleCloseRoom = async (room: ChatRoom) => {
    if (!identity.isAuthenticated || room.status === 'closed') return;
    const path = `chatRooms/${room.id}`;
    try {
      await updateDoc(doc(db, 'chatRooms', room.id), {
        status: 'closed',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  return (
    <section id="matching" className="py-20 border-t border-[#E4E1DA]">
      <div className="max-w-6xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch mb-10">
          <div className="lg:col-span-7 flex flex-col justify-between gap-6">
            <div>
              <p className="text-sm font-medium text-[#1F5E52] mb-2">
                02. 비슷한 고민 연결 · 실시간 익명 대화
              </p>
              <h2 className="text-3xl md:text-4xl font-bold text-[#1C1E1C] leading-tight mb-4 [text-wrap:balance]">
                지금 내 마음과 닮은 태그를 가진 이웃과 조용히 대화를 이어보세요
              </h2>
              <p className="text-sm md:text-base text-[#5A625B] leading-relaxed max-w-2xl">
                서로의 실명도 얼굴도 알 수 없지만, 비슷한 고민 태그를 통해 지금 가장 공감이 통하는 상대와 1:1 실시간 익명 대화방으로 연결됩니다.
              </p>
            </div>

            <div className="bg-white border border-[#E4E1DA] rounded-xl p-5">
              <p className="text-xs font-semibold text-[#1C1E1C] mb-3">
                내가 지금 나누고 싶은 고민 태그 (최대 3개)
              </p>
              <div className="flex flex-wrap gap-2">
                {WORRY_TAGS.map((tag) => {
                  const selected = matchTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleToggleMatchTag(tag)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selected
                          ? 'bg-[#1F5E52] text-white'
                          : 'bg-[#F8F7F4] border border-[#E4E1DA] text-[#5A625B] hover:text-[#1C1E1C]'
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="h-64 lg:h-full min-h-[240px] rounded-xl overflow-hidden bg-[#EFECE6] border border-[#E4E1DA]">
              {!imageFailed ? (
                <img
                  src="/src/assets/images/connection_warm_letters_1795763414553.jpg"
                  alt="따뜻한 차와 편지지가 놓인 조용한 책상"
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#EFECE6] to-[#E5EBEF]">
                  <p className="text-sm font-medium text-[#1F5E52]">1:1 익명 대화방</p>
                  <p className="text-xs text-[#5A625B] mt-1">비슷한 고민을 가진 이웃과의 조용한 연결</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Matched Candidates */}
        <div className="mb-10">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h3 className="text-base font-semibold text-[#1C1E1C]">
              선택한 태그와 일치하는 실시간 연결 추천
            </h3>
            <span className="text-xs text-[#5A625B] tabular-nums">
              {matchedPosts.length}개의 연결 가능 글
            </span>
          </div>

          {matchedPosts.length === 0 ? (
            <div className="bg-white border border-[#E4E1DA] rounded-xl p-8 text-center">
              <p className="text-sm text-[#5A625B]">
                현재 선택한 태그와 일치하는 1:1 대화 열림 글이 아직 없습니다. 위 게시판에서 고민을 올려두면 비슷한 태그의 분이 연결될 수 있어요.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {matchedPosts.map(({ post, shared }) => (
                <div
                  key={post.id}
                  className="bg-white border border-[#E4E1DA] rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3 mb-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarBadge
                          avatarId={post.authorAvatarId}
                          tone={post.authorAvatarTone}
                          size="sm"
                        />
                        <span className="text-xs font-semibold text-[#1C1E1C] truncate">
                          {post.authorNickname}
                        </span>
                      </div>
                      <span className="text-xs font-medium text-[#1F5E52] tabular-nums shrink-0">
                        공통 태그 {shared.length}개
                      </span>
                    </div>
                    <h4 className="text-sm font-semibold text-[#1C1E1C] mb-1.5">
                      {post.title}
                    </h4>
                    <p className="text-xs text-[#5A625B] line-clamp-2 leading-relaxed">
                      {post.content}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#EFECE6]">
                    <span className="text-[11px] text-[#5A625B] truncate">
                      {shared.map((t) => `#${t}`).join(' · ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onStartChatFromPost(post, shared)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1F5E52] text-white text-xs font-medium hover:bg-[#16463D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <MessagesSquare className="w-3.5 h-3.5" />
                      <span>1:1 대화 연결</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Real-Time Chat Room Workspace */}
        <div className="bg-white border border-[#E4E1DA] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EFECE6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-[#1C1E1C]">
                내 1:1 실시간 익명 대화방
              </h3>
              <p className="text-xs text-[#5A625B]">
                모든 대화는 무작위 닉네임과 기본 아바타로만 진행되며, 원할 때 언제든 종료할 수 있습니다
              </p>
            </div>
            {!identity.isAuthenticated && (
              <button
                type="button"
                onClick={onConnectSession}
                className="px-4 py-2 rounded-lg bg-[#1F5E52] text-white text-xs font-medium hover:bg-[#16463D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                익명 보호 세션 연결하기
              </button>
            )}
          </div>

          {!identity.isAuthenticated ? (
            <div className="p-10 text-center">
              <p className="text-sm text-[#5A625B] mb-4">
                실시간 1:1 익명 대화방을 이용하려면 익명 보호 세션을 먼저 연결해 주세요. (계정 정보는 비공개로 유지됩니다)
              </p>
              <button
                type="button"
                onClick={onConnectSession}
                className="px-5 py-2.5 rounded-lg bg-[#1F5E52] text-white text-xs font-medium hover:bg-[#16463D] transition-colors cursor-pointer"
              >
                익명 보호 세션 연결
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 min-h-[380px]">
              {/* Room List */}
              <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-[#EFECE6] divide-y divide-[#EFECE6]">
                {chatRooms.length === 0 ? (
                  <div className="p-6 text-xs text-[#5A625B] leading-relaxed">
                    아직 열린 1:1 대화방이 없습니다. 위 추천 카드나 고민 게시판에서 ‘1:1 대화 연결’을 눌러 첫 대화를 시작해 보세요.
                  </div>
                ) : (
                  chatRooms.map((room) => {
                    const isInitiator = room.initiatorUid === identity.uid;
                    const peerNickname = isInitiator ? room.peerNickname : room.initiatorNickname;
                    const peerAvatarId = isInitiator ? room.peerAvatarId : room.initiatorAvatarId;
                    const peerAvatarTone = isInitiator ? room.peerAvatarTone : room.initiatorAvatarTone;
                    const isActive = activeRoomId === room.id;

                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => onSelectRoom(room.id)}
                        className={`w-full text-left p-4 transition-colors flex items-start gap-3 cursor-pointer ${
                          isActive ? 'bg-[#F8F7F4]' : 'hover:bg-[#F8F7F4]'
                        }`}
                      >
                        <AvatarBadge avatarId={peerAvatarId} tone={peerAvatarTone} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="text-xs font-semibold text-[#1C1E1C] truncate">
                              {peerNickname}
                            </span>
                            <span className="text-[11px] text-[#5A625B] shrink-0">
                              {room.status === 'active' ? '진행 중' : '종료됨'}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#1F5E52] truncate mb-1">
                            {room.sharedTags.map((t) => `#${t}`).join(' · ')}
                          </p>
                          <p className="text-xs text-[#5A625B] truncate">
                            {room.lastMessage || '대화를 시작해 보세요'}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Active Message Stream */}
              <div className="md:col-span-8 flex flex-col justify-between">
                {!activeRoom ? (
                  <div className="flex-1 flex items-center justify-center p-8 text-center text-xs text-[#5A625B]">
                    왼쪽 목록에서 대화방을 선택하면 실시간 메시지가 표시됩니다.
                  </div>
                ) : (
                  <>
                    <div className="px-5 py-3.5 border-b border-[#EFECE6] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1C1E1C] truncate">
                          {activeRoom.initiatorUid === identity.uid
                            ? activeRoom.peerNickname
                            : activeRoom.initiatorNickname}
                        </p>
                        <p className="text-[11px] text-[#5A625B] truncate">
                          공통 태그: {activeRoom.sharedTags.map((t) => `#${t}`).join(' · ')}
                        </p>
                      </div>

                      {activeRoom.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => handleCloseRoom(activeRoom)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E4E1DA] text-xs font-medium text-[#5A625B] hover:text-[#9A3412] hover:border-[#DFC6BC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>대화 종료</span>
                        </button>
                      ) : (
                        <span className="text-xs text-[#5A625B]">종료된 대화방</span>
                      )}
                    </div>

                    <div className="flex-1 p-5 space-y-3 max-h-80 overflow-y-auto bg-[#F8F7F4]">
                      {messagesLoading ? (
                        <p className="text-xs text-[#5A625B]">대화를 불러오는 중...</p>
                      ) : messages.length === 0 ? (
                        <p className="text-xs text-[#5A625B] text-center py-8">
                          서로 비슷한 고민을 가진 이웃과 첫 인사를 건네보세요.
                        </p>
                      ) : (
                        messages.map((msg) => {
                          const isMine = msg.senderUid === identity.uid;
                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                            >
                              <span className="text-[11px] text-[#5A625B] mb-1">
                                {msg.senderNickname}
                              </span>
                              <div
                                className={`max-w-[80%] px-4 py-2.5 rounded-xl text-xs leading-relaxed ${
                                  isMine
                                    ? 'bg-[#1F5E52] text-white'
                                    : 'bg-white border border-[#E4E1DA] text-[#1C1E1C]'
                                }`}
                              >
                                {msg.text}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <form
                      onSubmit={handleSendMessage}
                      className="p-4 border-t border-[#EFECE6] bg-white flex items-center gap-2"
                    >
                      <input
                        type="text"
                        maxLength={500}
                        disabled={activeRoom.status !== 'active' || isSending}
                        value={messageInput}
                        onChange={(e) => setMessageInput(e.target.value)}
                        placeholder={
                          activeRoom.status === 'active'
                            ? '따뜻하고 조심스러운 안부를 건네보세요'
                            : '종료된 대화방에서는 메시지를 보낼 수 없습니다'
                        }
                        aria-label="실시간 익명 대화 메시지 입력"
                        className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#F8F7F4] border border-[#E4E1DA] text-xs text-[#1C1E1C] disabled:opacity-60 focus:outline-none focus:border-[#1F5E52]"
                      />
                      <button
                        type="submit"
                        disabled={activeRoom.status !== 'active' || isSending || !messageInput.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#1F5E52] text-white text-xs font-medium hover:bg-[#16463D] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>보내기</span>
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
