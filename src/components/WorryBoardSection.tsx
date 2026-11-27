import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  limit,
  writeBatch,
} from 'firebase/firestore';
import { Heart, MessageCircle, MessagesSquare, Plus, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { MOOD_LABELS, WORRY_TAGS } from '../data/supportAndMissions';
import { AvatarBadge } from './AvatarBadge';
import type { AnonymousIdentity, MoodType, WorryPost, WorryReply, WorryTag } from '../types';

interface WorryBoardSectionProps {
  identity: AnonymousIdentity;
  posts: WorryPost[];
  postsLoading: boolean;
  onConnectSession: () => Promise<void>;
  onStartChatFromPost: (post: WorryPost, sharedTags: WorryTag[]) => Promise<void>;
}

function formatRelativeTime(ts: WorryPost['createdAt']): string {
  if (!ts) return '방금 전';
  const diffMs = Date.now() - ts.toMillis();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return '방금 전';
  if (mins < 60) return `${mins}분 전`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  return `${days}일 전`;
}

export function WorryBoardSection({
  identity,
  posts,
  postsLoading,
  onConnectSession,
  onStartChatFromPost,
}: WorryBoardSectionProps) {
  const [filterTag, setFilterTag] = useState<'전체' | WorryTag>('전체');
  const [isComposerOpen, setIsComposerOpen] = useState(false);

  // Composer state
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [selectedTags, setSelectedTags] = useState<WorryTag[]>(['대인관계']);
  const [mood, setMood] = useState<MoodType>('heavy');
  const [openToChat, setOpenToChat] = useState(true);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Selected post & replies state
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [replies, setReplies] = useState<WorryReply[]>([]);
  const [repliesLoading, setRepliesLoading] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [hasEmpathized, setHasEmpathized] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const selectedPost = useMemo(
    () => posts.find((p) => p.id === selectedPostId) || null,
    [posts, selectedPostId]
  );

  // Real-time replies & empathy state for selected post
  useEffect(() => {
    if (!selectedPostId) {
      setReplies([]);
      setHasEmpathized(false);
      return;
    }

    setRepliesLoading(true);
    const repliesPath = `posts/${selectedPostId}/replies`;
    const q = query(
      collection(db, 'posts', selectedPostId, 'replies'),
      where('visibility', '==', 'public'),
      limit(50)
    );

    const unsubReplies = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WorryReply, 'id'>),
        }));
        list.sort((a, b) => (a.createdAt?.toMillis() ?? 0) - (b.createdAt?.toMillis() ?? 0));
        setReplies(list);
        setRepliesLoading(false);
      },
      (error) => {
        setRepliesLoading(false);
        handleFirestoreError(error, OperationType.LIST, repliesPath);
      }
    );

    let unsubEmpathy = () => {};
    if (identity.isAuthenticated) {
      const empPath = `posts/${selectedPostId}/empathies/${identity.uid}`;
      unsubEmpathy = onSnapshot(
        doc(db, 'posts', selectedPostId, 'empathies', identity.uid),
        (snap) => {
          setHasEmpathized(snap.exists());
        },
        (error) => {
          handleFirestoreError(error, OperationType.GET, empPath);
        }
      );
    } else {
      setHasEmpathized(false);
    }

    return () => {
      unsubReplies();
      unsubEmpathy();
    };
  }, [selectedPostId, identity.isAuthenticated, identity.uid]);

  const filteredPosts = useMemo(() => {
    if (filterTag === '전체') return posts;
    return posts.filter((p) => p.tags.includes(filterTag));
  }, [posts, filterTag]);

  // Real-time tag-based recommendation when composing or viewing a post
  const composerRecommendations = useMemo(() => {
    if (selectedTags.length === 0) return [];
    return posts
      .filter((p) => p.authorUid !== identity.uid)
      .map((p) => {
        const shared = p.tags.filter((t) => selectedTags.includes(t));
        return { post: p, shared };
      })
      .filter((item) => item.shared.length > 0)
      .sort((a, b) => b.shared.length - a.shared.length)
      .slice(0, 3);
  }, [posts, selectedTags, identity.uid]);

  const selectedPostRecommendations = useMemo(() => {
    if (!selectedPost) return [];
    return posts
      .filter((p) => p.id !== selectedPost.id)
      .map((p) => {
        const shared = p.tags.filter((t) => selectedPost.tags.includes(t));
        return { post: p, shared };
      })
      .filter((item) => item.shared.length > 0)
      .sort((a, b) => b.shared.length - a.shared.length)
      .slice(0, 2);
  }, [posts, selectedPost]);

  const toggleTag = (tag: WorryTag) => {
    setSelectedTags((prev) => {
      if (prev.includes(tag)) {
        return prev.length > 1 ? prev.filter((t) => t !== tag) : prev;
      }
      if (prev.length >= 4) return prev;
      return [...prev, tag];
    });
  };

  const handleCreatePost = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!identity.isAuthenticated) {
      setActionNotice('익명 보호 세션을 먼저 연결하면 고민이 안전하게 등록됩니다.');
      return;
    }

    const cleanTitle = title.trim().slice(0, 80);
    const cleanContent = content.trim().slice(0, 1500);
    if (cleanTitle.length < 2) {
      setSubmitError('제목은 2글자 이상 적어주세요.');
      return;
    }
    if (cleanContent.length < 5) {
      setSubmitError('고민 내용은 5글자 이상 적어주세요.');
      return;
    }

    setIsSubmitting(true);
    const postRef = doc(collection(db, 'posts'));
    const path = `posts/${postRef.id}`;

    try {
      const batch = writeBatch(db);
      batch.set(postRef, {
        authorUid: identity.uid,
        authorNickname: identity.nickname,
        authorAvatarId: identity.avatarId,
        authorAvatarTone: identity.avatarTone,
        title: cleanTitle,
        content: cleanContent,
        tags: selectedTags,
        mood,
        openToChat,
        empathyCount: 0,
        replyCount: 0,
        lastReplyId: '',
        visibility: 'public',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setTitle('');
      setContent('');
      setIsComposerOpen(false);
      setSelectedPostId(postRef.id);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleEmpathy = async (post: WorryPost) => {
    if (!identity.isAuthenticated) {
      setActionNotice('공감을 남기려면 익명 보호 세션을 먼저 연결해 주세요.');
      return;
    }
    const postRef = doc(db, 'posts', post.id);
    const empRef = doc(db, 'posts', post.id, 'empathies', identity.uid);
    const path = `posts/${post.id}/empathies/${identity.uid}`;

    try {
      const batch = writeBatch(db);
      if (hasEmpathized) {
        batch.delete(empRef);
        batch.update(postRef, {
          empathyCount: Math.max(0, post.empathyCount - 1),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(empRef, {
          uid: identity.uid,
          createdAt: serverTimestamp(),
        });
        batch.update(postRef, {
          empathyCount: post.empathyCount + 1,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  };

  const handleCreateReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPost) return;
    if (!identity.isAuthenticated) {
      setActionNotice('응원 댓글을 남기려면 익명 보호 세션을 먼저 연결해 주세요.');
      return;
    }
    const cleanReply = replyText.trim().slice(0, 600);
    if (cleanReply.length < 2) return;

    setIsSendingReply(true);
    const replyRef = doc(collection(db, 'posts', selectedPost.id, 'replies'));
    const postRef = doc(db, 'posts', selectedPost.id);
    const path = `posts/${selectedPost.id}/replies/${replyRef.id}`;

    try {
      const batch = writeBatch(db);
      batch.set(replyRef, {
        postId: selectedPost.id,
        authorUid: identity.uid,
        authorNickname: identity.nickname,
        authorAvatarId: identity.avatarId,
        authorAvatarTone: identity.avatarTone,
        content: cleanReply,
        visibility: 'public',
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, {
        replyCount: selectedPost.replyCount + 1,
        lastReplyId: replyRef.id,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setReplyText('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!identity.isAuthenticated) return;
    const path = `posts/${postId}`;
    try {
      await deleteDoc(doc(db, 'posts', postId));
      if (selectedPostId === postId) {
        setSelectedPostId(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  return (
    <section id="board" className="py-20 border-t border-[#E4E1DA]">
      <div className="max-w-6xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <p className="text-sm font-medium text-[#1F5E52] mb-2">
              01. 익명 고민 게시판
            </p>
            <h2 className="text-3xl md:text-4xl font-bold text-[#1C1E1C] leading-tight [text-wrap:balance]">
              무작위 닉네임 뒤에서, 오늘 마음속 이야기를 꺼내놓아도 괜찮아요
            </h2>
          </div>

          <button
            type="button"
            onClick={() => setIsComposerOpen((v) => !v)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#1F5E52] text-white text-sm font-medium hover:bg-[#16463D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isComposerOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{isComposerOpen ? '작성창 닫기' : '익명 고민 작성하기'}</span>
          </button>
        </div>

        {/* Auth guidance banner if triggered by guest action */}
        {actionNotice && !identity.isAuthenticated && (
          <div className="mb-6 bg-[#EFECE6] border border-[#DFDBD2] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-[#1C1E1C]">{actionNotice}</p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  await onConnectSession();
                  setActionNotice(null);
                }}
                className="px-4 py-2 rounded-lg bg-[#1F5E52] text-white text-xs font-medium hover:bg-[#16463D] transition-colors whitespace-nowrap cursor-pointer"
              >
                익명 보호 세션 연결하기
              </button>
              <button
                type="button"
                onClick={() => setActionNotice(null)}
                className="px-3 py-2 rounded-lg text-xs text-[#5A625B] hover:text-[#1C1E1C] cursor-pointer"
              >
                닫기
              </button>
            </div>
          </div>
        )}

        {/* Worry Composer Drawer */}
        {isComposerOpen && (
          <form
            onSubmit={handleCreatePost}
            className="mb-10 bg-white border border-[#E4E1DA] rounded-2xl p-6 md:p-8"
          >
            <div className="flex items-center justify-between gap-4 pb-5 mb-6 border-b border-[#EFECE6]">
              <div className="flex items-center gap-3">
                <AvatarBadge
                  avatarId={identity.avatarId}
                  tone={identity.avatarTone}
                  size="md"
                />
                <div>
                  <p className="text-sm font-semibold text-[#1C1E1C]">
                    {identity.nickname}
                  </p>
                  <p className="text-xs text-[#5A625B]">
                    무작위 닉네임으로 게시되며 개인정보는 어디에도 표시되지 않습니다
                  </p>
                </div>
              </div>
              {!identity.isAuthenticated && (
                <button
                  type="button"
                  onClick={onConnectSession}
                  className="px-3.5 py-2 rounded-lg border border-[#1F5E52] text-[#1F5E52] text-xs font-medium hover:bg-[#E6F0ED] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  세션 연결 후 작성 가능
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 flex flex-col gap-5">
                <div>
                  <label htmlFor="worry-title" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                    고민 한 줄 제목
                  </label>
                  <input
                    id="worry-title"
                    type="text"
                    maxLength={80}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="예: 요즘 밤낮이 완전히 바뀌어 다시 시작하기가 막막해요"
                    className="w-full px-4 py-2.5 rounded-lg bg-[#F8F7F4] border border-[#E4E1DA] text-sm text-[#1C1E1C] focus:outline-none focus:border-[#1F5E52]"
                  />
                </div>

                <div>
                  <label htmlFor="worry-content" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                    마음속 이야기 (최대 1,500자)
                  </label>
                  <textarea
                    id="worry-content"
                    rows={5}
                    maxLength={1500}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="누군가에게 차마 말하지 못했던 감정이나 상황을 편하게 적어보세요."
                    className="w-full px-4 py-3 rounded-lg bg-[#F8F7F4] border border-[#E4E1DA] text-sm text-[#1C1E1C] leading-relaxed focus:outline-none focus:border-[#1F5E52]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="worry-mood" className="block text-xs font-medium text-[#5A625B] mb-1.5">
                      지금 가장 가까운 마음
                    </label>
                    <select
                      id="worry-mood"
                      value={mood}
                      onChange={(e) => setMood(e.target.value as MoodType)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#F8F7F4] border border-[#E4E1DA] text-sm text-[#1C1E1C] focus:outline-none focus:border-[#1F5E52]"
                    >
                      {Object.entries(MOOD_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-end">
                    <label className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#F8F7F4] border border-[#E4E1DA] w-full cursor-pointer">
                      <input
                        type="checkbox"
                        checked={openToChat}
                        onChange={(e) => setOpenToChat(e.target.checked)}
                        className="accent-[#1F5E52] w-4 h-4"
                      />
                      <span className="text-xs font-medium text-[#1C1E1C]">
                        비슷한 태그 분과 1:1 대화 열기
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Right Column: Tag Picker + Real-Time Similar Post Recommendation */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-5">
                <div>
                  <p className="text-xs font-medium text-[#5A625B] mb-2">
                    고민 태그 선택 (1~4개 · 선택 즉시 유사한 글 추천)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {WORRY_TAGS.map((tag) => {
                      const active = selectedTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleTag(tag)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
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

                {/* Live Tag-Matched Recommendations */}
                <div className="bg-[#F8F7F4] border border-[#E4E1DA] rounded-xl p-4">
                  <p className="text-xs font-semibold text-[#1C1E1C] mb-2">
                    선택한 태그와 맞닿아 있는 다른 분의 이야기
                  </p>
                  {composerRecommendations.length === 0 ? (
                    <p className="text-xs text-[#5A625B] leading-relaxed">
                      아직 같은 태그의 글이 올라오지 않았어요. 첫 이야기를 올려두면 비슷한 고민을 가진 분과 연결됩니다.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {composerRecommendations.map(({ post, shared }) => (
                        <div
                          key={post.id}
                          className="bg-white border border-[#E4E1DA] rounded-lg p-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#1C1E1C] truncate">
                              {post.title}
                            </p>
                            <p className="text-[11px] text-[#5A625B] mt-0.5 truncate">
                              공통 태그 {shared.length}개 · {shared.join(', ')}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPostId(post.id);
                                setIsComposerOpen(false);
                              }}
                              className="px-2.5 py-1.5 rounded-md bg-[#EFECE6] text-[11px] font-medium text-[#1C1E1C] hover:bg-[#E4E1DA] whitespace-nowrap cursor-pointer"
                            >
                              읽기
                            </button>
                            {post.openToChat && (
                              <button
                                type="button"
                                onClick={() => onStartChatFromPost(post, shared)}
                                className="px-2.5 py-1.5 rounded-md bg-[#1F5E52] text-[11px] font-medium text-white hover:bg-[#16463D] whitespace-nowrap cursor-pointer"
                              >
                                대화 연결
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {submitError && (
                  <p className="text-xs font-medium text-[#9A3412]">{submitError}</p>
                )}

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsComposerOpen(false)}
                    className="px-4 py-2.5 rounded-lg border border-[#E4E1DA] text-xs font-medium text-[#5A625B] hover:text-[#1C1E1C] cursor-pointer"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 rounded-lg bg-[#1F5E52] text-white text-xs font-medium hover:bg-[#16463D] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {isSubmitting ? '올리는 중...' : '익명으로 고민 올리기'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* Tag Filter Bar */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-8">
          {(['전체', ...WORRY_TAGS] as const).map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setFilterTag(tag)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filterTag === tag
                  ? 'bg-[#1F5E52] text-white'
                  : 'bg-white border border-[#E4E1DA] text-[#5A625B] hover:text-[#1C1E1C]'
              }`}
            >
              {tag === '전체' ? '전체 고민' : `#${tag}`}
            </button>
          ))}
        </div>

        {/* Feed + Detail Split Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Feed List */}
          <div className={`${selectedPost ? 'lg:col-span-6' : 'lg:col-span-12'} grid grid-cols-1 ${selectedPost ? '' : 'md:grid-cols-2'} gap-4`}>
            {postsLoading ? (
              <div className="col-span-full bg-white border border-[#E4E1DA] rounded-xl p-10 text-center text-sm text-[#5A625B]">
                익명 고민을 불러오는 중입니다...
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="col-span-full bg-white border border-[#E4E1DA] rounded-xl p-12 text-center">
                <p className="text-base font-medium text-[#1C1E1C] mb-2">
                  {filterTag === '전체'
                    ? '아직 등록된 익명 고민이 없습니다'
                    : `#${filterTag} 태그의 고민이 아직 없습니다`}
                </p>
                <p className="text-sm text-[#5A625B] mb-6">
                  지금 첫 번째 이야기를 나누면, 비슷한 고민을 가진 청년들과 자연스럽게 연결될 수 있습니다.
                </p>
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(true)}
                  className="px-5 py-2.5 rounded-lg bg-[#1F5E52] text-white text-xs font-medium hover:bg-[#16463D] transition-colors cursor-pointer"
                >
                  첫 익명 고민 작성하기
                </button>
              </div>
            ) : (
              filteredPosts.map((post) => {
                const isSelected = selectedPostId === post.id;
                return (
                  <article
                    key={post.id}
                    className={`bg-white rounded-xl p-6 border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#1F5E52] ring-1 ring-[#1F5E52]'
                        : 'border-[#E4E1DA] hover:border-[#BFC4BE]'
                    }`}
                    onClick={() => setSelectedPostId(post.id)}
                  >
                    <div className="flex items-center justify-between gap-3 mb-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarBadge
                          avatarId={post.authorAvatarId}
                          tone={post.authorAvatarTone}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#1C1E1C] truncate">
                            {post.authorNickname}
                          </p>
                          <p className="text-[11px] text-[#5A625B] truncate">
                            {MOOD_LABELS[post.mood]} · {formatRelativeTime(post.createdAt)}
                          </p>
                        </div>
                      </div>

                      {post.openToChat && (
                        <span className="text-[11px] font-medium text-[#1F5E52] shrink-0">
                          1:1 대화 열림
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-semibold text-[#1C1E1C] mb-2 leading-snug">
                      {post.title}
                    </h3>
                    <p className="text-sm text-[#5A625B] leading-relaxed line-clamp-3 mb-4">
                      {post.content}
                    </p>

                    <div className="flex items-center justify-between gap-4 pt-3 border-t border-[#EFECE6] text-xs text-[#5A625B]">
                      <div className="truncate">
                        {post.tags.map((t) => `#${t}`).join(' · ')}
                      </div>
                      <div className="flex items-center gap-3 shrink-0 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Heart className="w-3.5 h-3.5" />
                          {post.empathyCount}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="w-3.5 h-3.5" />
                          {post.replyCount}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Detail Reading & Reply Pane */}
          {selectedPost && (
            <div className="lg:col-span-6 bg-white border border-[#E4E1DA] rounded-2xl p-6 md:p-7 sticky top-24">
              <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-[#EFECE6]">
                <div className="flex items-center gap-3">
                  <AvatarBadge
                    avatarId={selectedPost.authorAvatarId}
                    tone={selectedPost.authorAvatarTone}
                    size="md"
                  />
                  <div>
                    <p className="text-sm font-semibold text-[#1C1E1C]">
                      {selectedPost.authorNickname}
                    </p>
                    <p className="text-xs text-[#5A625B]">
                      {selectedPost.tags.map((t) => `#${t}`).join(' · ')} · {formatRelativeTime(selectedPost.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {identity.isAuthenticated && selectedPost.authorUid === identity.uid && (
                    <button
                      type="button"
                      onClick={() => handleDeletePost(selectedPost.id)}
                      aria-label="내 글 삭제"
                      className="p-2 rounded-lg text-[#5A625B] hover:text-[#9A3412] hover:bg-[#F8F7F4] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedPostId(null)}
                    aria-label="상세 보기 닫기"
                    className="p-2 rounded-lg text-[#5A625B] hover:text-[#1C1E1C] hover:bg-[#F8F7F4] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <h3 className="text-xl font-bold text-[#1C1E1C] mb-3 leading-snug">
                {selectedPost.title}
              </h3>
              <p className="text-sm text-[#2E322E] leading-relaxed whitespace-pre-wrap mb-6">
                {selectedPost.content}
              </p>

              {/* Empathy + 1:1 Match Chat Actions */}
              <div className="flex flex-wrap items-center gap-3 pb-6 mb-6 border-b border-[#EFECE6]">
                <button
                  type="button"
                  onClick={() => handleToggleEmpathy(selectedPost)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    hasEmpathized
                      ? 'bg-[#1F5E52] text-white'
                      : 'bg-[#F8F7F4] border border-[#E4E1DA] text-[#1C1E1C] hover:bg-[#EFECE6]'
                  }`}
                >
                  <Heart className="w-3.5 h-3.5" />
                  <span>공감해요</span>
                  <span className="tabular-nums font-mono">{selectedPost.empathyCount}</span>
                </button>

                {selectedPost.openToChat && selectedPost.authorUid !== identity.uid && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!identity.isAuthenticated) {
                        setActionNotice('1:1 실시간 대화를 시작하려면 익명 보호 세션을 연결해 주세요.');
                        return;
                      }
                      onStartChatFromPost(selectedPost, selectedPost.tags);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#E6F0ED] text-[#1F5E52] text-xs font-medium hover:bg-[#D7E8E3] transition-colors cursor-pointer"
                  >
                    <MessagesSquare className="w-3.5 h-3.5" />
                    <span>이 분과 실시간 1:1 익명 대화하기</span>
                  </button>
                )}
              </div>

              {/* Similar-Tag Post Recommendations */}
              {selectedPostRecommendations.length > 0 && (
                <div className="mb-6 bg-[#F8F7F4] rounded-xl p-4">
                  <p className="text-xs font-semibold text-[#1C1E1C] mb-2.5">
                    비슷한 태그의 다른 고민도 함께 읽어보세요
                  </p>
                  <div className="flex flex-col gap-2">
                    {selectedPostRecommendations.map(({ post, shared }) => (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => setSelectedPostId(post.id)}
                        className="w-full text-left bg-white border border-[#E4E1DA] rounded-lg px-3.5 py-2.5 hover:border-[#1F5E52] transition-colors cursor-pointer"
                      >
                        <p className="text-xs font-medium text-[#1C1E1C] truncate">{post.title}</p>
                        <p className="text-[11px] text-[#5A625B] mt-0.5">
                          공통 태그: {shared.join(' · ')}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Supportive Replies */}
              <div>
                <p className="text-xs font-semibold text-[#1C1E1C] mb-3 tabular-nums">
                  따뜻한 응원 ({replies.length})
                </p>
                {repliesLoading ? (
                  <p className="text-xs text-[#5A625B] py-3">응원 글을 불러오는 중...</p>
                ) : replies.length === 0 ? (
                  <p className="text-xs text-[#5A625B] py-3">
                    아직 첫 응원이 없어요. 짧은 한마디로 마음을 건네보세요.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3 max-h-60 overflow-y-auto pr-1 mb-4">
                    {replies.map((reply) => (
                      <div
                        key={reply.id}
                        className="bg-[#F8F7F4] rounded-xl p-3.5 flex items-start gap-2.5"
                      >
                        <AvatarBadge
                          avatarId={reply.authorAvatarId}
                          tone={reply.authorAvatarTone}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-xs mb-1">
                            <span className="font-semibold text-[#1C1E1C]">
                              {reply.authorNickname}
                            </span>
                            <span className="text-[11px] text-[#5A625B]">
                              {formatRelativeTime(reply.createdAt)}
                            </span>
                          </div>
                          <p className="text-xs text-[#2E322E] leading-relaxed whitespace-pre-wrap">
                            {reply.content}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleCreateReply} className="flex items-center gap-2 mt-3">
                  <input
                    type="text"
                    maxLength={600}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="익명으로 다정한 응원 한 줄 남기기"
                    aria-label="응원 댓글 입력"
                    className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#F8F7F4] border border-[#E4E1DA] text-xs text-[#1C1E1C] focus:outline-none focus:border-[#1F5E52]"
                  />
                  <button
                    type="submit"
                    disabled={isSendingReply || replyText.trim().length < 2}
                    className="px-4 py-2.5 rounded-lg bg-[#1F5E52] text-white text-xs font-medium hover:bg-[#16463D] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    남기기
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
