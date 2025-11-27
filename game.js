// 게임 캔버스 크기 계산
function getGameSize() {
    const container = document.getElementById('phaser-game');
    const maxSize = Math.min(
        container ? container.clientWidth - 40 : 560,
        window.innerWidth - 60,
        560
    );
    return Math.max(maxSize, 280);
}

// 게임 설정
const gameSize = getGameSize();
const config = {
    type: Phaser.AUTO,
    width: gameSize,
    height: gameSize,
    parent: 'phaser-game',
    backgroundColor: '#f8f9fa',
    scene: {
        preload: preload,
        create: create,
        update: update
    },
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
    }
};

let game;
let boardSize = 2;
let currentLevel = 1;
let problemCount = 0;
let currentNumber = 1;
let selectedCell = null;
let matchedPairs = 0;
let totalPairs = 0;
let timeLeft = 5; // 5초
let cells = [];
let cellGraphics = [];
let gameOver = false;
let boardData = [];
let currentScene = null;
let isTransitioning = false; // 스테이지 전환 중 타이머 일시정지

// 레벨별 문제 수 및 보드 크기 설정
const levelConfig = [
    { problems: 2, boardSize: 2 },   // 레벨 1: 2x2, 2문제
    { problems: 16, boardSize: 4 },  // 레벨 2: 4x4, 16문제
    { problems: 36, boardSize: 6 },  // 레벨 3: 6x6, 36문제
    { problems: Infinity, boardSize: 8 } // 레벨 4+: 8x8, 무한
];

// 색상 생성 함수 (HSL 기반, 명도와 채도 고려)
function generateColors(count) {
    const colors = [];
    const hueStep = 360 / Math.max(count, 1);
    const saturation = 0.7; // 채도 (0-1)
    const lightness = 0.5;  // 명도 (0-1)
    
    for (let i = 0; i < count; i++) {
        const hue = (i * hueStep) % 360;
        // Phaser의 HSLToColor는 0-1, 0-1, 0-1 형식
        const colorObj = Phaser.Display.Color.HSLToColor(hue / 360, saturation, lightness);
        colors.push(colorObj.color);
    }
    
    return colors;
}

function preload() {
    // 이미지나 리소스가 필요하면 여기에 로드
}

function create() {
    currentScene = this;
    
    // 타이머 이벤트 (10ms마다 업데이트 - 부드러운 카운트다운)
    this.time.addEvent({
        delay: 10,
        callback: updateTimer,
        callbackScope: this,
        loop: true
    });
    
    // 초기 UI 업데이트
    updateUI();
    
    startNewLevel(this);
}

function update() {
    // 업데이트 로직
}

function updateUI() {
    // HTML UI 업데이트
    const timerElement = document.getElementById('timer');
    const levelElement = document.getElementById('level');
    const scoreElement = document.getElementById('score');
    
    if (timerElement) {
        // 소수점 둘째자리까지 표시
        timerElement.textContent = `${timeLeft.toFixed(2)}초`;
    }
    
    if (levelElement) {
        levelElement.textContent = currentLevel.toString();
    }
}

function startNewLevel(scene) {
    // 레벨에 따른 보드 크기 결정
    let levelIndex = 0;
    let problemsInLevel = 0;
    
    for (let i = 0; i < levelConfig.length; i++) {
        if (currentLevel <= problemsInLevel + levelConfig[i].problems) {
            levelIndex = i;
            break;
        }
        problemsInLevel += levelConfig[i].problems;
    }
    
    boardSize = levelConfig[levelIndex].boardSize;
    totalPairs = (boardSize * boardSize) / 2;
    matchedPairs = 0;
    
    // 기존 셀 제거
    cells.forEach(cell => {
        if (cell.graphic) cell.graphic.destroy();
        if (cell.text) cell.text.destroy();
        if (cell.shadowText) cell.shadowText.destroy();
    });
    cells = [];
    cellGraphics = [];
    boardData = [];
    selectedCell = null;
    
    // 보드 생성
    createBoard(scene);
    
    // UI 업데이트
    updateUI();
}

