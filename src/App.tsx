import { useState, useCallback, useEffect, useRef } from 'react'
import './App.css'

// --- Types ---
type CellState = 'empty' | 'ship' | 'hit' | 'miss' | 'sunk'
type GamePhase = 'placement' | 'playing' | 'gameover'
type Orientation = 'horizontal' | 'vertical'

interface Ship {
  name: string
  size: number
  placed: boolean
  sunk: boolean
}

interface PlacedShip {
  name: string
  size: number
  cells: [number, number][]
  sunk: boolean
}

interface Coord {
  row: number
  col: number
}

// --- Constants ---
const BOARD_SIZE = 10
const SHIP_DEFS: { name: string; size: number }[] = [
  { name: 'Carrier', size: 5 },
  { name: 'Battleship', size: 4 },
  { name: 'Cruiser', size: 3 },
  { name: 'Submarine', size: 3 },
  { name: 'Destroyer', size: 2 },
]

const SHIP_COLORS: Record<string, { bg: string; border: string; block: string }> = {
  Carrier:    { bg: 'bg-slate-400',   border: 'border-slate-300',   block: 'bg-slate-400' },
  Battleship: { bg: 'bg-indigo-500',  border: 'border-indigo-400',  block: 'bg-indigo-500' },
  Cruiser:    { bg: 'bg-teal-500',    border: 'border-teal-400',    block: 'bg-teal-500' },
  Submarine:  { bg: 'bg-amber-500',   border: 'border-amber-400',   block: 'bg-amber-500' },
  Destroyer:  { bg: 'bg-pink-500',    border: 'border-pink-400',    block: 'bg-pink-500' },
}

// --- Helpers ---
function createEmptyBoard(): CellState[][] {
  return Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => 'empty' as CellState)
  )
}

function canPlaceShip(
  board: CellState[][],
  row: number,
  col: number,
  size: number,
  orientation: Orientation
): boolean {
  for (let i = 0; i < size; i++) {
    const r = orientation === 'vertical' ? row + i : row
    const c = orientation === 'horizontal' ? col + i : col
    if (r >= BOARD_SIZE || c >= BOARD_SIZE) return false
    if (board[r][c] !== 'empty') return false
  }
  return true
}

function getShipCells(
  row: number,
  col: number,
  size: number,
  orientation: Orientation
): [number, number][] {
  const cells: [number, number][] = []
  for (let i = 0; i < size; i++) {
    const r = orientation === 'vertical' ? row + i : row
    const c = orientation === 'horizontal' ? col + i : col
    cells.push([r, c])
  }
  return cells
}

function placeShipOnBoard(
  board: CellState[][],
  cells: [number, number][]
): CellState[][] {
  const newBoard = board.map((r) => [...r])
  for (const [r, c] of cells) {
    newBoard[r][c] = 'ship'
  }
  return newBoard
}

function randomPlaceShips(): {
  board: CellState[][]
  ships: PlacedShip[]
} {
  let board = createEmptyBoard()
  const ships: PlacedShip[] = []

  for (const def of SHIP_DEFS) {
    let placed = false
    while (!placed) {
      const orientation: Orientation =
        Math.random() < 0.5 ? 'horizontal' : 'vertical'
      const row = Math.floor(Math.random() * BOARD_SIZE)
      const col = Math.floor(Math.random() * BOARD_SIZE)
      if (canPlaceShip(board, row, col, def.size, orientation)) {
        const cells = getShipCells(row, col, def.size, orientation)
        board = placeShipOnBoard(board, cells)
        ships.push({ name: def.name, size: def.size, cells, sunk: false })
        placed = true
      }
    }
  }
  return { board, ships }
}

function checkSunk(
  ship: PlacedShip,
  board: CellState[][]
): boolean {
  return ship.cells.every(([r, c]) => board[r][c] === 'hit' || board[r][c] === 'sunk')
}

function markSunk(board: CellState[][], ship: PlacedShip): CellState[][] {
  const newBoard = board.map((r) => [...r])
  for (const [r, c] of ship.cells) {
    newBoard[r][c] = 'sunk'
  }
  return newBoard
}

// --- AI Logic ---
interface AIState {
  mode: 'hunt' | 'target'
  targets: Coord[]
  hitStack: Coord[]
  tried: Set<string>
}

