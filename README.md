# 3D 온라인 게임

링크만 열면 바로 시작: https://xxoyeon-22.github.io/3d-games/

- [이상 없음](https://xxoyeon-22.github.io/3d-games/hospital/): 폐병원 1인칭 공포, 혼자 하는 게임 ([설명](hospital/README.md))
- [컬링](https://xxoyeon-22.github.io/3d-games/curling/) ([설명](curling/README.md))
- [윷놀이](https://xxoyeon-22.github.io/3d-games/yut/) ([설명](yut/README.md))
- [요트 다이스](https://xxoyeon-22.github.io/3d-games/yacht/) ([설명](yacht/README.md))
- [미니 골프](https://xxoyeon-22.github.io/3d-games/golf/) ([설명](golf/README.md))
- [탱크 포격전](https://xxoyeon-22.github.io/3d-games/tank/) ([설명](tank/README.md))
- [텍사스 홀덤](https://xxoyeon-22.github.io/3d-games/holdem/) ([설명](holdem/README.md))

텍사스 홀덤은 최대 7명, 요트 다이스는 최대 4명, 윷놀이는 1대1이나 2대2 팀전, 나머지는 1대1입니다. 「이상 없음」을 뺀 모든 게임은 온라인, 친구 초대, 컴퓨터 상대, 한 화면에서 둘이 할 수 있고 경기장 디자인을 고를 수 있습니다.
서버 없이 공개 MQTT 중계 서버로 둔 수만 주고받고, 양쪽이 같은 규칙(`rules.js`)을 돌려 결과를 맞춥니다.
닉네임과 경기 내용은 비공개가 아닙니다. 홀덤의 손패만 암호로 잠겨 오갑니다. 여러 명이 하는 게임의 주사위와 윷, 카드는 방장의 브라우저가 뽑습니다(`shared/party.js`).

## 개발

```
npm install
npm run dev
npm test
npm run build   # docs/ 에 빌드, main에 push하면 GitHub Pages에 반영
```
