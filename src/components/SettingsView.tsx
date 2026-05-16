import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { collection, addDoc, deleteDoc, doc, onSnapshot, query, setDoc, getDoc, writeBatch, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Plus, Trash2, CalendarPlus, Activity, MessageSquare, GripVertical } from 'lucide-react';
import { FixedEvent, BehaviorPattern, generateSchedule } from '../services/geminiService';
import { format } from 'date-fns';
import { Reorder } from 'motion/react';

export function SettingsView({ user }: { user: User }) {
  const [events, setEvents] = useState<FixedEvent[]>([]);
  const [patterns, setPatterns] = useState<BehaviorPattern[]>([]);
  const [feedbacks, setFeedbacks] = useState<{id: string, content: string}[]>([]);
  const [desiredSleepDuration, setDesiredSleepDuration] = useState(8);

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const selectedEvent = events.find(e => e.id === selectedEventId);

  // Form states
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [eventStart, setEventStart] = useState("08:00");
  const [eventEnd, setEventEnd] = useState("17:00");
  const [isRecurring, setIsRecurring] = useState(false);
  const [isSpecialDay, setIsSpecialDay] = useState(false);
  const [excludeSpecial, setExcludeSpecial] = useState(false);
  const [onlySpecial, setOnlySpecial] = useState(false);
  const [recurringDays, setRecurringDays] = useState<number[]>([1, 2, 3, 4, 5]); // Default Mon-Fri

  const [patternTitle, setPatternTitle] = useState("");
  const [patternDuration, setPatternDuration] = useState(10);

  const [feedbackInput, setFeedbackInput] = useState("");

  useEffect(() => {
    const unsubEvents = onSnapshot(query(collection(db, 'users', user.uid, 'events')), (s) => {
      setEvents(s.docs.map(d => ({ id: d.id, ...d.data() } as FixedEvent)));
    });
    const unsubPatterns = onSnapshot(query(collection(db, 'users', user.uid, 'patterns'), orderBy('order', 'asc')), (s) => {
      setPatterns(s.docs.map(d => ({ id: d.id, ...d.data() } as BehaviorPattern)));
    });
    const unsubFeedbacks = onSnapshot(query(collection(db, 'users', user.uid, 'feedbacks')), (s) => {
      setFeedbacks(s.docs.map(d => ({ 
        id: d.id, 
        content: d.data().content
      })));
    });

    const fetchProfile = async () => {
      const d = await getDoc(doc(db, 'users', user.uid));
      if (d.exists()) {
        const data = d.data();
        setDesiredSleepDuration(data.desiredSleepDuration || 8);
      }
    };
    fetchProfile();

    return () => { unsubEvents(); unsubPatterns(); unsubFeedbacks(); };
  }, [user.uid]);

  const addEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle) return;
    await addDoc(collection(db, 'users', user.uid, 'events'), {
      title: eventTitle,
      date: isRecurring ? "" : eventDate,
      startTime: eventStart,
      endTime: eventEnd,
      isRecurring,
      recurringDays: isRecurring ? recurringDays : [],
      isSpecialDay,
      excludeSpecial: isRecurring ? excludeSpecial : false,
      onlySpecial: isRecurring ? onlySpecial : false,
      userId: user.uid
    });
    setEventTitle("");
  };

  const [subTaskInput, setSubTaskInput] = useState("");
  const addSubTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !subTaskInput) return;
    const newSubTasks = [...(selectedEvent?.subTasks || []), { title: subTaskInput, completed: false }];
    await setDoc(doc(db, 'users', user.uid, 'events', selectedEventId), {
      subTasks: newSubTasks
    }, { merge: true });
    setSubTaskInput("");
  };

  const removeSubTask = async (index: number) => {
    if (!selectedEventId || !selectedEvent?.subTasks) return;
    const newSubTasks = selectedEvent.subTasks.filter((_, i) => i !== index);
    await setDoc(doc(db, 'users', user.uid, 'events', selectedEventId), {
      subTasks: newSubTasks
    }, { merge: true });
  };

  const addPattern = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patternTitle) return;
    await addDoc(collection(db, 'users', user.uid, 'patterns'), {
      action: patternTitle,
      duration: patternDuration,
      order: patterns.length,
      userId: user.uid
    });
    setPatternTitle("");
  };

  const addFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackInput) return;
    await addDoc(collection(db, 'users', user.uid, 'feedbacks'), {
      content: feedbackInput,
      userId: user.uid
    });
    setFeedbackInput("");
  };

  const handleReorder = async (newOrder: BehaviorPattern[]) => {
    setPatterns(newOrder);
    const batch = writeBatch(db);
    newOrder.forEach((item, index) => {
      const docRef = doc(db, 'users', user.uid, 'patterns', item.id);
      batch.update(docRef, { order: index });
    });
    await batch.commit();
  };

  // Save all settings at once
  const [isApplying, setIsApplying] = useState(false);

  const applySettings = async () => {
    setIsApplying(true);
    try {
      await setDoc(doc(db, 'users', user.uid), { 
        desiredSleepDuration, 
        email: user.email, 
        userId: user.uid,
        lastApplied: new Date().toISOString()
      }, { merge: true });
      
      alert("설정이 성공적으로 적용되었습니다.");
    } catch (error) {
      console.error("Apply settings error:", error);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="space-y-8 py-4 animate-in fade-in slide-in-from-right duration-500 pb-20">
      <h2 className="text-2xl font-bold text-center text-gray-900">설정</h2>

      {/* Sleep Duration */}
      <div className="bg-white p-6 rounded-3xl border-2 border-gray-50 shadow-sm">
        <label className="text-sm font-bold text-gray-400 mb-2 block">희망 수면 시간 (추천: 7~8시간)</label>
        <p className="text-[10px] text-gray-400 mb-3">* AI가 내일 첫 일정에 맞춰 오늘 밤 최적의 취침 시간을 제안합니다.</p>
        <div className="flex items-center gap-4">
          <input 
            type="range" 
            min="4"
            max="12"
            step="0.5"
            value={desiredSleepDuration || 8}
            onChange={(e) => setDesiredSleepDuration(parseFloat(e.target.value) || 8)}
            className="flex-1 accent-green-600"
          />
          <span className="text-2xl font-bold text-green-700 w-16 text-center">{desiredSleepDuration}h</span>
        </div>
      </div>

      {/* Events section */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <CalendarPlus className="w-5 h-5 text-green-600" />
          <h3 className="font-bold text-gray-900">일정 입력</h3>
        </div>
        <form onSubmit={addEvent} className="bg-white p-6 rounded-3xl border-2 border-gray-50 shadow-sm space-y-3">
          <input 
            placeholder="일정 제목 (예: 학교 일과)"
            value={eventTitle}
            onChange={(e) => setEventTitle(e.target.value)}
            className="w-full bg-gray-50 border-none rounded-xl px-4 py-3 text-sm focus:ring-2 ring-green-100"
          />
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-4 bg-gray-50 rounded-xl px-4 py-2">
              <div className="flex items-center gap-1.5">
                <input 
                  type="checkbox" 
                  id="recurring" 
                  checked={isRecurring}
                  onChange={(e) => setIsRecurring(e.target.checked)}
                  className="w-4 h-4 accent-green-600"
                />
                <label htmlFor="recurring" className="text-[10px] font-bold text-gray-500">일상 일정</label>
              </div>
              <div className="flex items-center gap-1.5 border-l border-gray-200 pl-4">
                <input 
                  type="checkbox" 
                  id="special" 
                  checked={isSpecialDay}
                  onChange={(e) => setIsSpecialDay(e.target.checked)}
                  className="w-4 h-4 accent-orange-500"
                />
                <label htmlFor="special" className="text-[10px] font-bold text-gray-500">특별한 일정</label>
              </div>
            </div>
            <p className="text-[9px] text-orange-400 px-1 font-medium leading-relaxed">
              * 개인의 행사(졸업식, 체험학습 등)를 기록하세요. 일상 일정과 겹칠 경우 중복 적용됩니다. 국가 공휴일은 자동으로 인식됩니다.
            </p>
            {!isRecurring ? (
              <input 
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full bg-gray-50 border-none rounded-xl px-4 py-3 text-sm focus:ring-2 ring-green-100"
              />
            ) : (
              <>
                <div className="flex justify-between bg-gray-50 rounded-xl px-2 py-3">
                  {['일', '월', '화', '수', '목', '금', '토'].map((day, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (recurringDays.includes(idx)) {
                          setRecurringDays(recurringDays.filter(d => d !== idx));
                        } else {
                          setRecurringDays([...recurringDays, idx].sort());
                        }
                      }}
                      className={`w-8 h-8 rounded-full text-[10px] font-bold transition-all ${
                        recurringDays.includes(idx) 
                          ? 'bg-green-600 text-white' 
                          : 'bg-white text-gray-400 border border-gray-100'
                      }`}
                    >
                      {day}
                    </button>
                  ))}
                </div>
                <div className="flex gap-4 px-2 mt-1">
                  <div className="flex items-center gap-1.5">
                    <input 
                      type="checkbox" 
                      id="excludeSpecial" 
                      checked={excludeSpecial}
                      onChange={(e) => {
                        setExcludeSpecial(e.target.checked);
                        if (e.target.checked) setOnlySpecial(false);
                      }}
                      className="w-3.5 h-3.5 accent-red-500"
                    />
                    <label htmlFor="excludeSpecial" className="text-[9px] font-bold text-gray-400">공휴일 제외</label>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input 
                      type="checkbox" 
                      id="onlySpecial" 
                      checked={onlySpecial}
                      onChange={(e) => {
                        setOnlySpecial(e.target.checked);
                        if (e.target.checked) setExcludeSpecial(false);
                      }}
                      className="w-3.5 h-3.5 accent-blue-500"
                    />
                    <label htmlFor="onlySpecial" className="text-[9px] font-bold text-gray-400">공휴일만 적용</label>
                  </div>
                </div>
              </>
            )}
            <div className="flex items-center gap-2">
              <input type="time" value={eventStart} onChange={e => setEventStart(e.target.value)} className="bg-gray-50 border-none rounded-xl px-3 py-3 text-xs flex-1" />
              <span className="text-gray-300">~</span>
              <input type="time" value={eventEnd} onChange={e => setEventEnd(e.target.value)} className="bg-gray-50 border-none rounded-xl px-3 py-3 text-xs flex-1" />
            </div>
          </div>
          <button type="submit" className="w-full bg-green-600 text-white rounded-xl py-3 font-bold hover:bg-green-700 transition flex items-center justify-center gap-2">
            <Plus className="w-4 h-4" /> 일정 추가
          </button>
        </form>

        <div className="bg-white rounded-3xl border-2 border-gray-50 shadow-sm p-4 divide-y divide-gray-50">
          <p className="text-[10px] font-bold text-gray-400 mb-2 px-2">추가된 일정 (선택 시 행동 및 요청사항 설정)</p>
          {events.length === 0 && <p className="text-xs text-gray-300 py-4 text-center">추가된 일정이 없습니다.</p>}
          {events.map((e) => (
            <div 
              key={e.id} 
              className={`flex justify-between items-center py-3 px-2 cursor-pointer transition-colors rounded-xl ${selectedEventId === e.id ? 'bg-green-50' : ''}`}
              onClick={() => setSelectedEventId(e.id === selectedEventId ? null : e.id)}
            >
              <div className="flex-1 min-w-0 pr-2">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-gray-700 truncate">{e.title}</p>
                  {e.isRecurring && (
                    <span className="bg-green-100 text-green-600 text-[8px] font-bold px-1.5 py-0.5 rounded-full flex items-center gap-1">
                      일상
                      {e.excludeSpecial && <span className="text-red-400">(공휴일 제외)</span>}
                      {e.onlySpecial && <span className="text-blue-400">(공휴일 전용)</span>}
                    </span>
                  )}
                  {e.isSpecialDay && <span className="bg-orange-100 text-orange-600 text-[8px] font-bold px-1.5 py-0.5 rounded-full">특별 일정</span>}
                  {e.subTasks && e.subTasks.length > 0 && <span className="bg-blue-100 text-blue-600 text-[8px] font-bold px-1.5 py-0.5 rounded-full">행동 {e.subTasks.length}</span>}
                </div>
                <p className="text-[10px] text-gray-400">
                  {e.isRecurring 
                    ? `매주 ${e.recurringDays?.map(d => ['일', '월', '화', '수', '목', '금', '토'][d]).join(', ')}` 
                    : e.date} | {e.startTime}~{e.endTime}
                </p>
              </div>
              <button 
                onClick={(e_btn) => {
                  e_btn.stopPropagation();
                  deleteDoc(doc(db, 'users', user.uid, 'events', e.id));
                  if (selectedEventId === e.id) setSelectedEventId(null);
                }}
                className="text-gray-300 hover:text-red-400 transition flex-shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        {/* Event Actions & Requests */}
        {selectedEvent && (
          <div className="bg-white p-6 rounded-3xl border-2 border-green-100 shadow-md animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-sm font-bold text-green-700">[{selectedEvent.title}] 행동 및 요청사항</h4>
              <button onClick={() => setSelectedEventId(null)} className="text-[10px] font-bold text-gray-400 uppercase">닫기</button>
            </div>
            <p className="text-[10px] text-gray-400 mb-3 px-1">* 이 일정 전후로 수행할 구체적인 행동(아침 식사, 교복 환복 등)이나 주의사항을 적어주세요.</p>
            <form onSubmit={addSubTask} className="flex gap-2 mb-4">
              <input 
                placeholder="예: 아침 식사, 양치 세수, 교복 환복, 버스 타고 등교 등"
                value={subTaskInput}
                onChange={(e) => setSubTaskInput(e.target.value)}
                className="flex-1 bg-gray-50 border-none rounded-xl px-4 py-2 text-xs focus:ring-2 ring-green-100"
              />
              <button type="submit" className="bg-green-600 text-white w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0">
                <Plus className="w-4 h-4" />
              </button>
            </form>
            <div className="space-y-2">
              {(!selectedEvent.subTasks || selectedEvent.subTasks.length === 0) && (
                <p className="text-[10px] text-gray-300 text-center py-2 italic whitespace-pre-wrap">
                  이 일정에 대한 요청사항이 없습니다.
                </p>
              )}
              {selectedEvent.subTasks?.map((task, idx) => (
                <div key={idx} className="flex items-center justify-between bg-gray-50/50 p-2 rounded-lg">
                  <p className="text-xs text-gray-600 font-medium">· {task.title}</p>
                  <button onClick={() => removeSubTask(idx)} className="text-gray-300 hover:text-red-400 p-1">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

      </section>

      {/* Behavior patterns */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <Activity className="w-5 h-5 text-green-600" />
          <h3 className="font-bold text-gray-900">행동 특성 및 순서</h3>
        </div>
        <form onSubmit={addPattern} className="bg-white p-6 rounded-3xl border-2 border-gray-50 shadow-sm space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <input 
              placeholder="행동 (예: 세수)"
              value={patternTitle}
              onChange={(e) => setPatternTitle(e.target.value)}
              className="bg-gray-50 border-none rounded-xl px-4 py-3 text-sm focus:ring-2 ring-green-100"
            />
             <div className="relative">
              <input 
                type="number"
                placeholder="시간"
                value={patternDuration || 0}
                onChange={(e) => setPatternDuration(parseInt(e.target.value) || 0)}
                className="w-full bg-gray-50 border-none rounded-xl px-4 py-3 text-sm pr-10 focus:ring-2 ring-green-100"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400 font-bold">분</span>
            </div>
          </div>
          <button type="submit" className="w-full bg-blue-500 text-white rounded-xl py-3 font-bold hover:bg-blue-600 transition flex items-center justify-center gap-2">
            <Plus className="w-4 h-4" /> 패턴 추가
          </button>
        </form>

        <div className="bg-white rounded-3xl border-2 border-gray-50 shadow-sm p-4">
          <div className="grid grid-cols-[24px_30px_1fr_60px_30px] text-[10px] font-bold text-gray-400 mb-2 px-2 items-center">
            <span></span>
            <span className="text-center">순서</span>
            <span>행동 리스트</span>
            <span className="text-center">소요 시간</span>
            <span></span>
          </div>
          <Reorder.Group axis="y" values={patterns} onReorder={handleReorder} className="divide-y divide-gray-50">
            {patterns.length === 0 && <p className="text-xs text-gray-300 py-4 text-center">분석된 패턴이 없습니다.</p>}
            {patterns.map((p, index) => (
              <Reorder.Item 
                key={p.id} 
                value={p} 
                className="grid grid-cols-[24px_30px_1fr_60px_30px] items-center py-3 px-2 bg-white active:scale-95 transition-transform cursor-grab active:cursor-grabbing"
              >
                <GripVertical className="w-4 h-4 text-gray-300" />
                <span className="text-[11px] font-bold text-center text-green-600">{index + 1}</span>
                <div className="flex flex-col min-w-0">
                  <span className="text-sm font-bold text-gray-700 truncate">{p.action}</span>
                </div>
                <span className="text-xs font-medium text-gray-500 text-center">{p.duration}분</span>
                <button 
                  onClick={() => deleteDoc(doc(db, 'users', user.uid, 'patterns', p.id))}
                  className="text-gray-200 hover:text-red-400 transition ml-auto"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </Reorder.Item>
            ))}
          </Reorder.Group>
          {patterns.length > 1 && (
            <p className="text-[9px] text-gray-300 text-center mt-2 font-medium italic">
              * 드래그하여 아침 루틴 순서를 변경할 수 있습니다.
            </p>
          )}
        </div>
      </section>

      {/* Feedback & requests section */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 mb-2">
          <MessageSquare className="w-5 h-5 text-green-600" />
          <h3 className="font-bold text-gray-900">시간표 작성 피드백 및 요청사항</h3>
        </div>
        <form onSubmit={addFeedback} className="bg-white p-6 rounded-3xl border-2 border-gray-50 shadow-sm space-y-3">
          <div className="flex flex-col gap-3">
            <textarea 
              placeholder="예: 등교 전 10분 여유를 줘. (일상 일정에도 적용)"
              value={feedbackInput}
              onChange={(e) => setFeedbackInput(e.target.value)}
              className="w-full bg-gray-50 border-none rounded-xl px-4 py-3 text-sm focus:ring-2 ring-green-100 min-h-[80px] resize-none"
            />
            <button type="submit" className="w-full bg-green-600 text-white rounded-xl py-3 font-bold hover:bg-green-700 transition flex items-center justify-center gap-2">
               <Plus className="w-4 h-4" /> 피드백 추가
            </button>
          </div>
          <p className="text-[9px] text-gray-400 px-1">* 피드백 내용에 "특별한 일정", "일상 일정" 등을 언급하면 AI가 알아서 구분하여 반영합니다.</p>
        </form>

        <div className="bg-white rounded-3xl border-2 border-gray-50 shadow-sm p-4 divide-y divide-gray-50">
          <p className="text-[10px] font-bold text-gray-400 mb-2 px-2">요청사항 리스트</p>
          {feedbacks.length === 0 && <p className="text-xs text-gray-300 py-4 text-center">추가된 요청사항이 없습니다.</p>}
          {feedbacks.map((f) => (
            <div key={f.id} className="flex justify-between items-center py-3 px-2">
              <div className="flex-1 min-w-0 pr-2">
                <p className="text-xs font-medium text-gray-600 break-words">{f.content}</p>
              </div>
              <button 
                onClick={() => deleteDoc(doc(db, 'users', user.uid, 'feedbacks', f.id))}
                className="text-gray-300 hover:text-red-400 transition flex-shrink-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Apply Button */}
      <div className="px-2">
        <button
          onClick={applySettings}
          disabled={isApplying}
          className="w-full bg-gray-900 text-white rounded-2xl py-4 font-bold shadow-xl hover:bg-black transition-all flex items-center justify-center gap-3 disabled:opacity-50"
        >
          {isApplying ? (
             <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <Activity className="w-5 h-5" />
          )}
          설정 적용하기
        </button>
      </div>
    </div>
  );
}
