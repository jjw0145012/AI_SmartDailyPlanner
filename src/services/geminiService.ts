import { GoogleGenAI, Type } from "@google/genai";

let genAI: GoogleGenAI | null = null;

function getGenAI() {
  if (!genAI) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === "") {
      throw new Error("GEMINI_API_KEY가 설정되지 않았습니다. Vercel 프로젝트 설정(Environment Variables)에서 이 변수를 추가하고 다시 배포(Redeploy)해 주세요.");
    }
    genAI = new GoogleGenAI({ apiKey });
  }
  return genAI;
}

export interface FixedEvent {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  date?: string;
  isRecurring?: boolean;
  recurringDays?: number[];
  isSpecialDay?: boolean;
  excludeSpecial?: boolean;
  onlySpecial?: boolean;
  subTasks?: { title: string; completed: boolean }[];
}

export interface Feedback {
  id: string;
  content: string;
  userId: string;
  targetDate?: string;
}

export interface BehaviorPattern {
  id: string;
  action: string;
  duration: number;
  order: number;
}

export interface ScheduleItem {
  time: string;
  action: string;
  note?: string;
}

export async function generateSchedule(
  targetSleepDuration: number,
  todayEvents: FixedEvent[],
  tomorrowEvents: FixedEvent[],
  patterns: BehaviorPattern[],
  feedbacks: string[],
  todayDate: string
): Promise<ScheduleItem[]> {
  const prompt = `
    사용자의 하루 일과를 최적화하여 작성해주세요.
    
    데이터:
    - 오늘 기상 시간 기준 날짜: ${todayDate}
    - 희망 수면 시간: ${targetSleepDuration}시간
    - 오늘의 일상 및 고정 일정: ${JSON.stringify(todayEvents)}
    - 내일의 고정 일정 (내일 기상 시간을 결정하기 위해 필요): ${JSON.stringify(tomorrowEvents)}
    - 행동 패턴 (기상 후 수행할 루틴, 순서대로): ${JSON.stringify(patterns.sort((a, b) => a.order - b.order))}
    - 시간표 작성 피드백 및 요청사항: ${JSON.stringify(feedbacks)}

    규칙:
    1. **기상 시간 결정 (오늘)**: 오늘의 첫 번째 고정 일정과 행동 패턴 루틴 소요 시간을 고려하여 최적의 시간을 정하세요.
    2. **기상 시간 결정 (내일)**: 내일의 첫 번째 고정 일정과 루틴을 고려해 내일 몇 시에 일어나야 하는지 계산하세요.
    3. **취침 시간 결정 (오늘 밤)**: 내일 기상 시간에서 '희망 수면 시간'만큼 역산하여 오늘 밤 취침 시간을 정하고 일과 마지막에 포함하세요.
    4. **피드백 반영 (최우선 순위)**: '시간표 작성 피드백 및 요청사항'에 명시된 내용을 최우선으로 일과표에 반영하세요. 
       - **날짜별 타겟팅**: 피드백 내용 중 "[M월 d일 일정 관련]" 혹은 특정 날짜 정보가 포함된 경우, 현재 날짜(${todayDate})와 비교하여 해당 날짜가 일치할 때만 반영하세요. 일치하지 않는 날짜의 피드백은 무시하세요.
       - **수정 및 대체 (중요)**: 피드백 내용이 기존의 고정 일정 행동(subTasks)이나 루틴과 상충될 경우, 피드백을 우선하여 내용을 수정하거나 대체하세요. (예: "사복 등교" 입력 시 기존 "교복 환복"을 "사복 환복"으로 변경)
       - **행동 추가/삽입**: 피드백에서 "화장하기", "헬스장 가기" 등 특정 행동을 요구하면, 기존 데이터에 없더라도 **반드시** 일정에 추가하세요. 
       - **문맥 이해**: 특정 일정 전/후에 행동을 추가해달라는 요청(예: "등교 전 화장")은 논리적으로 해당 일정의 시작 전이나 종료 후에 배치하세요.
       - **유형별 적용**: "특별한 일정", "공휴일" 키워드는 해당 상황에만, "일상" 키워드는 평소 루틴에만 적용하세요.
       - **여유 시간 조정**: "여유 시간을 늘려줘" 등의 요청은 8번 항목의 기본 설정을 덮어씁니다.
    5. **행동 및 요청사항 적극 반영**: 각 일정(FixedEvent)의 'subTasks' 필드에는 해당 일정을 위해 수행해야 할 '구체적인 행동'(예: 아침 식사, 교복 환복, 버스 탑승 등)이나 '주의사항'이 담겨 있습니다. 이를 반드시 일과표상에 독립적인 항목으로 배치하거나 일정이 시작되기 전 충분한 시간 내에 녹여내어 사용자가 계획대로 움직일 수 있게 하세요.
    6. **공휴일/특수 상황 대응**: 사용자가 '공휴일' 혹은 '특별한 일정'(졸업식, 행사 등)으로 지정한 일정이 있는 날은 이를 중심으로 일과를 최적화하세요. **중요**: 토요일과 일요일은 기본적으로 평일(일상)과 동일하게 취급하며, 사용자가 직접 '특별한 일정'을 체크했거나 국가 지정 공휴일인 경우에만 '특수 상황'으로 간주하여 최적화 및 필터링(특수일 제외/전용)을 수행하세요.
    7. **중복 적용**: '특별한 일정'은 일상적인 루틴과 겹치더라도 삭제하지 말고 두 일정을 조화롭게 배치하거나 중복해서 수행할 수 있도록 계획하세요. (예: 평소 일과 중에 특별 행사가 있다면 행사를 우선하되 평소 루틴을 전후로 배치)
    8. **유연한 대응 및 여유 시간**: 기본적으로 모든 고정 일정 시작 **10분 전**에 '준비 및 이동 여유' 시간을 배치하여 사용자가 당황하지 않게 하세요. '피드백 및 요청사항'에 따라 이 시간은 더 늘어나거나 줄어들 수 있습니다.
    9. **추가 행동의 명시**: 제공된 '행동 패턴' 리스트에 없는 활동을 AI가 필요하다고 판단하여 추가할 경우, 이를 '여유 시간 부여'의 일환으로 처리하고 action 명칭에 '여유' 단어를 포함하며 note에 그 이유(행동/요청사항 반영 등)를 설명하세요.
    10. **행동 패턴의 조건부 포함**: 제공된 '행동 패턴' 리스트에 있는 항목이라 할지라도, 사용자가 고정 일정의 'subTasks'(행동 및 요청사항)에서 해당 행동을 언급하거나 필요로 하지 않는다면 일과표에서 제외하세요. 즉, '행동 및 요청사항'에 명시된 내용이 '행동 패턴' 항목들을 활성화하는 기준이 됩니다.
    11. **행동 패턴**: 기상 직후 제공된 순서대로 배치하되, 10번 규칙을 준수하세요.
    12. **출력**: JSON 배열로 'time', 'action', 'note' 필드를 포함해 출력하세요. 모든 시간은 24시간 형식(HH:mm)입니다.
    13. **언어**: 한국어.

    출력 예시:
    [
      {"time": "07:00", "action": "기상 및 하루 시작", "note": "09:00 수업 준비를 위해 넉넉히 기상"},
      ...
      {"time": "23:00", "action": "취침", "note": "내일 07:00 기상을 위해 ${targetSleepDuration}시간 수면 확보"}
    ]
  `;

  try {
    const ai = getGenAI();
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              time: { type: Type.STRING },
              action: { type: Type.STRING },
              note: { type: Type.STRING }
            },
            required: ["time", "action"]
          }
        }
      }
    });
    const text = response.text || "";
    return JSON.parse(text);
  } catch (error: any) {
    console.error("AI Schedule Generation Error:", error);
    // If it's a missing API key error, throw it with a clear message
    if (error.message?.includes("GEMINI_API_KEY")) {
      throw error;
    }
    // If it's a quota error, rethrow it so the UI can catch and explain
    if (error.message?.includes("429") || error.message?.includes("RESOURCE_EXHAUSTED")) {
      throw error;
    }
    return [];
  }
}
