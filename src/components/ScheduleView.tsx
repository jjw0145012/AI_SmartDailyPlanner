import { useState, useEffect, FormEvent } from 'react';
import { User } from 'firebase/auth';
import { collection, query, onSnapshot, doc, setDoc, addDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { format, startOfWeek, addDays, isSameDay, addWeeks, subWeeks } from 'date-fns';
import { ko } from 'date-fns/locale';
import { motion } from 'motion/react';
import { generateSchedule, ScheduleItem, FixedEvent, BehaviorPattern } from '../services/geminiService';
import { Sparkles, Clock, AlertCircle, ChevronLeft, ChevronRight, MessageSquare, Send } from 'lucide-react';
import { cn } from '../lib/utils';
import { isNationalHoliday, getHolidayName } from '../lib/holidayUtils';

export function ScheduleView({ user }: { user: User }) {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [events, setEvents] = useState<FixedEvent[]>([]);
  const [patterns, setPatterns] = useState<BehaviorPattern[]>([]);
  const [feedbacks, setFeedbacks] = useState<{content: string, isSpecialOnly?: boolean}[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [viewDate, setViewDate] = useState(new Date());
  const [quickFeedback, setQuickFeedback] = useState("");
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);

  const weekStart = startOfWeek(viewDate, { weekStartsOn: 0 });
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

  useEffect(() => {
    // Fetch events
    const qEvents = query(collection(db, 'users', user.uid, 'events'));
    const unsubEvents = onSnapshot(qEvents, (snapshot) => {
      setEvents(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as FixedEvent)));
    });

    // Fetch patterns
    const qPatterns = query(collection(db, 'users', user.uid, 'patterns'));
    const unsubPatterns = onSnapshot(qPatterns, (snapshot) => {
      setPatterns(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as BehaviorPattern)));
    });

    // Fetch feedbacks
    const qFeedbacks = query(collection(db, 'users', user.uid, 'feedbacks'));
    const unsubFeedbacks = onSnapshot(qFeedbacks, (snapshot) => {
      setFeedbacks(snapshot.docs.map(d => ({ 
        content: d.data().content, 
        isSpecialOnly: d.data().isSpecialOnly 
      })));
    });

    // Fetch profile
    const unsubProfile = onSnapshot(doc(db, 'users', user.uid), (snapshot) => {
      if (snapshot.exists()) {
        setUserProfile(snapshot.data());
      }
    });

    return () => {
      unsubEvents();
      unsubPatterns();
      unsubFeedbacks();
      unsubProfile();
    };
  }, [user.uid]);

  useEffect(() => {
    // Fetch cached schedule for the selected date
    const dateStrIdx = format(selectedDate, 'yyyy-MM-dd');
    const unsubSchedule = onSnapshot(doc(db, 'users', user.uid, 'schedules', dateStrIdx), (snapshot) => {
      if (snapshot.exists()) {
        setSchedule(snapshot.data().items as ScheduleItem[]);
      } else {
        setSchedule([]);
      }
      setError(null);
    });

    return () => unsubSchedule();
  }, [user.uid, selectedDate]);

  const handleGenerate = async (extraFeedbacksParam: any = []) => {
    if (isGenerating || !userProfile) return;
    const extraFeedbacks = Array.isArray(extraFeedbacksParam) ? extraFeedbacksParam : [];
    setIsGenerating(true);
    setError(null);
    
    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd');
      const tomorrow = addDays(selectedDate, 1);
      const tomorrowStr = format(tomorrow, 'yyyy-MM-dd');
      const dayOfWeek = selectedDate.getDay();
      const tomorrowDayOfWeek = tomorrow.getDay();
      
      const isHolidayToday = isNationalHoliday(selectedDate);
      const isSpecialDayToday = isHolidayToday || events.some(e => {
        if (e.isSpecialDay) {
          if (e.isRecurring) return e.recurringDays?.includes(dayOfWeek);
          return e.date === dateStr;
        }
        return false;
      });

      const dayEvents = events.filter(e => {
        if (e.isRecurring) {
          const isOnDay = e.recurringDays?.includes(dayOfWeek);
          if (!isOnDay) return false;
          
          if (e.excludeSpecial && isHolidayToday) return false;
          if (e.onlySpecial && !isHolidayToday) return false;
          
          return true;
        }
        return e.date === dateStr;
      });

      const isHolidayTomorrow = isNationalHoliday(tomorrow);
      const isSpecialDayTomorrow = isHolidayTomorrow || events.some(e => {
        if (e.isSpecialDay) {
          if (e.isRecurring) return e.recurringDays?.includes(tomorrowDayOfWeek);
          return e.date === tomorrowStr;
        }
        return false;
      });

      const tomorrowEvents = events.filter(e => {
        if (e.isRecurring) {
          const isOnDay = e.recurringDays?.includes(tomorrowDayOfWeek);
          if (!isOnDay) return false;

          if (e.excludeSpecial && isHolidayTomorrow) return false;
          if (e.onlySpecial && !isHolidayTomorrow) return false;

          return true;
        }
        return e.date === tomorrowStr;
      });

      const dayPatterns = [...patterns].sort((a, b) => a.order - b.order);

      const filteredFeedbacks = [...feedbacks.map(f => f.content), ...extraFeedbacks];
      
      const result = await generateSchedule(
        userProfile.desiredSleepDuration || 8,
        dayEvents,
        tomorrowEvents,
        dayPatterns,
        filteredFeedbacks,
        format(selectedDate, 'M월 d일')
      );
      
      // Cache the result in Firestore
      await setDoc(doc(db, 'users', user.uid, 'schedules', dateStr), {
        items: result,
        updatedAt: new Date().toISOString()
      });

      setSchedule(result);
    } catch (err: any) {
      console.error("Schedule generation error:", err);
      let message = "일정 생성 중 오류가 발생했습니다.";
      
      const errorMsg = err.message || "";
      
      if (errorMsg.includes("GEMINI_API_KEY")) {
        message = errorMsg; // Show the specific instruction about API key
      } else if (errorMsg.includes("RESOURCE_EXHAUSTED") || errorMsg.includes("429") || errorMsg.includes("quota")) {
        message = "AI 사용량이 임계치를 초과했습니다. 무료 티어의 경우 1분당 요청 횟수가 제한될 수 있습니다. 1~2분 후 '다시 시도'를 눌러주세요. 지속적으로 발생할 경우 설정 > 비밀번호 및 보안 섹션(또는 앱 설정)에서 유료 API 키를 등록하면 할당량을 늘릴 수 있습니다.";
      } else {
        message = `오류: ${errorMsg || "알 수 없는 문제가 발생했습니다."}`;
      }
      
      setError(message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddQuickFeedback = async (e: FormEvent) => {
    e.preventDefault();
    if (!quickFeedback || isSubmittingFeedback) return;
    setIsSubmittingFeedback(true);
    try {
      const dateText = format(selectedDate, 'M월 d일');
      const feedbackWithContext = `[${dateText} 일정 관련] ${quickFeedback}`;
      
      await addDoc(collection(db, 'users', user.uid, 'feedbacks'), {
        content: feedbackWithContext,
        userId: user.uid,
        createdAt: new Date().toISOString()
      });
      setQuickFeedback("");
      // Automatically regenerate to apply the new feedback
      handleGenerate([feedbackWithContext]);
    } catch (err) {
      console.error("Feedback error:", err);
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const dateStr = format(selectedDate, 'yyyy-MM-dd');
  const dayOfWeek = selectedDate.getDay();
  const nationalHolidayName = getHolidayName(selectedDate);
  const specialEvent = events.find(e => 
    e.isSpecialDay && (e.isRecurring ? e.recurringDays?.includes(dayOfWeek) : e.date === dateStr)
  );
  
  const displayTitle = nationalHolidayName 
    ? (specialEvent?.title ? `${nationalHolidayName} ${specialEvent.title}` : nationalHolidayName)
    : (specialEvent?.title || events.find(e => 
        (e.isRecurring ? e.recurringDays?.includes(dayOfWeek) : e.date === dateStr)
      )?.title);

  const importantEvents = [
    ...events.filter(e => {
      if (e.isRecurring) return e.isSpecialDay;
      if (!e.date) return false;
      const d = new Date(e.date);
      if (isNaN(d.getTime())) return false;
      return d.getTime() >= weekStart.getTime() && d.getTime() <= addDays(weekStart, 6).getTime();
    }).map(e => ({
      title: e.title,
      dateText: e.isRecurring ? '매주' : (e.date ? format(new Date(e.date), 'd일') : ''),
      isSpecial: e.isSpecialDay
    })),
    ...weekDays.map(day => {
      const holidayName = getHolidayName(day);
      if (holidayName) {
        return {
          title: holidayName,
          dateText: format(day, 'd일'),
          isSpecial: true
        };
      }
      return null;
    }).filter((h): h is { title: string; dateText: string; isSpecial: boolean } => h !== null)
  ].sort((a, b) => {
    const aDay = parseInt(a.dateText) || 0;
    const bDay = parseInt(b.dateText) || 0;
    return aDay - bDay;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Week Navigation */}
      <div className="flex items-center justify-between px-2">
        <button 
          onClick={() => setViewDate(subWeeks(viewDate, 1))}
          className="p-2 hover:bg-gray-100 rounded-full text-gray-400 transition-colors"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-sm font-bold text-gray-500">
          {format(weekStart, 'yyyy년 MM월')}
        </span>
        <button 
          onClick={() => setViewDate(addWeeks(viewDate, 1))}
          className="p-2 hover:bg-gray-100 rounded-full text-gray-400 transition-colors"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Date Selector */}
      <div className="flex justify-between items-center py-2">
        {weekDays.map((day) => {
          const isSelected = isSameDay(day, selectedDate);
          const dStr = format(day, 'yyyy-MM-dd');
          const dIdx = day.getDay();
          const isHolidayToday = isNationalHoliday(day);
          const isSpecial = isHolidayToday || events.some(e => 
            e.isSpecialDay && (e.isRecurring ? e.recurringDays?.includes(dIdx) : e.date === dStr)
          );
          
          return (
            <button
              key={day.toISOString()}
              onClick={() => setSelectedDate(day)}
              className={cn(
                "flex flex-col items-center justify-center w-10 h-10 rounded-full transition-all",
                isSelected 
                  ? (isSpecial ? "bg-red-500 text-white shadow-lg scale-110" : "bg-green-600 text-white shadow-lg scale-110")
                  : (isHolidayToday ? "text-red-400 font-bold hover:bg-red-50" : "text-gray-400 hover:bg-gray-100")
              )}
            >
              <span className="text-[10px] uppercase font-bold">{format(day, 'E', { locale: ko })}</span>
              <span className="text-sm font-bold">{format(day, 'd')}</span>
            </button>
          );
        })}
      </div>

      {/* Date Headline */}
      <div className="text-center py-4">
        <h2 className="text-2xl font-bold text-green-700">
          오늘은 {displayTitle ? `${displayTitle}` : (schedule.length > 0 ? "일상이 계획된 날" : "평범한 날")}
        </h2>
      </div>

      {/* Schedule Card */}
      <div className="space-y-4">
        <div className="bg-white border-2 border-gray-100 rounded-[32px] p-6 shadow-sm min-h-[300px] relative">
          {isGenerating && (
            <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] rounded-[32px] flex items-center justify-center z-10">
              <div className="flex flex-col items-center gap-2">
                <Sparkles className="w-8 h-8 text-green-500 animate-pulse" />
                <p className="text-sm font-bold text-gray-500">AI가 일정을 최적화 중...</p>
              </div>
            </div>
          )}

          {error && (
            <div className="bg-red-50 border border-red-100 rounded-2xl p-4 mb-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-red-700">오류 발생</p>
                <p className="text-[10px] text-red-600 mt-1">{error}</p>
                <button 
                  onClick={handleGenerate}
                  className="mt-2 text-[10px] font-bold text-red-700 underline"
                >
                  다시 시도
                </button>
              </div>
            </div>
          )}

          <div className="space-y-4">
            {schedule.length > 0 ? (
              <>
                {schedule.map((item, i) => (
                  <div key={i} className="flex gap-4 items-start group">
                    <div className="flex flex-col items-center pt-1">
                      <span className="text-sm font-bold text-gray-900 tabular-nums">{item.time}</span>
                      <div className="w-[2px] h-full bg-gray-100 my-1 group-last:hidden"></div>
                    </div>
                    <div className="flex-1 pb-4">
                      <p className="text-sm font-medium text-gray-700">{item.action}</p>
                      {item.note && (
                        <p className="text-xs text-green-600 font-medium mt-1">({item.note})</p>
                      )}
                    </div>
                  </div>
                ))}
                <div className="pt-4 mt-6 border-t border-gray-50 flex justify-center">
                  <button 
                    onClick={handleGenerate}
                    disabled={isGenerating}
                    className="text-[10px] font-bold text-gray-400 hover:text-green-500 transition flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" /> 다시 생성하기 (AI 최적화)
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 text-gray-400">
                <Sparkles className="w-12 h-12 mb-4 text-green-500 opacity-20" />
                <p className="text-sm mb-6 text-center">오늘의 일정을 AI로<br/>최적화해보세요.</p>
                <button 
                  onClick={handleGenerate}
                  disabled={isGenerating}
                  className="bg-green-600 text-white px-6 py-3 rounded-2xl font-bold flex items-center gap-2 hover:bg-green-700 transition shadow-lg shadow-green-100"
                >
                  <Sparkles className="w-4 h-4" /> AI 일과 생성하기
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Quick Feedback Form */}
        <form onSubmit={handleAddQuickFeedback} className="bg-white border-2 border-gray-100 rounded-3xl p-4 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 bg-green-50 rounded-xl flex items-center justify-center text-green-600 flex-shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <input 
            type="text" 
            placeholder="이 일정에 급하게 피드백 해줘 (예: 학원 10분 늦음)"
            value={quickFeedback}
            onChange={(e) => setQuickFeedback(e.target.value)}
            className="flex-1 bg-gray-50 border-none rounded-xl px-4 py-2.5 text-xs focus:ring-2 ring-green-100"
          />
          <button 
            type="submit"
            disabled={!quickFeedback || isSubmittingFeedback}
            className="w-10 h-10 bg-green-600 text-white rounded-xl flex items-center justify-center disabled:opacity-30 transition-all hover:bg-green-700"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Summary Boxes */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white border-2 border-gray-100 rounded-[28px] p-4">
          <h3 className="text-xs font-bold text-gray-400 mb-3">시간 부여 현황</h3>
          <ul className="space-y-1">
            {schedule.filter(s => s.note).map((s, i) => (
              <li key={i} className="text-[11px] text-gray-600 font-medium">-{s.note}</li>
            ))}
          </ul>
        </div>
        <div className="bg-white border-2 border-gray-100 rounded-[28px] p-4">
          <h3 className="text-xs font-bold text-gray-400 mb-3">이번 주 중요 일정</h3>
          <ul className="space-y-1">
            {importantEvents.length > 0 ? (
              importantEvents.map((e, i) => (
                <li key={i} className={cn("text-[11px] font-bold", e.isSpecial ? "text-red-500" : "text-gray-600")}>
                  {e.dateText}: {e.title}
                </li>
              ))
            ) : (
              <li className="text-[11px] text-gray-400">일정이 없습니다.</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