function createBoard(scene) {
    const gameWidth = config.width;
    const gameHeight = config.height;
    const padding = 20;
    const availableSize = Math.min(gameWidth, gameHeight) - padding * 2;
    const cellSize = Math.floor(availableSize / boardSize);
    const boardWidth = cellSize * boardSize;
    const startX = (gameWidth - boardWidth) / 2;
    const startY = (gameHeight - boardWidth) / 2;
    
    // 숫자 쌍 생성
    const numbers = [];
    for (let i = 0; i < totalPairs; i++) {
        const num = currentNumber + i;
        numbers.push(num);
        numbers.push(num);
    }
    
    // 셔플
    Phaser.Utils.Array.Shuffle(numbers);
    
    // 색상 생성
    const colors = generateColors(totalPairs);
    
    // 보드 데이터 생성
    for (let row = 0; row < boardSize; row++) {
        boardData[row] = [];
        for (let col = 0; col < boardSize; col++) {
            const index = row * boardSize + col;
            const number = numbers[index];
            const pairIndex = number - currentNumber; // 0부터 totalPairs-1까지
            const color = colors[pairIndex];
            
            boardData[row][col] = {
                number: number,
                color: color,
                matched: false,
                revealed: true
            };
        }
    }
    
    // 셀 그래픽 생성
    for (let row = 0; row < boardSize; row++) {
        for (let col = 0; col < boardSize; col++) {
            const x = startX + col * cellSize + cellSize / 2;
            const y = startY + row * cellSize + cellSize / 2;
            const data = boardData[row][col];
            
            // 배경 그래픽
            const graphic = scene.add.graphics();
            graphic.fillStyle(data.color, 1);
            graphic.fillRoundedRect(
                x - cellSize / 2 + 3,
                y - cellSize / 2 + 3,
                cellSize - 6,
                cellSize - 6,
                8
            );
            graphic.setInteractive(
                new Phaser.Geom.Rectangle(
                    x - cellSize / 2,
                    y - cellSize / 2,
                    cellSize,
                    cellSize
                ),
                Phaser.Geom.Rectangle.Contains
            );
            
            graphic.on('pointerdown', () => handleCellClick(row, col, scene));
            
            // 그림자 효과
            const shadowText = scene.add.text(x + 2, y + 2, data.number.toString(), {
                fontSize: `${Math.floor(cellSize * 0.45)}px`,
                fill: '#000000',
                fontFamily: 'Arial',
                fontWeight: 'bold'
            });
            shadowText.setOrigin(0.5);
            shadowText.setAlpha(0.3);
            
            // 숫자 텍스트
            const text = scene.add.text(x, y, data.number.toString(), {
                fontSize: `${Math.floor(cellSize * 0.45)}px`,
                fill: '#ffffff',
                fontFamily: 'Arial',
                fontWeight: 'bold'
            });
            text.setOrigin(0.5);
            
            cells.push({
                row: row,
                col: col,
                graphic: graphic,
                text: text,
                shadowText: shadowText,
                data: data,
                x: x,
                y: y,
                cellSize: cellSize
            });
            
            cellGraphics.push(graphic);
        }
    }
}

