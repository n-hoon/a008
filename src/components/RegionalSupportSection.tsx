import { useMemo, useState } from 'react';
import { Phone, Search, ExternalLink, Copy, Check } from 'lucide-react';
import { SUPPORT_RESOURCES } from '../data/supportAndMissions';
import type { RegionName, SupportCategory } from '../types';

const REGIONS: RegionName[] = [
  '전체',
  '전국',
  '서울',
  '경기',
  '인천',
  '부산',
  '대구',
  '광주',
  '대전·충청',
];

const CATEGORIES: SupportCategory[] = [
  '전체',
  '긴급·심리상담',
  '고립·은둔 전담',
  '청년정책·생활',
];

export function RegionalSupportSection() {
  const [selectedRegion, setSelectedRegion] = useState<RegionName>('전체');
  const [selectedCategory, setSelectedCategory] = useState<SupportCategory>('전체');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SUPPORT_RESOURCES.filter((item) => {
      if (selectedRegion !== '전체' && item.region !== selectedRegion) return false;
      if (selectedCategory !== '전체' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.target.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q)
      );
    });
  }, [selectedRegion, selectedCategory, searchQuery]);

  const handleCopyPhone = async (id: string, phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      // clipboard fallback ignored
    }
  };

  return (
    <section id="support" className="py-20 border-t border-[#E4E1DA]">
      <div className="max-w-6xl mx-auto px-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-sm font-medium text-[#1F5E52] mb-2">
              03. 지역별 심리·복지 지원 정보
            </p>
            <h2 className="text-3xl md:text-4xl font-bold text-[#1C1E1C] leading-tight [text-wrap:balance]">
              혼자 해결하기 벅찬 날엔, 가까운 공공 지원과 이어질 수 있어요
            </h2>
          </div>
          <p className="text-sm text-[#5A625B] max-w-md leading-relaxed">
            고립·은둔 청년 전담 센터부터 24시간 무료 심리상담까지, 거주 지역과 현재 상황에 맞는 공식 지원 창구를 모아두었습니다.
          </p>
        </div>

        {/* Immediate 24h Crisis Banner */}
        <div className="bg-[#EFECE6] rounded-xl p-5 mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#1C1E1C]">
              지금 당장 누군가의 목소리가 필요하다면 24시간 익명 상담이 열려 있습니다
            </p>
            <p className="text-xs text-[#5A625B] mt-1">
              자살예방 상담전화 <span className="font-mono tabular-nums font-medium text-[#1C1E1C]">109</span> · 정신건강 상담전화 <span className="font-mono tabular-nums font-medium text-[#1C1E1C]">1577-0199</span> · 생명의 전화 <span className="font-mono tabular-nums font-medium text-[#1C1E1C]">1588-9191</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleCopyPhone('crisis-109', '109')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#1F5E52] text-white text-xs font-medium hover:bg-[#16463D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedId === 'crisis-109' ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>109 번호 복사됨</span>
              </>
            ) : (
              <>
                <Phone className="w-3.5 h-3.5" />
                <span>109 번호 복사하기</span>
              </>
            )}
          </button>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-col gap-4 mb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {REGIONS.map((region) => (
                <button
                  key={region}
                  type="button"
                  onClick={() => setSelectedRegion(region)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedRegion === region
                      ? 'bg-[#1F5E52] text-white'
                      : 'bg-white border border-[#E4E1DA] text-[#5A625B] hover:text-[#1C1E1C]'
                  }`}
                >
                  {region}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72 shrink-0">
              <Search className="w-4 h-4 text-[#5A625B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="기관명, 지역, 지원 내용 검색"
                aria-label="지원 기관 검색"
                className="w-full pl-10 pr-4 py-2 rounded-lg bg-white border border-[#E4E1DA] text-sm text-[#1C1E1C] placeholder:text-[#8A918B] focus:outline-none focus:border-[#1F5E52]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === category
                    ? 'bg-[#E3ECE8] text-[#1F5E52]'
                    : 'text-[#5A625B] hover:text-[#1C1E1C] hover:bg-[#EFECE6]'
                }`}
              >
                {category}
              </button>
            ))}
            <span className="text-xs text-[#5A625B] ml-auto tabular-nums">
              총 {filteredResources.length}개 기관 안내
            </span>
          </div>
        </div>

        {/* Resource Directory Grid */}
        {filteredResources.length === 0 ? (
          <div className="bg-white border border-[#E4E1DA] rounded-xl p-10 text-center">
            <p className="text-sm text-[#5A625B] mb-3">
              선택한 조건에 맞는 지원 정보를 찾지 못했습니다.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedRegion('전체');
                setSelectedCategory('전체');
                setSearchQuery('');
              }}
              className="px-4 py-2 rounded-lg border border-[#E4E1DA] text-xs font-medium text-[#1C1E1C] hover:bg-[#EFECE6] transition-colors cursor-pointer"
            >
              필터 초기화
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredResources.map((item) => (
              <article
                key={item.id}
                className="bg-white border border-[#E4E1DA] rounded-xl p-6 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#5A625B] mb-2">
                    <span className="font-medium text-[#1F5E52]">{item.region}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.category}</span>
                  </div>
                  <h3 className="text-lg font-semibold text-[#1C1E1C] mb-2 leading-snug">
                    {item.name}
                  </h3>
                  <p className="text-sm text-[#5A625B] leading-relaxed mb-3">
                    {item.summary}
                  </p>
                  <p className="text-xs text-[#5A625B]">
                    대상: {item.target}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#EFECE6] flex flex-col gap-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#5A625B]">{item.hours}</span>
                    <span className="font-mono tabular-nums font-medium text-[#1C1E1C]">
                      {item.phone}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyPhone(item.id, item.phone)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#E4E1DA] text-xs font-medium text-[#1C1E1C] hover:bg-[#F8F7F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#1F5E52]" />
                          <span>복사 완료</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>번호 복사</span>
                        </>
                      )}
                    </button>
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#EFECE6] text-xs font-medium text-[#1C1E1C] hover:bg-[#E4E1DA] transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>공식 안내</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