function coordKey(r: number, c: number): string {
  return `${r},${c}`
}

function createAIState(): AIState {
  return {
    mode: 'hunt',
    targets: [],
    hitStack: [],
    tried: new Set(),
  }
}

function getAdjacentCells(r: number, c: number): Coord[] {
  const adj: Coord[] = []
  if (r > 0) adj.push({ row: r - 1, col: c })
  if (r < BOARD_SIZE - 1) adj.push({ row: r + 1, col: c })
  if (c > 0) adj.push({ row: r, col: c - 1 })
  if (c < BOARD_SIZE - 1) adj.push({ row: r, col: c + 1 })
  return adj
}

function aiChooseTarget(ai: AIState): Coord {
  // Target mode: attack cells adjacent to hits
  while (ai.targets.length > 0) {
    const target = ai.targets.pop()!
    if (!ai.tried.has(coordKey(target.row, target.col))) {
      return target
    }
  }

  // Hunt mode: use checkerboard pattern for efficiency
  ai.mode = 'hunt'
  const candidates: Coord[] = []
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if ((r + c) % 2 === 0 && !ai.tried.has(coordKey(r, c))) {
        candidates.push({ row: r, col: c })
      }
    }
  }
  // If checkerboard exhausted, try remaining
  if (candidates.length === 0) {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (!ai.tried.has(coordKey(r, c))) {
          candidates.push({ row: r, col: c })
        }
      }
    }
  }
  return candidates[Math.floor(Math.random() * candidates.length)]
}

// --- Components ---
const COLUMN_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']

function CellDisplay({
  state,
  isPlayerBoard,
  isHover,
  isInvalid,
  shipName,
  onClick,
  onMouseEnter,
}: {
  state: CellState
  isPlayerBoard: boolean
  isHover?: boolean
  isInvalid?: boolean
  shipName?: string
  onClick?: () => void
  onMouseEnter?: () => void
}) {
  let bgClass = 'bg-blue-900/60'
  let content = ''
  let borderClass = 'border-blue-700/40'

  if (state === 'ship' && isPlayerBoard) {
    const colors = shipName ? SHIP_COLORS[shipName] : undefined
    bgClass = colors?.bg ?? 'bg-gray-500'
    borderClass = colors?.border ?? 'border-gray-400'
  } else if (state === 'hit') {
    bgClass = 'bg-red-600'
    content = '\u{1F4A5}'
    borderClass = 'border-red-500'
  } else if (state === 'miss') {
    bgClass = 'bg-blue-800/80'
    content = '\u2022'
    borderClass = 'border-blue-600/50'
  } else if (state === 'sunk') {
    bgClass = 'bg-red-800'
    content = '\u{1F525}'
    borderClass = 'border-red-700'
  }

  if (isHover && !isInvalid) {
    bgClass = 'bg-green-500/70'
    borderClass = 'border-green-400'
  } else if (isHover && isInvalid) {
    bgClass = 'bg-red-500/50'
    borderClass = 'border-red-400'
  }

  return (
    <div
      className={`w-9 h-9 sm:w-10 sm:h-10 border ${borderClass} ${bgClass} flex items-center justify-center cursor-pointer
        transition-all duration-150 hover:brightness-125 text-sm select-none`}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
    >
      {content}
    </div>
  )
}

