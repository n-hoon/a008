import { useMemo, useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import { DAILY_MISSIONS } from '../data/supportAndMissions';
import type { MissionCategory } from '../types';

interface DailyMissionsSectionProps {
  completedMissions: string[];
  onToggleMission: (missionId: string) => Promise<void>;
}

const MISSION_CATEGORIES: ('전체' | MissionCategory)[] = [
  '전체',
  '방 안에서의 첫 걸음',
  '감각 깨우기',
  '바깥 공기 만나기',
];

export function DailyMissionsSection({
  completedMissions,
  onToggleMission,
}: DailyMissionsSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<'전체' | MissionCategory>('전체');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  const visibleMissions = useMemo(() => {
    if (selectedCategory === '전체') return DAILY_MISSIONS;
    return DAILY_MISSIONS.filter((m) => m.category === selectedCategory);
  }, [selectedCategory]);

  const completedCount = completedMissions.filter((id) =>
    DAILY_MISSIONS.some((m) => m.id === id)
  ).length;

  const handlePickGentleMission = () => {
    const remaining = DAILY_MISSIONS.filter((m) => !completedMissions.includes(m.id));
    const pool = remaining.length > 0 ? remaining : DAILY_MISSIONS;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setSelectedCategory('전체');
    setHighlightedId(picked.id);
  };

  return (
    <section id="missions" className="py-20 border-t border-[#E4E1DA]">
      <div className="max-w-6xl mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch mb-10">
          <div className="lg:col-span-7 flex flex-col justify-between gap-6">
            <div>
              <p className="text-sm font-medium text-[#1F5E52] mb-2">
                04. 작은 일상 미션
              </p>
              <h2 className="text-3xl md:text-4xl font-bold text-[#1C1E1C] leading-tight mb-4 [text-wrap:balance]">
                거창한 목표 대신, 오늘 해낼 수 있는 가장 작은 움직임 하나만
              </h2>
              <p className="text-sm md:text-base text-[#5A625B] leading-relaxed max-w-2xl">
                긴 은둔의 시간 뒤에는 창문을 여는 일조차 큰 에너지가 듭니다. 부담 없는 1분~5분짜리 작은 루틴을 하나씩 체크하며 오늘의 리듬을 천천히 되찾아 보세요.
              </p>
            </div>

            <div className="bg-white border border-[#E4E1DA] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#5A625B] mb-1">오늘 완료한 작은 걸음</p>
                <p className="text-2xl font-bold text-[#1C1E1C] font-mono tabular-nums">
                  {completedCount} <span className="text-base font-normal text-[#5A625B]">/ {DAILY_MISSIONS.length}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={handlePickGentleMission}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#1F5E52] text-white text-xs font-medium hover:bg-[#16463D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>오늘의 미션 하나 골라주기</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="h-64 lg:h-full min-h-[240px] rounded-xl overflow-hidden bg-[#EFECE6] border border-[#E4E1DA]">
              {!imageFailed ? (
                <img
                  src="/src/assets/images/mission_morning_walk_1795763414539.jpg"
                  alt="햇살이 스며드는 조용한 산책길"
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#EFECE6] to-[#E3ECE8]">
                  <p className="text-sm font-medium text-[#1F5E52]">오늘의 작은 걸음</p>
                  <p className="text-xs text-[#5A625B] mt-1">천천히, 나만의 속도로</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6">
          {MISSION_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setSelectedCategory(category)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === category
                  ? 'bg-[#1F5E52] text-white'
                  : 'bg-white border border-[#E4E1DA] text-[#5A625B] hover:text-[#1C1E1C]'
              }`}
            >
              {category}
            </button>
          ))}
        </div>

        {/* Mission Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleMissions.map((mission) => {
            const done = completedMissions.includes(mission.id);
            const isHighlighted = highlightedId === mission.id;
            return (
              <div
                key={mission.id}
                className={`rounded-xl p-5 border transition-colors flex flex-col justify-between gap-4 ${
                  done
                    ? 'bg-[#E6F0ED] border-[#BBD4CC]'
                    : isHighlighted
                    ? 'bg-white border-[#1F5E52] ring-1 ring-[#1F5E52]'
                    : 'bg-white border-[#E4E1DA]'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#5A625B] mb-2">
                    <span>{mission.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{mission.duration}</span>
                    <span aria-hidden="true">·</span>
                    <span>{mission.difficulty}</span>
                  </div>
                  <h3 className="text-base font-semibold text-[#1C1E1C] mb-2 leading-snug">
                    {mission.title}
                  </h3>
                  <p className="text-xs text-[#5A625B] leading-relaxed">
                    {mission.guide}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleMission(mission.id)}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    done
                      ? 'bg-[#1F5E52] text-white hover:bg-[#16463D]'
                      : 'bg-[#F8F7F4] border border-[#E4E1DA] text-[#1C1E1C] hover:bg-[#EFECE6]'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{done ? '오늘 완료했어요' : '완료 표시하기'}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
