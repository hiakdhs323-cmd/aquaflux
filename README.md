# AquaFlux — Interactive Water Lab

실시간 파동 물리와 WebGL 2 수면 셰이더를 사용하는 인터랙티브 물 시뮬레이션입니다.

## Live Demo

https://hiakdhs323-cmd.github.io/aquaflux/

## 실행

저장소의 GitHub Actions가 `main` 브랜치 업데이트 시 자동으로 GitHub Pages에 배포합니다. 별도의 빌드 도구는 필요하지 않습니다. 로컬 원본 소스는 `AquaFlux.zip` 프로젝트 패키지를 참고하세요.

## 조작

- 수면을 클릭하거나 드래그해 파동을 만듭니다.
- 장애물 배치 모드에서 수면을 클릭해 장애물을 추가하거나 제거합니다.
- 물방울 떨어뜨리기, 파동 속도, 감쇠율을 조절할 수 있습니다.
- 반사광, 코스틱, 물방울 파티클을 개별 제어합니다.
- 라군 / 오션 / 스프링 프리셋과 렌더링 품질을 선택할 수 있습니다.
- 스페이스바로 재생과 일시정지를 전환합니다.

## 기술

WebGL 2, GLSL ES 3.00, Canvas 2D fallback, 2D height-field wave solver를 사용합니다. 실제 3차원 Navier–Stokes 해석이 아닌 실시간 인터랙션을 위한 2차원 파동 높이장 시뮬레이션입니다.
