영어 번역 도구
1) 새 한글 문구를 코드에 넣은 뒤:  node tools/i18n/transform.js apply
   → 한글 문자열을 tr`...` 로 감싸고 keys.json 을 만든다
2) keys.json 에서 새로 생긴 문구를 all_keys.json 끝에 추가하고, en.tsv 에 "번호<TAB>영어" 줄을 추가
3) node tools/i18n/merge.js  → js/lang_en.js 생성 (빠진 번역·{} 개수 불일치를 알려 줌)