function handleCellClick(row, col, scene) {
    if (gameOver || boardData[row][col].matched) {
        return;
    }
    
    const cell = boardData[row][col];
    const minNumber = getMinUnmatchedNumber();
    
    // 최소 숫자 우선 규칙 체크
    if (cell.number > minNumber) {
        // 잘못된 선택 - 시각적 피드백
        flashCell(row, col, scene, 0xff0000);
        return;
    }
    
    if (selectedCell === null) {
        // 첫 번째 선택
        selectedCell = { row, col };
        highlightCell(row, col, scene);
    } else {
        // 두 번째 선택
        const firstCell = boardData[selectedCell.row][selectedCell.col];
        const secondCell = cell;
        
        if (selectedCell.row === row && selectedCell.col === col) {
            // 같은 셀 클릭 - 선택 해제
            unhighlightCell(selectedCell.row, selectedCell.col, scene);
            selectedCell = null;
            return;
        }
        
        if (firstCell.number === secondCell.number) {
            // 매칭 성공
            boardData[selectedCell.row][selectedCell.col].matched = true;
            boardData[row][col].matched = true;
            matchedPairs++;
            
            // 매칭된 셀 비활성화
            unhighlightCell(selectedCell.row, selectedCell.col, scene);
            disableCell(selectedCell.row, selectedCell.col, scene);
            disableCell(row, col, scene);
            
            // 보드 크기에 따른 시간 복구
            const recoveryTime = getRecoveryTime();
            timeLeft += recoveryTime;
            if (timeLeft > 5) timeLeft = 5;
            updateUI();
            
            // 점수 증가
            const scoreElement = document.getElementById('score');
            if (scoreElement) {
                const score = parseInt(scoreElement.textContent) || 0;
                scoreElement.textContent = (score + 10).toString();
            }
            
            selectedCell = null;
            
            // 모든 쌍이 매칭되었는지 확인
            if (matchedPairs >= totalPairs) {
                // 다음 문제로
                currentLevel++;
                currentNumber += totalPairs; // 1,2 → 3,4 → 5,6 순으로 진행
                
                // 스테이지 전환 중 타이머 일시정지
                isTransitioning = true;
                
                // 다음 레벨 시작 (딜레이 줄임)
                scene.time.delayedCall(200, () => {
                    startNewLevel(scene);
                    isTransitioning = false; // 렌더링 완료 후 타이머 재개
                });
            }
        } else {
            // 매칭 실패
            flashCell(selectedCell.row, selectedCell.col, scene, 0xff0000);
            flashCell(row, col, scene, 0xff0000);
            unhighlightCell(selectedCell.row, selectedCell.col, scene);
            selectedCell = null;
        }
    }
}

// 보드 크기에 따른 시간 회복량
function getRecoveryTime() {
    switch (boardSize) {
        case 2: return 0.4;  // 2x2
        case 4: return 1.0;  // 4x4
        case 6: return 1.5;  // 6x6
        case 8: return 2.0;  // 8x8
        default: return 1.0;
    }
}

function getMinUnmatchedNumber() {
    let min = Infinity;
    for (let row = 0; row < boardSize; row++) {
        for (let col = 0; col < boardSize; col++) {
            if (!boardData[row][col].matched) {
                if (boardData[row][col].number < min) {
                    min = boardData[row][col].number;
                }
            }
        }
    }
    return min === Infinity ? 0 : min;
}

function highlightCell(row, col, scene) {
    const cell = cells.find(c => c.row === row && c.col === col);
    if (cell) {
        cell.graphic.clear();
        // 노란색 하이라이트 테두리
        cell.graphic.lineStyle(4, 0xffff00, 1);
        cell.graphic.strokeRoundedRect(
            cell.x - cell.cellSize / 2 + 1,
            cell.y - cell.cellSize / 2 + 1,
            cell.cellSize - 2,
            cell.cellSize - 2,
            8
        );
        // 원래 색상 배경
        cell.graphic.fillStyle(boardData[row][col].color, 1);
        cell.graphic.fillRoundedRect(
            cell.x - cell.cellSize / 2 + 3,
            cell.y - cell.cellSize / 2 + 3,
            cell.cellSize - 6,
            cell.cellSize - 6,
            8
        );
    }
}

function unhighlightCell(row, col, scene) {
    const cell = cells.find(c => c.row === row && c.col === col);
    if (cell && !boardData[row][col].matched) {
        cell.graphic.clear();
        cell.graphic.fillStyle(boardData[row][col].color, 1);
        cell.graphic.fillRoundedRect(
            cell.x - cell.cellSize / 2 + 3,
            cell.y - cell.cellSize / 2 + 3,
            cell.cellSize - 6,
            cell.cellSize - 6,
            8
        );
    }
}

function disableCell(row, col, scene) {
    const cell = cells.find(c => c.row === row && c.col === col);
    if (cell) {
        cell.graphic.clear();
        cell.graphic.fillStyle(0xcccccc, 0.4);
        cell.graphic.fillRoundedRect(
            cell.x - cell.cellSize / 2 + 3,
            cell.y - cell.cellSize / 2 + 3,
            cell.cellSize - 6,
            cell.cellSize - 6,
            8
        );
        if (cell.text) cell.text.setAlpha(0.3);
        if (cell.shadowText) cell.shadowText.setAlpha(0.1);
    }
}

