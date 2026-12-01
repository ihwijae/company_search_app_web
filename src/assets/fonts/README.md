# 서류용 나눔고딕

`NanumGothic-Regular.ttf`와 `NanumGothic-Bold.ttf`는 네이버 공식 배포본의
`NanumGothic.ttf`와 `NanumGothicBold.ttf`를 각각 이름만 변경한 파일이다.

- 안내: https://hangeul.naver.com/font/nanum
- 원본: https://hangeul.naver.com/hangeul_static/webfont/zips/nanum-gothic.zip
- 라이선스: [NanumGothic-OFL.txt](../../../public/font-licenses/NanumGothic-OFL.txt) (SIL Open Font License 1.1)
  — 빌드 시 `font-licenses/`로 함께 배포한다.

기존 파일에는 업체명에 사용하는 `㈜`(U+321C)가 없어 PDF에서 빈칸으로
출력됐다. 공식 배포본의 보통·굵은 글꼴에는 해당 문자의 윤곽선이 포함돼 있다.
글꼴을 교체할 때는 `node scripts/verify-document-typography.js`로 문자 지원과
서류의 배치를 확인한다.