function Board({
  board,
  isPlayerBoard,
  onCellClick,
  hoverCells,
  invalidHover,
  onCellHover,
  onMouseLeave,
  label,
  disabled,
  shipMap,
}: {
  board: CellState[][]
  isPlayerBoard: boolean
  onCellClick?: (r: number, c: number) => void
  hoverCells?: Set<string>
  invalidHover?: boolean
  onCellHover?: (r: number, c: number) => void
  onMouseLeave?: () => void
  label: string
  disabled?: boolean
  shipMap?: Map<string, string>
}) {
  return (
    <div className="flex flex-col items-center">
      <h2 className="text-lg font-bold text-blue-200 mb-2 tracking-wide uppercase">
        {label}
      </h2>
      <div onMouseLeave={onMouseLeave}>
        {/* Column headers */}
        <div className="flex">
          <div className="w-9 h-6 sm:w-10" />
          {COLUMN_LABELS.map((l) => (
            <div
              key={l}
              className="w-9 h-6 sm:w-10 flex items-center justify-center text-xs font-semibold text-blue-300"
            >
              {l}
            </div>
          ))}
        </div>
        {board.map((row, r) => (
          <div key={r} className="flex">
            {/* Row label */}
            <div className="w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center text-xs font-semibold text-blue-300">
              {r + 1}
            </div>
            {row.map((cell, c) => (
              <CellDisplay
                key={`${r}-${c}`}
                state={cell}
                isPlayerBoard={isPlayerBoard}
                isHover={hoverCells?.has(coordKey(r, c))}
                isInvalid={invalidHover}
                shipName={shipMap?.get(coordKey(r, c))}
                onClick={() => !disabled && onCellClick?.(r, c)}
                onMouseEnter={() => onCellHover?.(r, c)}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function ShipList({
  ships,
  currentIndex,
  isPlacement,
}: {
  ships: (Ship | PlacedShip)[]
  currentIndex?: number
  isPlacement?: boolean
}) {
  return (
    <div className="flex flex-col gap-1">
      {ships.map((ship, i) => {
        const isCurrent = isPlacement && i === currentIndex
        const isSunk = ship.sunk
        const isPlaced = 'placed' in ship ? ship.placed : true

        return (
          <div
            key={ship.name}
            className={`flex items-center gap-2 px-3 py-1.5 rounded text-sm transition-all
              ${isCurrent ? 'bg-blue-600/50 ring-1 ring-blue-400' : ''}
              ${isSunk ? 'opacity-40 line-through' : ''}
              ${isPlaced && !isCurrent && !isSunk ? 'opacity-70' : ''}
            `}
          >
            <span className="font-medium text-blue-100 w-24">{ship.name}</span>
            <div className="flex gap-0.5">
              {Array.from({ length: ship.size }).map((_, j) => {
                const shipColors = SHIP_COLORS[ship.name]
                const blockColor = isSunk
                  ? 'bg-red-700'
                  : isPlaced || isCurrent
                  ? (shipColors?.block ?? 'bg-gray-400')
                  : 'bg-gray-700'
                return (
                  <div
                    key={j}
                    className={`w-4 h-4 rounded-sm ${blockColor}`}
                  />
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// --- Main App ---
function App() {
  // Game phase
  const [phase, setPhase] = useState<GamePhase>('placement')
  const [winner, setWinner] = useState<'player' | 'ai' | null>(null)
  const [message, setMessage] = useState('Place your ships! Click to place, R to rotate.')

  // Player board
  const [playerBoard, setPlayerBoard] = useState<CellState[][]>(createEmptyBoard)
  const [playerShips, setPlayerShips] = useState<PlacedShip[]>([])
  const [placementShips, setPlacementShips] = useState<Ship[]>(
    SHIP_DEFS.map((s) => ({ ...s, placed: false, sunk: false }))
  )
  const [currentShipIndex, setCurrentShipIndex] = useState(0)
  const [orientation, setOrientation] = useState<Orientation>('horizontal')

  // AI board
  const [aiBoard, setAiBoard] = useState<CellState[][]>(createEmptyBoard)
  const [aiDisplayBoard, setAiDisplayBoard] = useState<CellState[][]>(createEmptyBoard)
  const [aiShips, setAiShips] = useState<PlacedShip[]>([])

  // AI state
  const [aiState, setAiState] = useState<AIState>(createAIState)

  // Hover state for placement
  const [hoverCells, setHoverCells] = useState<Set<string>>(new Set())
  const [invalidHover, setInvalidHover] = useState(false)

  // Stats
  const [playerShots, setPlayerShots] = useState(0)
  const [playerHits, setPlayerHits] = useState(0)
  const [aiShots, setAiShots] = useState(0)
  const [aiHits, setAiHits] = useState(0)

  // Turn lock to prevent clicking during AI turn
  const [isPlayerTurn, setIsPlayerTurn] = useState(true)

  // Ref guard to prevent double-click race condition
  const processingShot = useRef(false)

  // Track last hovered cell for orientation change recalculation
  const lastHoveredCell = useRef<{ r: number; c: number } | null>(null)

  // Keyboard handler for rotation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'r' || e.key === 'R') {
        if (phase === 'placement') {
          setOrientation((prev) =>
            prev === 'horizontal' ? 'vertical' : 'horizontal'
          )
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [phase])

  // Initialize AI board on game start
  const startGame = useCallback(() => {
    const { board, ships } = randomPlaceShips()
    setAiBoard(board)
    setAiDisplayBoard(createEmptyBoard())
    setAiShips(ships)
    setPhase('playing')
    setMessage("Your turn! Click on the enemy board to fire.")
    setIsPlayerTurn(true)
  }, [])

  // Place ship during placement phase
  const handlePlacementClick = useCallback(
    (r: number, c: number) => {
      if (phase !== 'placement' || currentShipIndex >= SHIP_DEFS.length) return

      const ship = placementShips[currentShipIndex]
      if (ship.placed) return

      if (!canPlaceShip(playerBoard, r, c, ship.size, orientation)) return

      const cells = getShipCells(r, c, ship.size, orientation)
      const newBoard = placeShipOnBoard(playerBoard, cells)
      setPlayerBoard(newBoard)

      const newPlaced: PlacedShip = {
        name: ship.name,
        size: ship.size,
        cells,
        sunk: false,
      }
      setPlayerShips((prev) => [...prev, newPlaced])

      const newPlacementShips = [...placementShips]
      newPlacementShips[currentShipIndex] = { ...ship, placed: true }
      setPlacementShips(newPlacementShips)

      if (currentShipIndex + 1 >= SHIP_DEFS.length) {
        setMessage('All ships placed! Starting game...')
        setCurrentShipIndex(currentShipIndex + 1)
        setTimeout(startGame, 600)
      } else {
        setCurrentShipIndex(currentShipIndex + 1)
        setMessage(
          `Place your ${SHIP_DEFS[currentShipIndex + 1].name} (${SHIP_DEFS[currentShipIndex + 1].size} cells). Press R to rotate.`
        )
      }
      setHoverCells(new Set())
    },
    [phase, currentShipIndex, placementShips, playerBoard, orientation, startGame]
  )

  // Placement hover
  const handlePlacementHover = useCallback(
    (r: number, c: number) => {
      if (phase !== 'placement' || currentShipIndex >= SHIP_DEFS.length) return
      const ship = placementShips[currentShipIndex]
      if (ship.placed) return

      lastHoveredCell.current = { r, c }
      const cells = getShipCells(r, c, ship.size, orientation)
      const valid = canPlaceShip(playerBoard, r, c, ship.size, orientation)
      setHoverCells(new Set(cells.map(([cr, cc]) => coordKey(cr, cc))))
      setInvalidHover(!valid)
    },
    [phase, currentShipIndex, placementShips, playerBoard, orientation]
  )

  // Recalculate hover preview when orientation changes
  useEffect(() => {
    if (phase !== 'placement' || !lastHoveredCell.current) return
    if (currentShipIndex >= SHIP_DEFS.length) return
    const ship = placementShips[currentShipIndex]
    if (ship.placed) return

    const { r, c } = lastHoveredCell.current
    const cells = getShipCells(r, c, ship.size, orientation)
    const valid = canPlaceShip(playerBoard, r, c, ship.size, orientation)
    setHoverCells(new Set(cells.map(([cr, cc]) => coordKey(cr, cc))))
    setInvalidHover(!valid)
  }, [orientation, phase, currentShipIndex, placementShips, playerBoard])

  // Player fires at AI board
  const handlePlayerShot = useCallback(
    (r: number, c: number) => {
      if (phase !== 'playing' || !isPlayerTurn || processingShot.current) return
      processingShot.current = true

      const displayState = aiDisplayBoard[r][c]
      if (displayState === 'hit' || displayState === 'miss' || displayState === 'sunk') {
        processingShot.current = false
        return
      }

      setPlayerShots((prev) => prev + 1)

      const newAiBoard = aiBoard.map((row) => [...row])
      const newDisplay = aiDisplayBoard.map((row) => [...row])

      if (aiBoard[r][c] === 'ship') {
        newAiBoard[r][c] = 'hit'
        newDisplay[r][c] = 'hit'
        setPlayerHits((prev) => prev + 1)

        // Check if any ship is sunk
        let sunkShipName = ''
        const newAiShips = aiShips.map((ship) => {
          if (!ship.sunk && checkSunk(ship, newAiBoard)) {
            sunkShipName = ship.name
            const markedBoard = markSunk(newAiBoard, ship)
            const markedDisplay = markSunk(newDisplay, ship)
            for (let i = 0; i < BOARD_SIZE; i++) {
              for (let j = 0; j < BOARD_SIZE; j++) {
                newAiBoard[i][j] = markedBoard[i][j]
                newDisplay[i][j] = markedDisplay[i][j]
              }
            }
            return { ...ship, sunk: true }
          }
          return ship
        })

        setAiBoard(newAiBoard)
        setAiDisplayBoard(newDisplay)
        setAiShips(newAiShips)

        if (newAiShips.every((s) => s.sunk)) {
          setPhase('gameover')
          setWinner('player')
          setMessage('You win! All enemy ships destroyed!')
          return
        }

        if (sunkShipName) {
          setMessage(`You sunk the enemy's ${sunkShipName}! AI's turn...`)
        } else {
          setMessage("Hit! AI's turn...")
        }
      } else {
        newAiBoard[r][c] = 'miss'
        newDisplay[r][c] = 'miss'
        setAiBoard(newAiBoard)
        setAiDisplayBoard(newDisplay)
        setMessage("Miss! AI's turn...")
      }

      setIsPlayerTurn(false)
    },
    [phase, isPlayerTurn, aiBoard, aiDisplayBoard, aiShips]
  )

  // AI turn
  useEffect(() => {
    if (phase !== 'playing' || isPlayerTurn) return

    const timeout = setTimeout(() => {
      const newAi = { ...aiState, targets: [...aiState.targets], hitStack: [...aiState.hitStack], tried: new Set(aiState.tried) }
      const target = aiChooseTarget(newAi)
      if (!target) {
        setIsPlayerTurn(true)
        processingShot.current = false
        return
      }

      newAi.tried.add(coordKey(target.row, target.col))
      setAiShots((prev) => prev + 1)

      const newPlayerBoard = playerBoard.map((row) => [...row])
      const r = target.row
      const c = target.col

      if (playerBoard[r][c] === 'ship') {
        newPlayerBoard[r][c] = 'hit'
        setAiHits((prev) => prev + 1)
        newAi.mode = 'target'
        newAi.hitStack.push(target)

        // Add adjacent cells as targets
        const adj = getAdjacentCells(r, c)
        for (const a of adj) {
          if (!newAi.tried.has(coordKey(a.row, a.col))) {
            newAi.targets.push(a)
          }
        }

        // Check if any player ship is sunk
        let sunkShipName = ''
        const newPlayerShips = playerShips.map((ship) => {
          if (!ship.sunk && checkSunk(ship, newPlayerBoard)) {
            sunkShipName = ship.name
            const markedBoard = markSunk(newPlayerBoard, ship)
            for (let i = 0; i < BOARD_SIZE; i++) {
              for (let j = 0; j < BOARD_SIZE; j++) {
                newPlayerBoard[i][j] = markedBoard[i][j]
              }
            }
            // Clear targets related to this sunk ship
            newAi.hitStack = newAi.hitStack.filter(
              (h) => !ship.cells.some(([sr, sc]) => sr === h.row && sc === h.col)
            )
            if (newAi.hitStack.length === 0) {
              newAi.mode = 'hunt'
              newAi.targets = []
            }
            return { ...ship, sunk: true }
          }
          return ship
        })

        setPlayerBoard(newPlayerBoard)
        setPlayerShips(newPlayerShips)

        if (newPlayerShips.every((s) => s.sunk)) {
          setPhase('gameover')
          setWinner('ai')
          setMessage('AI wins! All your ships have been destroyed.')
          setAiState(newAi)
          return
        }

        if (sunkShipName) {
          setMessage(`AI sunk your ${sunkShipName}! Your turn.`)
        } else {
          setMessage('AI hit your ship! Your turn.')
        }
      } else {
        newPlayerBoard[r][c] = 'miss'
        setPlayerBoard(newPlayerBoard)
        setMessage('AI missed! Your turn.')
      }

      setAiState(newAi)
      setIsPlayerTurn(true)
      processingShot.current = false
    }, 800)

    return () => clearTimeout(timeout)
  }, [phase, isPlayerTurn, aiState, playerBoard, playerShips])

  // Auto-place ships randomly
  const autoPlace = useCallback(() => {
    const { board, ships } = randomPlaceShips()
    setPlayerBoard(board)
    setPlayerShips(ships)
    setPlacementShips(
      SHIP_DEFS.map((s) => ({ ...s, placed: true, sunk: false }))
    )
    setCurrentShipIndex(SHIP_DEFS.length)
    setMessage('Ships auto-placed! Starting game...')
    setHoverCells(new Set())
    setTimeout(startGame, 600)
  }, [startGame])

  // Reset game
  const resetGame = useCallback(() => {
    setPhase('placement')
    setWinner(null)
    setMessage('Place your ships! Click to place, R to rotate.')
    setPlayerBoard(createEmptyBoard())
    setPlayerShips([])
    setPlacementShips(SHIP_DEFS.map((s) => ({ ...s, placed: false, sunk: false })))
    setCurrentShipIndex(0)
    setOrientation('horizontal')
    setAiBoard(createEmptyBoard())
    setAiDisplayBoard(createEmptyBoard())
    setAiShips([])
    setAiState(createAIState())
    setHoverCells(new Set())
    setInvalidHover(false)
    setPlayerShots(0)
    setPlayerHits(0)
    setAiShots(0)
    setAiHits(0)
    setIsPlayerTurn(true)
  }, [])

  const playerSunkCount = playerShips.filter((s) => s.sunk).length
  const aiSunkCount = aiShips.filter((s) => s.sunk).length

  // Build a map of coord -> ship name for coloring cells on the player board
  const playerShipMap = new Map<string, string>()
  for (const ship of playerShips) {
    for (const [r, c] of ship.cells) {
      playerShipMap.set(coordKey(r, c), ship.name)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-950 via-blue-950 to-gray-950 text-white">
      {/* Header */}
      <header className="py-4 px-6 border-b border-blue-800/50 bg-gray-950/80 backdrop-blur">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-3xl">{'\u{1F6A2}'}</span>
            <h1 className="text-2xl font-bold tracking-wider text-blue-100">
              BATTLESHIP
            </h1>
          </div>
          <div className="flex items-center gap-4">
            {phase === 'placement' && (
              <button
                onClick={autoPlace}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-600 rounded text-sm font-medium transition-colors"
              >
                Auto-Place Ships
              </button>
            )}
            <button
              onClick={resetGame}
              className="px-4 py-2 bg-gray-700 hover:bg-gray-600 rounded text-sm font-medium transition-colors"
            >
              New Game
            </button>
          </div>
        </div>
      </header>

      {/* Message Bar */}
      <div
        className={`py-3 px-6 text-center font-medium text-lg transition-colors ${
          phase === 'gameover'
            ? winner === 'player'
              ? 'bg-green-800/60 text-green-200'
              : 'bg-red-800/60 text-red-200'
            : 'bg-blue-900/40 text-blue-200'
        }`}
      >
        {message}
        {phase === 'placement' && (
          <span className="ml-3 text-sm opacity-70">
            Orientation: <strong>{orientation}</strong> (press R to toggle)
          </span>
        )}
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex flex-col lg:flex-row items-start justify-center gap-8">
          {/* Player Board Section */}
          <div className="flex flex-col items-center gap-4">
            <Board
              board={playerBoard}
              isPlayerBoard={true}
              onCellClick={phase === 'placement' ? handlePlacementClick : undefined}
              hoverCells={phase === 'placement' ? hoverCells : undefined}
              invalidHover={invalidHover}
              onCellHover={phase === 'placement' ? handlePlacementHover : undefined}
              onMouseLeave={() => setHoverCells(new Set())}
              label="Your Fleet"
              disabled={phase === 'playing'}
              shipMap={playerShipMap}
            />
            <div className="bg-gray-900/60 rounded-lg p-3 border border-blue-800/30 w-full">
              <h3 className="text-sm font-semibold text-blue-300 mb-2">Your Ships</h3>
              <ShipList
                ships={
                  phase === 'placement'
                    ? placementShips
                    : playerShips
                }
                currentIndex={phase === 'placement' ? currentShipIndex : undefined}
                isPlacement={phase === 'placement'}
              />
            </div>
          </div>

          {/* Stats Panel */}
          {phase !== 'placement' && (
            <div className="flex flex-col gap-4 min-w-48">
              <div className="bg-gray-900/60 rounded-lg p-4 border border-blue-800/30">
                <h3 className="text-sm font-semibold text-blue-300 mb-3 uppercase tracking-wide">
                  Battle Stats
                </h3>
                <div className="space-y-3">
                  <div>
                    <p className="text-xs text-blue-400 uppercase">Your Shots</p>
                    <p className="text-xl font-bold text-blue-100">{playerShots}</p>
                    <p className="text-xs text-blue-400">
                      Hits: {playerHits} | Accuracy:{' '}
                      {playerShots > 0
                        ? Math.round((playerHits / playerShots) * 100)
                        : 0}
                      %
                    </p>
                  </div>
                  <div className="border-t border-blue-800/30 pt-3">
                    <p className="text-xs text-red-400 uppercase">AI Shots</p>
                    <p className="text-xl font-bold text-red-200">{aiShots}</p>
                    <p className="text-xs text-red-400">
                      Hits: {aiHits} | Accuracy:{' '}
                      {aiShots > 0
                        ? Math.round((aiHits / aiShots) * 100)
                        : 0}
                      %
                    </p>
                  </div>
                  <div className="border-t border-blue-800/30 pt-3">
                    <p className="text-xs text-blue-400 uppercase">Ships Sunk</p>
                    <p className="text-sm text-blue-200">
                      You sunk: <strong>{aiSunkCount}</strong> / 5
                    </p>
                    <p className="text-sm text-red-200">
                      AI sunk: <strong>{playerSunkCount}</strong> / 5
                    </p>
                  </div>
                </div>
              </div>

              {phase === 'gameover' && (
                <button
                  onClick={resetGame}
                  className="px-6 py-3 bg-blue-600 hover:bg-blue-500 rounded-lg font-bold text-lg transition-colors shadow-lg shadow-blue-900/50"
                >
                  Play Again
                </button>
              )}

              <div className="bg-gray-900/60 rounded-lg p-4 border border-blue-800/30">
                <h3 className="text-sm font-semibold text-blue-300 mb-2 uppercase tracking-wide">
                  Legend
                </h3>
                <div className="space-y-1 text-xs">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-blue-900/60 border border-blue-700/40 rounded-sm" />
                    <span className="text-blue-300">Unknown</span>
                  </div>
                  {SHIP_DEFS.map((def) => {
                    const colors = SHIP_COLORS[def.name]
                    return (
                      <div key={def.name} className="flex items-center gap-2">
                        <div className={`w-4 h-4 ${colors.bg} ${colors.border} border rounded-sm`} />
                        <span className="text-blue-300">{def.name} ({def.size})</span>
                      </div>
                    )
                  })}
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-red-600 border border-red-500 rounded-sm flex items-center justify-center text-xs">
                      {'\u{1F4A5}'}
                    </div>
                    <span className="text-blue-300">Hit</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-blue-800/80 border border-blue-600/50 rounded-sm flex items-center justify-center text-xs">
                      {'\u2022'}
                    </div>
                    <span className="text-blue-300">Miss</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 bg-red-800 border border-red-700 rounded-sm flex items-center justify-center text-xs">
                      {'\u{1F525}'}
                    </div>
                    <span className="text-blue-300">Sunk</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* AI Board Section */}
          {phase !== 'placement' && (
            <div className="flex flex-col items-center gap-4">
              <Board
                board={aiDisplayBoard}
                isPlayerBoard={false}
                onCellClick={handlePlayerShot}
                label="Enemy Waters"
                disabled={!isPlayerTurn || phase === 'gameover'}
              />
              <div className="bg-gray-900/60 rounded-lg p-3 border border-blue-800/30 w-full">
                <h3 className="text-sm font-semibold text-blue-300 mb-2">
                  Enemy Ships
                </h3>
                <ShipList ships={aiShips} />
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 px-6 border-t border-blue-800/30 text-center text-xs text-blue-400/60 mt-8">
        Battleship &mdash; Classic Naval Combat Game
      </footer>
    </div>
  )
}

export default App