function flashCell(row, col, scene, color) {
    const cell = cells.find(c => c.row === row && c.col === col);
    if (cell) {
        const originalColor = boardData[row][col].color;
        
        // 빨간색으로 깜빡임
        cell.graphic.clear();
        cell.graphic.lineStyle(4, color, 1);
        cell.graphic.strokeRoundedRect(
            cell.x - cell.cellSize / 2 + 1,
            cell.y - cell.cellSize / 2 + 1,
            cell.cellSize - 2,
            cell.cellSize - 2,
            8
        );
        cell.graphic.fillStyle(color, 0.3);
        cell.graphic.fillRoundedRect(
            cell.x - cell.cellSize / 2 + 3,
            cell.y - cell.cellSize / 2 + 3,
            cell.cellSize - 6,
            cell.cellSize - 6,
            8
        );
        
        // 원래 색으로 복구
        scene.time.delayedCall(200, () => {
            if (cell && !boardData[row][col].matched) {
                cell.graphic.clear();
                cell.graphic.fillStyle(originalColor, 1);
                cell.graphic.fillRoundedRect(
                    cell.x - cell.cellSize / 2 + 3,
                    cell.y - cell.cellSize / 2 + 3,
                    cell.cellSize - 6,
                    cell.cellSize - 6,
                    8
                );
            }
        });
    }
}

function updateTimer() {
    if (gameOver || isTransitioning) return;
    
    timeLeft -= 0.01; // 10ms마다 0.01초씩 감소 (부드러운 카운트다운)
    
    if (timeLeft <= 0) {
        timeLeft = 0;
        endGame();
    }
    
    updateUI();
}

function endGame() {
    gameOver = true;
    const scoreElement = document.getElementById('score');
    const score = scoreElement ? parseInt(scoreElement.textContent) || 0 : 0;
    
    // 게임 오버 오버레이
    const overlay = currentScene.add.graphics();
    overlay.fillStyle(0x000000, 0.7);
    overlay.fillRect(0, 0, config.width, config.height);
    
    // 게임 오버 메시지
    const gameOverText = currentScene.add.text(
        config.width / 2,
        config.height / 2 - 60,
        '게임 오버!',
        {
            fontSize: '42px',
            fill: '#ff6b6b',
            fontFamily: 'Arial',
            fontWeight: 'bold'
        }
    );
    gameOverText.setOrigin(0.5);
    
    const finalScoreText = currentScene.add.text(
        config.width / 2,
        config.height / 2,
        `최종 점수: ${score}`,
        {
            fontSize: '28px',
            fill: '#ffffff',
            fontFamily: 'Arial'
        }
    );
    finalScoreText.setOrigin(0.5);
    
    const levelReachedText = currentScene.add.text(
        config.width / 2,
        config.height / 2 + 40,
        `도달 레벨: ${currentLevel}`,
        {
            fontSize: '24px',
            fill: '#ffd93d',
            fontFamily: 'Arial'
        }
    );
    levelReachedText.setOrigin(0.5);
    
    // 재시작 버튼
    const restartBtn = currentScene.add.text(
        config.width / 2,
        config.height / 2 + 100,
        '🔄 다시 시작',
        {
            fontSize: '24px',
            fill: '#4ecdc4',
            fontFamily: 'Arial',
            fontWeight: 'bold',
            backgroundColor: '#2c3e50',
            padding: { x: 20, y: 10 }
        }
    );
    restartBtn.setOrigin(0.5);
    restartBtn.setInteractive({ useHandCursor: true });
    restartBtn.on('pointerover', () => restartBtn.setStyle({ fill: '#ffffff' }));
    restartBtn.on('pointerout', () => restartBtn.setStyle({ fill: '#4ecdc4' }));
    restartBtn.on('pointerdown', () => {
        location.reload();
    });
}

// 게임 시작
window.addEventListener('load', () => {
    game = new Phaser.Game(config);
});

// 윈도우 리사이즈 시 게임 크기 조정
window.addEventListener('resize', () => {
    if (game) {
        const newSize = getGameSize();
        game.scale.resize(newSize, newSize);
    }
});
