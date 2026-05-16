# Routine AI - 배포 가이드 (Vercel)

이 프로젝트를 Vercel에 배포하기 위해 아래 단계를 따라주세요.

## 1. Vercel 환경 변수 설정
Vercel 프로젝트 설정의 **Environment Variables** 메뉴에서 다음 변수를 추가해야 합니다.

*   `GEMINI_API_KEY`: Google AI Studio에서 발급받은 Gemini API 키.

## 2. Firebase 설정
배포된 후 Google 로그인이 정상적으로 작동하려면 Firebase 콘솔에서 도메인을 추가해야 합니다.

1.  [Firebase 콘솔](https://console.firebase.google.com/)에 접속합니다.
2.  해당 프로젝트를 선택하고 **Authentication > 설정 > 승인된 도메인**으로 이동합니다.
3.  Vercel에서 제공하는 배포 도메인(예: `your-app.vercel.app`)을 추가합니다.

## 3. 배포 방법
1.  이 코드를 GitHub 저장소에 업로드합니다.
2.  [Vercel](https://vercel.com/) 사이트에서 저장소를 가져오기(Import) 합니다.
3.  Framework Preset이 **Vite**로 자동 선택되었는지 확인합니다.
4.  **Deploy** 버튼을 누릅니다.

## 4. 로컬 실행
```bash
npm install
npm run dev
```
로컬에서는 `.env` 파일을 생성하고 `GEMINI_API_KEY`를 설정해주세요.
